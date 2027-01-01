import { useCallback, useEffect, useRef, type PointerEvent as ReactPointerEvent } from 'react';

const HOLD_MS = 400;
const MOVE_PX = 4;

export interface DragApi {
  start: (id: string) => void;
  /** The element under the pointer at the drop. */
  drop: (target: Element | null) => void;
  cancel: () => void;
}

/**
 * Drag with pointer events (F-MOV-04). A mouse starts after a small movement, so a click stays a click.
 * A finger must stay still for a moment first, because moving at once means scrolling. Escape cancels.
 * Everything here can be done without dragging: the Move button and the Up and Down buttons do the same.
 */
export function useDrag(api: DragApi): (id: string, event: ReactPointerEvent) => void {
  const apiRef = useRef(api);
  apiRef.current = api;
  const stop = useRef<(() => void) | undefined>(undefined);

  useEffect(() => () => stop.current?.(), []);

  return useCallback((id: string, event: ReactPointerEvent): void => {
    if (event.button !== 0) return;
    stop.current?.();
    const touch = event.pointerType === 'touch';
    const from = { x: event.clientX, y: event.clientY };
    let dragging = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const end = (): void => {
      clearTimeout(timer);
      document.removeEventListener('mousedown', hold);
      document.removeEventListener('dragstart', hold);
      document.removeEventListener('pointermove', move);
      document.removeEventListener('pointerup', up);
      document.removeEventListener('pointercancel', abort);
      document.removeEventListener('keydown', key);
      stop.current = undefined;
    };
    const begin = (): void => {
      dragging = true;
      apiRef.current.start(id);
    };
    function move(e: PointerEvent): void {
      if (dragging || Math.hypot(e.clientX - from.x, e.clientY - from.y) < MOVE_PX) return;
      if (touch) end();
      else begin();
    }
    function up(e: PointerEvent): void {
      const was = dragging;
      end();
      if (!was) return;
      const under = typeof document.elementFromPoint === 'function' ? document.elementFromPoint(e.clientX, e.clientY) : null;
      apiRef.current.drop(under ?? (e.target instanceof Element ? e.target : null));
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
    function key(e: KeyboardEvent): void {
      if (e.key === 'Escape') abort();
    }

    document.addEventListener('mousedown', hold);
    document.addEventListener('dragstart', hold);
    document.addEventListener('pointermove', move);
    document.addEventListener('pointerup', up);
    document.addEventListener('pointercancel', abort);
    document.addEventListener('keydown', key);
    stop.current = end;
    if (touch) timer = setTimeout(begin, HOLD_MS);
  }, []);
}
