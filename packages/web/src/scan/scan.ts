import { recognise, type Scan, type ScanPage } from '@portable-forms/core';
import { drawingArea, release, sourcesOf } from './open';
import { prepare, weaknesses } from './prepare';
import { TextReader } from './readText';

/** The page that is being read, kept so that the next visit can say it when the browser closed the page for lack of memory. */
const RUNNING = 'pf-scan';

function remember(step: string | undefined): void {
  try {
    if (step === undefined) sessionStorage.removeItem(RUNNING);
    else sessionStorage.setItem(RUNNING, step);
  } catch {
    // Without storage the page only cannot say where it stopped.
  }
}

/** Where the last reading stopped, asked once. */
export function stoppedAt(): string | undefined {
  try {
    const step = sessionStorage.getItem(RUNNING) ?? undefined;
    remember(undefined);
    return step;
  } catch {
    return undefined;
  }
}

export interface ScanResult {
  scan: Scan;
  /** One picture for each page, packed, so that ten pages fit into the memory of a phone. */
  pictures: Blob[];
}

export interface Listener {
  onStep: (words: string) => void;
  /** The picture is poor. Says whether to go on with it. */
  onPoor: (reasons: string[]) => Promise<boolean>;
}

async function pack(pixels: ImageData): Promise<Blob> {
  const area = drawingArea(pixels.width, pixels.height);
  area.putImageData(pixels, 0, 0);
  const blob = await new Promise<Blob | null>((done) => area.canvas.toBlob(done, 'image/jpeg', 0.8));
  release(area);
  if (!blob) throw new Error('This browser gives no drawing area');
  return blob;
}

/** Reads every page, one after the other. Nothing leaves the device. Gives nothing when the person wants another picture. */
export async function scanFiles(files: readonly File[], listener: Listener): Promise<ScanResult | undefined> {
  const reader = new TextReader();
  const step = (words: string): void => {
    remember(words);
    listener.onStep(words);
  };
  step('opening the file');
  let close: (() => Promise<void>) | undefined;
  try {
    const sources = await sourcesOf(files);
    close = sources.close;
    const pages: ScanPage[] = [];
    const pictures: Blob[] = [];
    for (const [i, source] of sources.pages.entries()) {
      const name = `page ${i + 1} of ${sources.pages.length}`;
      step(`${name}, finding boxes and lines`);
      const opened = await source.open();
      const { canvas } = opened.drawing;
      const pixels = opened.drawing.getImageData(0, 0, canvas.width, canvas.height);
      release(opened.drawing);
      const { picture, text, shapes, quality } = await prepare(pixels, source.straight);
      const reasons = source.straight ? [] : weaknesses(quality);
      if (reasons.length > 0) {
        remember(undefined);
        if (!(await listener.onPoor(reasons))) return undefined;
      }
      step(`${name}, reading the words`);
      let words = opened.words;
      if (!words) {
        const area = drawingArea(text.width, text.height);
        area.putImageData(text, 0, 0);
        words = await reader.read(area.canvas);
        release(area);
      }
      pages.push({ width: picture.width, height: picture.height, words, shapes });
      pictures.push(await pack(picture));
    }
    return { scan: recognise(pages), pictures };
  } finally {
    remember(undefined);
    await Promise.all([close?.(), reader.close()]);
  }
}
