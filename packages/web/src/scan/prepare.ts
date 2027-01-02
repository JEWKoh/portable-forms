import type { Shape } from '@portable-forms/core';

/** How good the picture is: how sharp the letters are (0 to 100), how light the paper is (0 to 255), and whether the paper goes over the edge. */
export interface Quality {
  sharp: number;
  light: number;
  cut: boolean;
}

/** What comes out of the closed frame. */
export interface Prepared {
  /** The paper, made straight. */
  picture: ImageData;
  /** The same without lines and marks, for reading the words. */
  text: ImageData;
  shapes: Shape[];
  quality: Quality;
}

const MOST_SIDE = 2400;
const MOST_SHAPES = 5000;
const KINDS: readonly unknown[] = ['circle', 'square', 'cell', 'line', 'band'];

const isPicture = (v: unknown): v is ImageData => v instanceof ImageData && v.width > 0 && v.height > 0 && v.width <= MOST_SIDE && v.height <= MOST_SIDE;
const isNumber = (v: unknown, most: number): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= most;

function shapeOf(v: unknown): Shape | undefined {
  if (typeof v !== 'object' || v === null) return undefined;
  const { kind, x, y, w, h } = v as Record<string, unknown>;
  if (!KINDS.includes(kind) || !isNumber(x, MOST_SIDE) || !isNumber(y, MOST_SIDE) || !isNumber(w, MOST_SIDE) || !isNumber(h, MOST_SIDE)) return undefined;
  return { kind: kind as Shape['kind'], x, y, w, h };
}

/** What the frame may say. Everything else is not heard, because the code inside is not ours. */
export function readMessage(data: unknown): Prepared | 'ready' | Error | undefined {
  if (typeof data !== 'object' || data === null) return undefined;
  const d = data as Record<string, unknown>;
  if (d['kind'] === 'ready') return 'ready';
  if (d['kind'] === 'failed') return new Error('The picture could not be prepared');
  const { picture, text, shapes, quality } = d;
  if (d['kind'] !== 'page' || !isPicture(picture) || !isPicture(text) || !Array.isArray(shapes) || shapes.length > MOST_SHAPES || typeof quality !== 'object' || quality === null) return undefined;
  const clean = shapes.map(shapeOf);
  const { sharp, light, cut } = quality as Record<string, unknown>;
  if (!clean.every((s) => s !== undefined) || !isNumber(sharp, 100) || !isNumber(light, 255) || typeof cut !== 'boolean') return undefined;
  return { picture, text, shapes: clean, quality: { sharp, light, cut } };
}

const MOST_MS = 90_000;

/** Straightens the picture and finds the shapes, in a closed frame that has no network, no storage and no way to the page (D-55). */
export function prepare(pixels: ImageData, straight: boolean): Promise<Prepared> {
  return new Promise((done, failed) => {
    const frame = document.createElement('iframe');
    frame.setAttribute('sandbox', 'allow-scripts');
    frame.title = 'Shapes';
    frame.hidden = true;
    frame.src = `${import.meta.env.BASE_URL}scan/frame.html`;
    const end = (act: () => void): void => {
      clearTimeout(timer);
      removeEventListener('message', hear);
      frame.remove();
      act();
    };
    const hear = (event: MessageEvent): void => {
      if (event.source !== frame.contentWindow) return;
      const said = readMessage(event.data);
      if (said === undefined) return;
      if (said === 'ready') frame.contentWindow?.postMessage({ pixels, straight }, '*');
      else if (said instanceof Error) end(() => failed(said));
      else end(() => done(said));
    };
    const timer = setTimeout(() => end(() => failed(new Error('It took longer than 90 seconds'))), MOST_MS);
    addEventListener('message', hear);
    document.body.append(frame);
  });
}

/** What is wrong with the picture, in words, or nothing. The limits come from our own test photos (D-73). */
export function weaknesses(quality: Quality): string[] {
  return [
    ...(quality.sharp < 30 ? ['The picture is blurred, so words can be read wrongly.'] : []),
    ...(quality.light < 140 ? ['The picture is dark, so lines and boxes can be missed.'] : []),
    ...(quality.cut ? ['The edge of the paper is cut off, so questions can be missing.'] : []),
  ];
}
