import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import type { Box, Reviewed } from '@portable-forms/core';

/** Unpacks a picture and gives its memory back when another one is shown. */
export function usePicture(blob: Blob | undefined): ImageBitmap | undefined {
  const [picture, setPicture] = useState<ImageBitmap>();
  useEffect(() => {
    if (!blob) return;
    let mine: ImageBitmap | undefined;
    let gone = false;
    createImageBitmap(blob).then(
      (made) => {
        if (gone) return made.close();
        mine = made;
        setPicture(made);
      },
      () => undefined,
    );
    return () => {
      gone = true;
      setPicture(undefined);
      mine?.close();
    };
  }, [blob]);
  return picture;
}

/** The colours of the page, so that the paper follows its look. */
function colours(of: Element): { line: string; done: string; paper: string } {
  const style = getComputedStyle(of);
  const named = (name: string): string => style.getPropertyValue(name).trim();
  return { line: named('--bad'), done: named('--accent'), paper: named('--paper') };
}

/** The part of the paper where a question stands, enlarged. */
export function PaperPart(props: { picture: ImageBitmap | undefined; box: Box; name: string }): ReactNode {
  const { picture, box } = props;
  const canvas = useRef<HTMLCanvasElement>(null);
  const { x, y, w, h } = box;
  useEffect(() => {
    const el = canvas.current;
    const c = el?.getContext('2d');
    if (!el || !c || !picture) return;
    const edge = picture.width * 0.015;
    const left = Math.max(0, x - edge);
    const top = Math.max(0, y - edge);
    el.width = Math.min(picture.width - left, Math.max(w + 2 * edge, picture.width * 0.4));
    el.height = Math.min(picture.height - top, h + 2 * edge);
    c.drawImage(picture, left, top, el.width, el.height, 0, 0, el.width, el.height);
  }, [picture, x, y, w, h]);
  return <canvas ref={canvas} className="paper-part" role="img" aria-label={props.name} />;
}

/** A page of the paper with a numbered box for each question. A press on a box opens its question, and a press beside them adds one. */
export function Paper(props: { picture: ImageBitmap | undefined; fields: readonly Reviewed[]; page: number; current: string | undefined; onOpen: (id: string) => void; onAdd: (box: Box) => void }): ReactNode {
  const { picture, fields, page, current } = props;
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = canvas.current;
    const c = el?.getContext('2d');
    if (!el || !c || !picture) return;
    el.width = picture.width;
    el.height = picture.height;
    c.drawImage(picture, 0, 0);
    const size = picture.width / 48;
    const { line, done, paper } = colours(el);
    c.font = `bold ${size}px system-ui, sans-serif`;
    c.textBaseline = 'middle';
    c.textAlign = 'center';
    fields.forEach((f, i) => {
      if (f.page !== page) return;
      c.strokeStyle = c.fillStyle = f.checked ? done : line;
      c.lineWidth = f.id === current ? 8 : 3;
      c.setLineDash(f.checked ? [] : [14, 8]);
      c.strokeRect(f.box.x - 5, f.box.y - 5, f.box.w + 10, f.box.h + 10);
      const width = size * (i >= 99 ? 2.3 : i >= 9 ? 1.8 : 1.4);
      const left = Math.max(0, f.box.x - 5 - width);
      c.fillRect(left, f.box.y - 5, width, size * 1.4);
      c.fillStyle = paper;
      c.fillText(String(i + 1), left + width / 2, f.box.y - 5 + size * 0.75);
    });
  }, [picture, fields, page, current]);

  const press = (event: MouseEvent<HTMLCanvasElement>): void => {
    if (!picture) return;
    const place = event.currentTarget.getBoundingClientRect();
    const x = ((event.clientX - place.left) / place.width) * picture.width;
    const y = ((event.clientY - place.top) / place.height) * picture.height;
    const near = picture.width / 100;
    const hit = fields
      .filter((f) => f.page === page && x > f.box.x - 4 * near && x < f.box.x + f.box.w + near && y > f.box.y - near && y < f.box.y + f.box.h + near)
      // Boxes can lie in each other. The smaller one is meant.
      .sort((a, b) => a.box.w * a.box.h - b.box.w * b.box.h)[0];
    if (hit) return props.onOpen(hit.id);
    const w = picture.width * 0.3;
    const h = picture.width * 0.03;
    props.onAdd({ x: Math.max(0, Math.min(x - w / 2, picture.width - w)), y: Math.max(0, Math.min(y - h / 2, picture.height - h)), w, h });
  };

  return <canvas ref={canvas} className="paper" role="img" aria-label={`Page ${page} of the paper. Each question has a box with its number.`} onClick={press} />;
}
