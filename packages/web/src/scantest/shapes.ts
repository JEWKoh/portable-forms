/** What the frame may say. Everything else is refused, because the code inside is not ours. */
export interface Shapes {
  circles: number;
  squares: number;
  lines: number;
  ms: number;
}

const isCount = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 0 && n < 1_000_000;

export function readMessage(data: unknown): Shapes | 'ready' | Error | undefined {
  if (typeof data !== 'object' || data === null) return undefined;
  const d = data as Record<string, unknown>;
  if (d['kind'] === 'ready') return 'ready';
  if (d['kind'] === 'failed') return new Error(typeof d['why'] === 'string' ? d['why'].slice(0, 200) : 'The shapes were not found');
  const { circles, squares, lines, ms } = d;
  if (d['kind'] !== 'shapes' || !isCount(circles) || !isCount(squares) || !isCount(lines) || !isCount(ms)) return undefined;
  return { circles, squares, lines, ms };
}

const MOST_MS = 90_000;

/** Counts circles, squares and lines in a closed frame that has no network, no storage and no way to the page (D-55). */
export function findShapes(pixels: ImageData): Promise<Shapes> {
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
      if (said === 'ready') frame.contentWindow?.postMessage(pixels, '*');
      else if (said instanceof Error) end(() => failed(said));
      else end(() => done(said));
    };
    const timer = setTimeout(() => end(() => failed(new Error('It took longer than 90 seconds'))), MOST_MS);
    addEventListener('message', hear);
    document.body.append(frame);
  });
}
