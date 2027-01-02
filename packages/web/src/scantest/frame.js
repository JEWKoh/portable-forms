/* global ImageData, addEventListener, parent, performance, setTimeout, window */
// Runs in the closed frame. Pixels come in, numbers go out. OpenCV needs eval, so it is kept away from the page (D-55).
const WAIT_MS = 30_000;

/** Waits for OpenCV and gives nothing back: its object has a `then` of its own, so giving it back from here would never end. */
async function ready() {
  const end = performance.now() + WAIT_MS;
  while (!window.cv?.Mat) {
    if (performance.now() > end) throw new Error('OpenCV did not start');
    await new Promise((next) => setTimeout(next, 30));
  }
}

/** Hollow shapes of the size of a mark: a circle fills about 79 percent of its box, a square all of it. */
function count(cv, image, keep) {
  const grey = keep(new cv.Mat());
  const black = keep(new cv.Mat());
  cv.cvtColor(image, grey, cv.COLOR_RGBA2GRAY);
  cv.adaptiveThreshold(grey, black, 255, cv.ADAPTIVE_THRESH_GAUSSIAN_C, cv.THRESH_BINARY_INV, 41, 12);
  const outlines = keep(new cv.MatVector());
  const tree = keep(new cv.Mat());
  cv.findContours(black, outlines, tree, cv.RETR_CCOMP, cv.CHAIN_APPROX_SIMPLE);
  const least = Math.max(image.cols, image.rows) / 90;
  const most = least * 3;
  const found = { circles: 0, squares: 0, lines: 0 };
  for (let i = 0; i < outlines.size(); i += 1) {
    const [, , child, parent] = tree.intPtr(0, i);
    if (parent !== -1) continue;
    const outline = outlines.get(i);
    const box = cv.boundingRect(outline);
    const filled = cv.contourArea(outline) / (box.width * box.height);
    outline.delete();
    if (box.width > image.cols / 8 && box.height < least / 2) found.lines += 1;
    if (child === -1 || box.width < least || box.width > most || Math.abs(box.width - box.height) > box.width / 5) continue;
    if (filled > 0.9) found.squares += 1;
    else if (filled > 0.7 && filled < 0.85) found.circles += 1;
  }
  return found;
}

/** Turns the picture by one degree and back. The real straightening costs about the same, so this shows whether the phone can do it. */
function turn(cv, image, keep) {
  const middle = new cv.Point(image.cols / 2, image.rows / 2);
  const size = new cv.Size(image.cols, image.rows);
  const turned = keep(new cv.Mat());
  const back = keep(new cv.Mat());
  cv.warpAffine(image, turned, keep(cv.getRotationMatrix2D(middle, 1, 1)), size, cv.INTER_LINEAR, cv.BORDER_REPLICATE);
  cv.warpAffine(turned, back, keep(cv.getRotationMatrix2D(middle, -1, 1)), size, cv.INTER_LINEAR, cv.BORDER_REPLICATE);
}

addEventListener('message', async (event) => {
  if (event.source !== parent || !(event.data instanceof ImageData)) return;
  const all = [];
  const keep = (thing) => {
    all.push(thing);
    return thing;
  };
  try {
    await ready();
    const { cv } = window;
    const began = performance.now();
    const image = keep(cv.matFromImageData(event.data));
    turn(cv, image, keep);
    const found = count(cv, image, keep);
    parent.postMessage({ kind: 'shapes', ...found, ms: Math.round(performance.now() - began) }, '*');
  } catch (error) {
    parent.postMessage({ kind: 'failed', why: String(error?.message ?? error).slice(0, 200) }, '*');
  } finally {
    for (const thing of all) thing.delete();
  }
});
parent.postMessage({ kind: 'ready' }, '*');
