import { createWorker, PSM, type Worker } from 'tesseract.js';
import type { Word } from '@portable-forms/core';

/** Reads words with their places. The program and its language data come from this site, never from another one. */
export class TextReader {
  private worker: Promise<Worker> | undefined;

  private start(): Promise<Worker> {
    const base = new URL(`${import.meta.env.BASE_URL}scan`, location.href).href;
    return createWorker('eng', 1, { workerPath: `${base}/worker.min.js`, corePath: base, langPath: base, workerBlobURL: false, cacheMethod: 'none' }).then(async (worker) => {
      // The shapes say where things stand, so the whole page is read as one block. It gave the best result on our test forms.
      await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_BLOCK });
      return worker;
    });
  }

  async read(picture: HTMLCanvasElement): Promise<Word[]> {
    this.worker ??= this.start();
    const { data } = await (await this.worker).recognize(picture, {}, { blocks: true });
    return (data.blocks ?? [])
      .flatMap((b) => b.paragraphs)
      .flatMap((p) => p.lines)
      .flatMap((l) => l.words)
      .map(({ text, confidence, bbox }) => ({ text, x: bbox.x0, y: bbox.y0, w: bbox.x1 - bbox.x0, h: bbox.y1 - bbox.y0, sure: Math.round(confidence) }));
  }

  async close(): Promise<void> {
    await (await this.worker)?.terminate();
  }
}
