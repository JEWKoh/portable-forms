import { useCallback, useEffect, useRef, type PointerEvent as ReactPointerEvent } from 'react';

const HOLD_MS = 250;
const MOVE_PX = 4;
/** How far beside a lit place a drop still counts for it. A finger hides the place it points at. */
const NEAR_PX = 64;
/** This close to the top or bottom of the screen the page scrolls by itself. */
const EDGE_PX = 80;
const SCROLL_PX = 10;

/** The lit place under the pointer, or the nearest one in the list. Nothing when the pointer is outside the list. */
function placeAt(x: number, y: number): Element | null {
  const hit = document.elementFromPoint(x, y)?.closest('[data-place]');
  if (hit) return hit;
  let best: Element | null = null;
  let distance = NEAR_PX;
  for (const place of document.querySelectorAll('[data-place]')) {
    const box = place.getBoundingClientRect();
    // A place that is not drawn has no width.
    if (box.width === 0 || x < box.left - 30 || x > box.right + 30) continue;
    const away = Math.max(box.top - y, y - box.bottom, 0);
    if (away <= distance) [best, distance] = [place, away];
  }
  return best;
}

export interface DragApi {
  start: (id: string) => void;
  /** The element under the pointer at the drop. */
  drop: (target: Element | null) => void;
  cancel: () => void;
}

/**
 * Drag with pointer events (F-MOV-04). A mouse starts after a small movement, so a click stays a click.
 * A finger starts in the same way, or by holding still: the handle never scrolls the page. Escape cancels.
 * A label follows the pointer, the place it would land on is marked, and the page scrolls near its edges.
 * Everything here can be done without dragging: the Move button and the Up and Down buttons do the same.
 */
export function useDrag(api: DragApi): (id: string, event: ReactPointerEvent) => void {
  const apiRef = useRef(api);
  apiRef.current = api;
  const stop = useRef<(() => void) | undefined>(undefined);

  useEffect(() => () => stop.current?.(), []);

  // An iPhone answers a long press by selecting text, and then no drag can start. Only refusing the touch itself on the
  // handle stops that. The listener must be there before the touch begins, and React's own ones cannot refuse a touch.
  useEffect(() => {
    const refuse = (e: TouchEvent): void => {
      if (e.cancelable && e.target instanceof Element && e.target.closest('.row-drag')) e.preventDefault();
    };
    document.addEventListener('touchstart', refuse, { passive: false });
    return () => document.removeEventListener('touchstart', refuse);
  }, []);

  return useCallback((id: string, event: ReactPointerEvent): void => {
    if (event.button !== 0) return;
    stop.current?.();
    const touch = event.pointerType === 'touch';
    const from = { x: event.clientX, y: event.clientY };
    let dragging = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const name = event.currentTarget.parentElement?.querySelector('.row-label, .section-title')?.textContent ?? '';
    const at = { ...from };
    let tag: HTMLElement | undefined;
    let aimed: Element | null = null;
    let frame = 0;

    const end = (): void => {
      clearTimeout(timer);
      cancelAnimationFrame(frame);
      tag?.remove();
      aimed?.classList.remove('aimed');
      document.removeEventListener('touchmove', still);
      document.removeEventListener('contextmenu', hold);
      document.removeEventListener('mousedown', hold);
      document.removeEventListener('dragstart', hold);
      document.removeEventListener('pointermove', move);
      document.removeEventListener('pointerup', up);
      document.removeEventListener('pointercancel', abort);
      document.removeEventListener('keydown', key);
      stop.current = undefined;
    };
    const begin = (): void => {
      if (dragging) return;
      dragging = true;
      tag = document.createElement('div');
      tag.className = 'drag-tag';
      tag.setAttribute('aria-hidden', 'true');
      tag.textContent = name;
      document.body.append(tag);
      apiRef.current.start(id);
      follow();
    };
    /** Once per frame: the label, the marked place and the scrolling. */
    function follow(): void {
      if (!dragging || !tag) return;
      tag.style.transform = `translate(${at.x + 16}px, ${at.y - 48}px)`;
      if (at.y < EDGE_PX) window.scrollBy(0, -SCROLL_PX);
      else if (at.y > window.innerHeight - EDGE_PX) window.scrollBy(0, SCROLL_PX);
      const next = typeof document.elementFromPoint === 'function' ? placeAt(at.x, at.y) : null;
      if (next !== aimed) {
        aimed?.classList.remove('aimed');
        next?.classList.add('aimed');
        aimed = next;
      }
      frame = requestAnimationFrame(follow);
    }
    function move(e: PointerEvent): void {
      at.x = e.clientX;
      at.y = e.clientY;
      if (!dragging && Math.hypot(at.x - from.x, at.y - from.y) >= MOVE_PX) begin();
    }
    function up(e: PointerEvent): void {
      const was = dragging;
      end();
      if (!was) return;
      const under = typeof document.elementFromPoint === 'function' ? placeAt(e.clientX, e.clientY) : e.target instanceof Element ? e.target : null;
      apiRef.current.drop(under);
    }
    function abort(): void {
      const was = dragging;
      end();
      if (was) apiRef.current.cancel();
    }
    /** No text selection and no drag of the browser itself, which would swallow the drop and Escape. */
    function hold(e: Event): void {
      e.preventDefault();
    }
    /** While a question is held, the finger moves the question and not the page. */
    function still(e: TouchEvent): void {
      if (dragging && e.cancelable) e.preventDefault();
    }
    function key(e: KeyboardEvent): void {
      if (e.key === 'Escape') abort();
    }

    document.addEventListener('mousedown', hold);
    document.addEventListener('dragstart', hold);
    document.addEventListener('contextmenu', hold);
    document.addEventListener('touchmove', still, { passive: false });
    document.addEventListener('pointermove', move);
    document.addEventListener('pointerup', up);
    document.addEventListener('pointercancel', abort);
    document.addEventListener('keydown', key);
    stop.current = end;
    if (touch) timer = setTimeout(begin, HOLD_MS);
  }, []);
}
