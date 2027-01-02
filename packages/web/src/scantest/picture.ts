import * as pdf from 'pdfjs-dist';
import pdfWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdf.GlobalWorkerOptions.workerSrc = pdfWorker;

export const MOST_BYTES = 20 * 1024 * 1024;
export const MOST_PIXELS = 50_000_000;
export const MOST_PAGES = 10;
/** The longest side that is read. Small print on A4 is still about 20 pixels high, and a phone has the memory for it. */
export const LONGEST = 2200;

function canvas(width: number, height: number): CanvasRenderingContext2D {
  const element = document.createElement('canvas');
  element.width = Math.round(width);
  element.height = Math.round(height);
  const context = element.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('This browser gives no drawing area');
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, element.width, element.height);
  return context;
}

async function fromPdf(file: File): Promise<CanvasRenderingContext2D> {
  const task = pdf.getDocument({ data: new Uint8Array(await file.arrayBuffer()), disableFontFace: true });
  try {
    const document = await task.promise;
    if (document.numPages > MOST_PAGES) throw new Error(`The PDF has ${document.numPages} pages, at most ${MOST_PAGES} are read`);
    const page = await document.getPage(1);
    const plain = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: LONGEST / Math.max(plain.width, plain.height) });
    const context = canvas(viewport.width, viewport.height);
    await page.render({ canvas: context.canvas, canvasContext: context, viewport }).promise;
    return context;
  } finally {
    await task.destroy();
  }
}

/** An image element would need an address of the kind blob:, which the policy of the page does not allow. */
async function fromImage(file: File): Promise<CanvasRenderingContext2D> {
  const image = await createImageBitmap(file).catch(() => {
    throw new Error('This file is not a picture that can be opened');
  });
  try {
    if (image.width * image.height > MOST_PIXELS) throw new Error('The picture is too large, at most 50 megapixels are read');
    const scale = Math.min(1, LONGEST / Math.max(image.width, image.height));
    const context = canvas(image.width * scale, image.height * scale);
    context.drawImage(image, 0, 0, context.canvas.width, context.canvas.height);
    return context;
  } finally {
    image.close();
  }
}

/** Opens a photo or the first page of a PDF. Size, pixels and pages are limited before they are used. */
export async function open(file: File): Promise<CanvasRenderingContext2D> {
  if (file.size > MOST_BYTES) throw new Error('The file is larger than 20 MB');
  const head = new TextDecoder('latin1').decode(await file.slice(0, 5).arrayBuffer());
  return head === '%PDF-' ? fromPdf(file) : fromImage(file);
}

/** A form of our own with 4 circles, 3 squares and 2 lines to write on, as large as a photo that was made smaller. */
export function builtIn(): CanvasRenderingContext2D {
  const c = canvas(1556, LONGEST);
  c.fillStyle = '#111111';
  c.strokeStyle = '#111111';
  c.lineWidth = 4;
  // The letters are smaller than the marks. A large o would count as a circle, because here the words are not taken away first.
  const text = (words: string, x: number, y: number): void => {
    c.font = `40px Helvetica, Arial, sans-serif`;
    c.fillText(words, x, y);
  };
  text('Lunch order', 120, 200);
  text('Your name', 120, 400);
  c.fillRect(120, 500, 1300, 4);
  text('Table number', 120, 640);
  c.fillRect(120, 740, 700, 4);
  text('Choose one dish', 120, 900);
  ['Rice', 'Noodles', 'Soup', 'Salad'].forEach((dish, i) => {
    c.beginPath();
    c.arc(145, 980 + i * 90, 22, 0, 2 * Math.PI);
    c.stroke();
    text(dish, 200, 995 + i * 90);
  });
  text('Choose extras', 120, 1440);
  ['Egg', 'Chilli', 'Sauce'].forEach((extra, i) => {
    c.strokeRect(123, 1500 + i * 90, 44, 44);
    text(extra, 200, 1537 + i * 90);
  });
  return c;
}
