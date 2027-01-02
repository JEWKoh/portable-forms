import type { PDFDocumentProxy } from 'pdfjs-dist';
import * as pdf from 'pdfjs-dist';
import pdfWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { Word } from '@portable-forms/core';

pdf.GlobalWorkerOptions.workerSrc = pdfWorker;

export const MOST_BYTES = 20 * 1024 * 1024;
export const MOST_PIXELS = 50_000_000;
export const MOST_PAGES = 10;
/** The longest side that is read. Small print on A4 is still about 20 pixels high, and a phone has the memory for it. */
export const LONGEST = 2200;
/** A PDF with fewer words than this on a page is a picture inside a PDF, so its text is read like that of a photo. */
const FEWEST_WORDS = 5;

/** One page as it was opened. The words are there only when the PDF has them as text. */
export interface Opened {
  drawing: CanvasRenderingContext2D;
  words?: Word[];
}

export interface Source {
  /** A page of a PDF is straight and has no edge of paper to look for. */
  straight: boolean;
  open: () => Promise<Opened>;
}

export function drawingArea(width: number, height: number): CanvasRenderingContext2D {
  const element = document.createElement('canvas');
  element.width = Math.round(width);
  element.height = Math.round(height);
  const context = element.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('This browser gives no drawing area');
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, element.width, element.height);
  return context;
}

/** Safari gives the memory of a canvas back only when it is made small. */
export function release(drawing: CanvasRenderingContext2D): void {
  drawing.canvas.width = drawing.canvas.height = 0;
}

async function openPage(document: PDFDocumentProxy, number: number): Promise<Opened> {
  const page = await document.getPage(number);
  const plain = page.getViewport({ scale: 1 });
  const viewport = page.getViewport({ scale: LONGEST / Math.max(plain.width, plain.height) });
  const drawing = drawingArea(viewport.width, viewport.height);
  await page.render({ canvas: drawing.canvas, canvasContext: drawing, viewport }).promise;
  const words: Word[] = [];
  for (const item of (await page.getTextContent()).items) {
    if (!('str' in item) || item.str.trim() === '') continue;
    const [x, y] = viewport.convertToViewportPoint(item.transform[4] as number, item.transform[5] as number) as [number, number];
    // The size of the type is known, the height of the letters is not: capitals are about three quarters of it.
    const capital = item.height * viewport.scale * 0.76;
    const sign = (item.width * viewport.scale) / item.str.length;
    // Texts far apart can be one item with spaces between them.
    for (const part of item.str.matchAll(/\S+(?: {1,2}\S+)*/g)) {
      words.push({ text: part[0], x: x + part.index * sign, y: y - capital, w: part[0].length * sign, h: /[gjpqy]/.test(part[0]) ? capital * 1.27 : capital, sure: 100 });
    }
  }
  page.cleanup();
  return words.flatMap((w) => w.text.split(/\s+/)).length < FEWEST_WORDS ? { drawing } : { drawing, words };
}

/** An image element would need an address of the kind blob:, which the policy of the page does not allow. */
async function openImage(file: File): Promise<Opened> {
  const image = await createImageBitmap(file).catch(() => {
    throw new Error('This file is not a picture that can be opened');
  });
  try {
    if (image.width * image.height > MOST_PIXELS) throw new Error('The picture is too large, at most 50 megapixels are read');
    const scale = Math.min(1, LONGEST / Math.max(image.width, image.height));
    const drawing = drawingArea(image.width * scale, image.height * scale);
    drawing.drawImage(image, 0, 0, drawing.canvas.width, drawing.canvas.height);
    return { drawing };
  } finally {
    image.close();
  }
}

/** Looks at the files and says which pages there are. Size and number are limited before anything is drawn. */
export async function sourcesOf(files: readonly File[]): Promise<{ pages: Source[]; close: () => Promise<void> }> {
  const tasks: ReturnType<typeof pdf.getDocument>[] = [];
  const pages: Source[] = [];
  const close = async (): Promise<void> => {
    await Promise.all(tasks.map((t) => t.destroy()));
  };
  try {
    for (const file of files) {
      if (file.size > MOST_BYTES) throw new Error('The file is larger than 20 MB');
      const head = new TextDecoder('latin1').decode(await file.slice(0, 5).arrayBuffer());
      if (head === '%PDF-') {
        // A PDF may leave out the usual fonts such as Helvetica. Then the fonts of the device are used, so that no font has to be served.
        const task = pdf.getDocument({ data: new Uint8Array(await file.arrayBuffer()), useSystemFonts: true });
        tasks.push(task);
        const document = await task.promise.catch(() => {
          throw new Error('This PDF cannot be opened');
        });
        for (let n = 1; n <= document.numPages && pages.length <= MOST_PAGES; n++) pages.push({ straight: true, open: () => openPage(document, n) });
      } else pages.push({ straight: false, open: () => openImage(file) });
      if (pages.length > MOST_PAGES) throw new Error(`There are more than ${MOST_PAGES} pages, at most ${MOST_PAGES} are read`);
    }
    return { pages, close };
  } catch (error) {
    await close();
    throw error;
  }
}
