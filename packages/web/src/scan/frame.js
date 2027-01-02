/* global ImageData, addEventListener, parent, performance, setTimeout, window */
// Runs in the closed frame. A picture comes in. A straight picture, the same without marks and lines, and the shapes go out.
// OpenCV needs eval, so it is kept away from the page (D-55). Every size is a part of the page width, so the scale does not matter.
const WAIT_MS = 30_000;
const LONGEST = 2200;

/** Waits for OpenCV and gives nothing back: its object has a `then` of its own, so giving it back from here would never end. */
async function ready() {
  const end = performance.now() + WAIT_MS;
  while (!window.cv?.Mat) {
    if (performance.now() > end) throw new Error('OpenCV did not start');
    await new Promise((next) => setTimeout(next, 30));
  }
}

const far = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

/** A sheet seen at an angle still has opposite sides of about the same length. */
function evenSides([a, b, c, d]) {
  const alike = (one, other) => Math.min(one, other) > 0.72 * Math.max(one, other);
  return alike(far(a, b), far(c, d)) && alike(far(b, c), far(d, a));
}

/** One page. `keep` remembers each thing of OpenCV, because its memory is not freed by itself. */
class Page {
  constructor(cv, keep) {
    this.cv = cv;
    this.keep = keep;
  }

  mat() {
    return this.keep(new this.cv.Mat());
  }

  block(width, height) {
    return this.keep(this.cv.getStructuringElement(this.cv.MORPH_RECT, new this.cv.Size(Math.max(1, Math.round(width)), Math.max(1, Math.round(height)))));
  }

  /** Calls `see` for each outline with its number, its box and the numbers of its first hole and of what it lies in. */
  outlines(image, see) {
    const { cv } = this;
    const found = this.keep(new cv.MatVector());
    const tree = this.mat();
    cv.findContours(image, found, tree, cv.RETR_CCOMP, cv.CHAIN_APPROX_SIMPLE);
    const areas = [];
    for (let i = 0; i < found.size(); i += 1) {
      const outline = found.get(i);
      areas.push(cv.contourArea(outline));
      outline.delete();
    }
    for (let i = 0; i < found.size(); i += 1) {
      const [next, , child, inside] = tree.intPtr(0, i);
      const outline = found.get(i);
      see({ outline, box: cv.boundingRect(outline), area: areas[i], hole: child === -1 ? 0 : areas[child], isHole: inside !== -1, next });
      outline.delete();
    }
  }

  /** The four corners of the sheet, when it stands out from what it lies on. */
  sheet(grey) {
    const { cv } = this;
    const scale = 700 / Math.max(grey.cols, grey.rows);
    const small = this.mat();
    cv.resize(grey, small, new cv.Size(0, 0), scale, scale, cv.INTER_AREA);
    cv.GaussianBlur(small, small, new cv.Size(9, 9), 0);
    const light = this.mat();
    const middle = cv.threshold(small, light, 0, 255, cv.THRESH_BINARY + cv.THRESH_OTSU);
    const all = small.cols * small.rows;
    let corners;
    let cut = false;
    let best = 0;
    // A shadow can be darker than the desk beside it, so several levels are tried. The largest sheet wins whose opposite sides are about
    // equal, and one that reaches the edge of the picture only when there is no other.
    for (const level of [1, 0.85, 0.7, 0.55, 0.42]) {
      cv.threshold(small, light, middle * level, 255, cv.THRESH_BINARY);
      cv.morphologyEx(light, light, cv.MORPH_CLOSE, this.block(25, 25));
      cv.morphologyEx(light, light, cv.MORPH_OPEN, this.block(9, 9));
      this.outlines(light, ({ outline, box, area, isHole }) => {
        if (isHole || area < all * 0.25 || area > all * 0.97) return;
        const sides = [box.x <= 1, box.y <= 1, box.x + box.width >= small.cols - 1, box.y + box.height >= small.rows - 1].filter(Boolean).length;
        const hull = new cv.Mat();
        const few = new cv.Mat();
        cv.convexHull(outline, hull);
        cv.approxPolyDP(hull, few, 0.03 * cv.arcLength(hull, true), true);
        const found = few.rows === 4 ? [0, 1, 2, 3].map((n) => ({ x: few.data32S[n * 2] / scale, y: few.data32S[n * 2 + 1] / scale })) : [];
        const size = found.length === 4 && evenSides(found) && area > cv.contourArea(few) * 0.95 ? area / all - (sides > 0 ? 1 : 0) + 1 : 0;
        if (size > best) {
          best = size;
          cut = sides > 0;
          corners = found;
        }
        hull.delete();
        few.delete();
      });
    }
    return { corners, cut };
  }

  /** Pulls the sheet straight, as seen from above. */
  flatten(image, corners) {
    const { cv } = this;
    const byY = [...corners].sort((a, b) => a.y - b.y);
    const [tl, tr] = byY.slice(0, 2).sort((a, b) => a.x - b.x);
    const [bl, br] = byY.slice(2).sort((a, b) => a.x - b.x);
    const width = Math.max(far(tl, tr), far(bl, br));
    const height = Math.max(far(tl, bl), far(tr, br));
    const grow = LONGEST / Math.max(width, height);
    const [w, h] = [Math.round(width * grow), Math.round(height * grow)];
    const from = this.keep(cv.matFromArray(4, 1, cv.CV_32FC2, [tl.x, tl.y, tr.x, tr.y, br.x, br.y, bl.x, bl.y]));
    const to = this.keep(cv.matFromArray(4, 1, cv.CV_32FC2, [0, 0, w, 0, w, h, 0, h]));
    const flat = this.mat();
    cv.warpPerspective(image, flat, this.keep(cv.getPerspectiveTransform(from, to)), new cv.Size(w, h), cv.INTER_CUBIC, cv.BORDER_REPLICATE);
    return flat;
  }

  /** The picture as if the light were the same everywhere: paper is white. */
  evenLight(grey) {
    const { cv } = this;
    const scale = 0.25;
    const small = this.mat();
    cv.resize(grey, small, new cv.Size(0, 0), scale, scale, cv.INTER_AREA);
    const size = Math.round(grey.cols * 0.055 * scale);
    cv.morphologyEx(small, small, cv.MORPH_CLOSE, this.block(size, size));
    cv.GaussianBlur(small, small, new cv.Size(0, 0), size / 2);
    const paper = this.mat();
    cv.resize(small, paper, new cv.Size(grey.cols, grey.rows), 0, 0, cv.INTER_LINEAR);
    const even = this.mat();
    cv.divide(grey, paper, even, 255);
    return even;
  }

  /** Turns a page whose lines run uphill. The lines of the text say by how much. */
  level(image, black) {
    const { cv } = this;
    const rows = this.mat();
    cv.morphologyEx(black, rows, cv.MORPH_CLOSE, this.block(image.cols / 40, 1));
    const tilts = [];
    this.outlines(rows, ({ outline, box, isHole }) => {
      if (isHole || box.width < image.cols / 8 || box.height > box.width / 3) return;
      const r = cv.minAreaRect(outline);
      const tilt = r.size.width < r.size.height ? r.angle - 90 : r.angle;
      if (Math.abs(tilt) < 15) tilts.push(tilt);
    });
    tilts.sort((a, b) => a - b);
    const tilt = tilts[Math.floor(tilts.length / 2)] ?? 0;
    if (Math.abs(tilt) < 0.3) return image;
    const turned = this.mat();
    const turn = this.keep(cv.getRotationMatrix2D(new cv.Point(image.cols / 2, image.rows / 2), tilt, 1));
    cv.warpAffine(image, turned, turn, new cv.Size(image.cols, image.rows), cv.INTER_CUBIC, cv.BORDER_REPLICATE);
    return turned;
  }

  black(even) {
    const { cv } = this;
    const black = this.mat();
    cv.adaptiveThreshold(even, black, 255, cv.ADAPTIVE_THRESH_GAUSSIAN_C, cv.THRESH_BINARY_INV, 41, 14);
    return black;
  }

  /** Letters that melt together look like a mark. They have neighbours close by on both sides, and a mark has not. */
  inWord(black, { x, y, width, height }) {
    const { cv } = this;
    const strip = Math.round(width * 0.4);
    const ink = (left) => {
      if (left < 0 || left + strip > black.cols) return false;
      const part = black.roi(new cv.Rect(left, y, strip, height));
      const some = cv.countNonZero(part) > height / 2;
      part.delete();
      return some;
    };
    return ink(x - strip - 1) && ink(x + width + 1);
  }

  /** Small hollow circles and squares to tick. Letters are smaller, and a large letter O has a thick line and so a small hole. */
  marks(black) {
    const { cv } = this;
    const w = black.cols;
    const found = [];
    const closed = this.mat();
    cv.morphologyEx(black, closed, cv.MORPH_CLOSE, this.block(3, 3));
    this.outlines(closed, ({ outline, box, area, hole, isHole }) => {
      if (isHole || box.width < w / 82 || box.width > w / 24 || Math.abs(box.width - box.height) > box.width / 4.5) return;
      if (hole / area < 0.4 || this.inWord(closed, box)) return;
      // A circle fills the circle around it, a square only two thirds, also when it is turned.
      const { radius } = cv.minEnclosingCircle(outline);
      const round = area / (Math.PI * radius * radius);
      if (round > 0.5) found.push({ kind: round > 0.78 ? 'circle' : 'square', x: box.x, y: box.y, w: box.width, h: box.height });
    });
    return found;
  }

  /** Long lines of one direction, as a picture. A little thickness first, because paper bends. */
  strokes(black, along, length) {
    const { cv } = this;
    const thick = this.mat();
    const out = this.mat();
    cv.dilate(black, thick, along === 'x' ? this.block(1, 3) : this.block(3, 1));
    cv.morphologyEx(thick, out, cv.MORPH_OPEN, along === 'x' ? this.block(length, 1) : this.block(1, length));
    cv.morphologyEx(out, out, cv.MORPH_CLOSE, along === 'x' ? this.block(length / 2, 3) : this.block(3, length / 2));
    return out;
  }

  /** The cells of boxes and tables, and the lines that stand alone. */
  rules(black) {
    const { cv } = this;
    const w = black.cols;
    const across = this.strokes(black, 'x', w / 26);
    const down = this.strokes(black, 'y', w / 44);
    const grid = this.mat();
    cv.bitwise_or(across, down, grid);
    cv.morphologyEx(grid, grid, cv.MORPH_CLOSE, this.block(5, 5));
    const found = [];
    this.outlines(grid, ({ box, area, isHole }) => {
      if (isHole && box.width > w / 60 && box.height > w / 60 && area > box.width * box.height * 0.75) found.push({ kind: 'cell', x: box.x, y: box.y, w: box.width, h: box.height });
    });
    const near = this.mat();
    cv.dilate(down, near, this.block(7, 7));
    this.outlines(across, ({ box, isHole }) => {
      if (isHole || box.width < w / 16 || box.height > w / 40) return;
      const part = near.roi(box);
      const touches = cv.countNonZero(part) > 0;
      part.delete();
      if (!touches) found.push({ kind: 'line', x: box.x, y: box.y, w: box.width, h: box.height });
    });
    return { found, grid };
  }

  /** Grey bands behind a heading. */
  bands(even) {
    const { cv } = this;
    const w = even.cols;
    const calm = this.mat();
    cv.morphologyEx(even, calm, cv.MORPH_CLOSE, this.block(w / 60, w / 60));
    const grey = this.mat();
    cv.threshold(calm, grey, 244, 255, cv.THRESH_BINARY_INV);
    cv.morphologyEx(grey, grey, cv.MORPH_OPEN, this.block(w / 6, w / 90));
    const found = [];
    this.outlines(grey, ({ box, isHole }) => {
      if (!isHole && box.width > w / 3 && box.height < w / 12) found.push({ kind: 'band', x: box.x, y: box.y, w: box.width, h: box.height });
    });
    return found;
  }

  /** How sharp the edges of the text are, from 0 to 100, and how light the paper is, from 0 to 255. */
  quality(grey, even, black) {
    const { cv } = this;
    const edges = this.mat();
    const ink = this.mat();
    const about = this.mat();
    const spread = this.mat();
    cv.Laplacian(even, edges, cv.CV_16S, 1);
    cv.convertScaleAbs(edges, edges);
    cv.dilate(black, ink, this.block(3, 3));
    cv.meanStdDev(edges, about, spread, ink);
    const sharp = Math.min(100, Math.round(about.data64F[0]));
    const light = Math.round(cv.mean(grey)[0]);
    return { sharp, light };
  }

  read(pixels, straight) {
    const { cv } = this;
    let image = this.keep(cv.matFromImageData(pixels));
    let grey = this.mat();
    let cut = false;
    cv.cvtColor(image, grey, cv.COLOR_RGBA2GRAY);
    if (!straight) {
      const sheet = this.sheet(grey);
      cut = sheet.cut;
      if (sheet.corners) image = this.flatten(image, sheet.corners);
      cv.cvtColor(image, grey, cv.COLOR_RGBA2GRAY);
      const level = this.level(image, this.black(this.evenLight(grey)));
      if (level !== image) {
        image = level;
        grey = this.mat();
        cv.cvtColor(image, grey, cv.COLOR_RGBA2GRAY);
      }
    }
    const even = this.evenLight(grey);
    const black = this.black(even);
    const quality = { ...this.quality(grey, even, black), cut };
    const marks = this.marks(black);
    const { found, grid } = this.rules(black);
    const bands = this.bands(even);
    // For reading, the marks and the lines go, so that they are not taken for letters.
    const clean = this.mat();
    even.copyTo(clean);
    const white = new cv.Scalar(255);
    cv.dilate(grid, grid, this.block(5, 5));
    clean.setTo(white, grid);
    for (const m of marks) cv.rectangle(clean, new cv.Point(m.x - 3, m.y - 3), new cv.Point(m.x + m.w + 3, m.y + m.h + 3), white, cv.FILLED);
    const text = this.mat();
    cv.cvtColor(clean, text, cv.COLOR_GRAY2RGBA);
    const out = (m) => new ImageData(new Uint8ClampedArray(m.data), m.cols, m.rows);
    return { picture: out(image), text: out(text), shapes: [...marks, ...found, ...bands], quality };
  }
}

addEventListener('message', async (event) => {
  if (event.source !== parent || !(event.data?.pixels instanceof ImageData)) return;
  const all = [];
  const keep = (thing) => {
    all.push(thing);
    return thing;
  };
  try {
    await ready();
    const page = new Page(window.cv, keep).read(event.data.pixels, event.data.straight === true);
    parent.postMessage({ kind: 'page', ...page }, '*', [page.picture.data.buffer, page.text.data.buffer]);
  } catch (error) {
    parent.postMessage({ kind: 'failed', why: String(error?.message ?? error).slice(0, 200) }, '*');
  } finally {
    for (const thing of all) thing.delete();
  }
});
parent.postMessage({ kind: 'ready' }, '*');
