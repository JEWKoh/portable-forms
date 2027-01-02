import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Plugin } from 'vite';

const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const OPENCV = join(here, '../../../../node_modules/.cache/opencv-5.1.0/opencv.js');
const OPENCV_SHA256 = 'efa9e76529df8bf21fd8256be99ee11add2c4ca60a76d76585d58c9cb8ea1f64';
const CORES = ['tesseract-core-lstm', 'tesseract-core-simd-lstm', 'tesseract-core-relaxedsimd-lstm'];

function opencv(): Buffer {
  const file = readFileSync(OPENCV);
  if (createHash('sha256').update(file).digest('hex') !== OPENCV_SHA256) throw new Error('opencv.js is not the reviewed file. Run node scripts/fetch-opencv.mjs.');
  return file;
}

/** The licences of what is served under scan/. OpenCV and PDF.js have the same one, Apache-2.0. */
function licences(folder: (name: string) => string): string {
  const text = (name: string, file: string): string => readFileSync(join(folder(name), file), 'utf8');
  return ['OpenCV.js 5.1.0, PDF.js and the Tesseract packages', text('pdfjs-dist', 'LICENSE'), 'tesseract.js', text('tesseract.js', 'LICENSE.md'), 'tesseract.js-core', text('tesseract.js-core', 'LICENSE')].join('\n\n');
}

/** Puts the programs of the scan beside the page under scan/, so that nothing comes from another server. Only when `on` (PF_SCAN=1). */
export function scanFilesPlugin(on: boolean): Plugin {
  return {
    name: 'pf-scan-files',
    apply: 'build',
    generateBundle() {
      if (!on) return;
      const folder = (name: string): string => dirname(require.resolve(`${name}/package.json`));
      const files: [string, string | Buffer][] = [
        ['opencv.js', opencv()],
        ['frame.html', readFileSync(join(here, 'frame.html'))],
        ['frame.js', readFileSync(join(here, 'frame.js'))],
        ['worker.min.js', readFileSync(join(folder('tesseract.js'), 'dist/worker.min.js'))],
        ...CORES.map((name): [string, Buffer] => [`${name}.wasm.js`, readFileSync(join(folder('tesseract.js-core'), `${name}.wasm.js`))]),
        ['licences.txt', licences(folder)],
        ['eng.traineddata.gz', readFileSync(join(folder('@tesseract.js-data/eng'), '4.0.0_best_int/eng.traineddata.gz'))],
      ];
      for (const [name, source] of files) this.emitFile({ type: 'asset', fileName: `scan/${name}`, source });
    },
  };
}
