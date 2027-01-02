import { createWorker } from 'tesseract.js';
import { builtIn, open } from './picture';
import { findShapes } from './shapes';

/** The step that is running, kept so that the page can name it after the browser closed it for lack of memory. */
const RUNNING = 'pf-scan-check';
const get = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const own = get<HTMLButtonElement>('own');
const file = get<HTMLInputElement>('file');
const now = get('now');
const steps = get('steps');
const copy = get<HTMLButtonElement>('copy');
let runs = 0;
let report: string[] = [];

function remember(step: string | undefined): void {
  try {
    if (step === undefined) sessionStorage.removeItem(RUNNING);
    else sessionStorage.setItem(RUNNING, step);
  } catch {
    // Without storage the page only cannot say where it stopped.
  }
}

/** Runs one step, shows how long it took and what came out. */
async function step<T>(name: string, work: () => Promise<T>, say: (result: T) => string): Promise<T> {
  now.textContent = `${name}...`;
  remember(name);
  const began = performance.now();
  const result = await work();
  const line = `${name}: ${((performance.now() - began) / 1000).toFixed(1)} s. ${say(result)}`;
  report.push(line);
  const item = document.createElement('li');
  item.textContent = line;
  steps.append(item);
  return result;
}

async function readText(picture: HTMLCanvasElement): Promise<string> {
  const base = new URL(`${import.meta.env.BASE_URL}scan/`, location.href).href;
  const worker = await createWorker('eng', 1, { workerPath: `${base}worker.min.js`, corePath: base.slice(0, -1), langPath: base.slice(0, -1), workerBlobURL: false, cacheMethod: 'none' });
  try {
    return (await worker.recognize(picture)).data.text.trim();
  } finally {
    await worker.terminate();
  }
}

async function run(source: () => Promise<CanvasRenderingContext2D>): Promise<void> {
  runs += 1;
  report = [`Scan check, run ${runs}`, navigator.userAgent];
  steps.replaceChildren();
  copy.hidden = true;
  get('before').hidden = true;
  own.disabled = file.disabled = true;
  const began = performance.now();
  let picture: CanvasRenderingContext2D | undefined;
  try {
    picture = await step('Open the picture', source, (c) => `${c.canvas.width} by ${c.canvas.height} pixels`);
    const { canvas } = picture;
    const pixels = picture.getImageData(0, 0, canvas.width, canvas.height);
    await step('Find the shapes', () => findShapes(pixels), (s) => `${s.circles} circles, ${s.squares} squares, ${s.lines} lines. The work itself took ${(s.ms / 1000).toFixed(1)} s`);
    await step('Read the text', () => readText(canvas), (text) => `${text.split(/\s+/).filter(Boolean).length} words, first: ${text.slice(0, 60).replace(/\s+/g, ' ')}`);
    now.textContent = `Done in ${((performance.now() - began) / 1000).toFixed(1)} seconds. Run ${runs}.`;
  } catch (error) {
    now.textContent = `It did not work: ${error instanceof Error ? error.message : 'unknown reason'}.`;
  } finally {
    // Safari gives the memory of a canvas back only when it is made small.
    if (picture) picture.canvas.width = picture.canvas.height = 0;
    remember(undefined);
    report.push(now.textContent ?? '');
    own.disabled = file.disabled = false;
    copy.hidden = false;
  }
}

own.addEventListener('click', () => void run(() => Promise.resolve(builtIn())));
file.addEventListener('change', () => {
  const chosen = file.files?.[0];
  file.value = '';
  if (chosen) void run(() => open(chosen));
});
copy.addEventListener('click', () => {
  void navigator.clipboard.writeText(report.join('\n')).then(
    () => (copy.textContent = 'Copied'),
    () => (now.textContent = 'Copying is not allowed here. Take a screenshot instead.'),
  );
});

try {
  const stopped = sessionStorage.getItem(RUNNING);
  if (stopped !== null) {
    get('before').textContent = `The last check stopped during "${stopped}". The browser closed the page, most likely because the memory was not enough.`;
    get('before').hidden = false;
    remember(undefined);
  }
} catch {
  // See remember.
}
