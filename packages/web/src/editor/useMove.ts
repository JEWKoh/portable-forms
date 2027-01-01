import { useCallback, useEffect, useRef, useState } from 'react';
import { getContainer, getQuestion, possiblePlaces, type Form, type Place } from '@portable-forms/core';

/** A question or section that is held, and the places the core offers for it. `via` says how it was picked up. */
export interface MoveMode {
  id: string;
  via: 'pick' | 'drag';
  places: Place[];
}

export const placeKey = (place: Place): string => `${place.containerId}:${place.index}`;

/** The name of an item as people hear it. */
export function nameOf(form: Form, id: string): string {
  const question = getQuestion(form, id);
  if (question) return question.label;
  return getContainer(form, id)?.title ?? 'Untitled section';
}

/** Where a place is, in words: "position 3 of About you". */
export function placeWords(form: Form, place: Place): string {
  const where = place.containerId === form.root ? 'the form' : nameOf(form, place.containerId);
  return `position ${place.index + 1} of ${where}`;
}

const plural = (n: number): string => (n === 1 ? '1 place' : `${n} places`);

export interface MoveApi {
  mode: MoveMode | undefined;
  start: (id: string, via: MoveMode['via']) => void;
  cancel: () => void;
  /** The place a drop landed on (an element of the list), if it is one of the lit places. */
  dropOn: (target: Element | null) => void;
  /** Leaves the mode and hands the place on. */
  place: (place: Place) => void;
}

/**
 * Pick up and place, and drag and drop: one state for both (F-MOV-03, F-MOV-04).
 * The lit places are exactly `possiblePlaces`, read when the mode starts. The move itself is done by `onPlace`.
 */
export function useMove(form: Form, onPlace: (id: string, place: Place) => void, say: (text: string) => void): MoveApi {
  const [mode, setMode] = useState<MoveMode>();
  const modeRef = useRef(mode);
  modeRef.current = mode;
  const returnTo = useRef<string>(undefined);
  const formRef = useRef(form);
  formRef.current = form;

  const start = useCallback((id: string, via: MoveMode['via']): void => {
    const places = possiblePlaces(formRef.current, id);
    setMode({ id, via, places });
    const name = nameOf(formRef.current, id);
    say(via === 'pick' ? `Picked up ${name}. ${plural(places.length)}. Use the arrow keys, Enter to place, Escape to cancel.` : `Dragging ${name}. ${plural(places.length)}.`);
  }, [say]);

  const cancel = useCallback((): void => {
    const current = modeRef.current;
    if (!current) return;
    setMode(undefined);
    say('Cancelled. Nothing was moved.');
    if (current.via === 'pick') returnTo.current = current.id;
  }, [say]);

  const place = useCallback(
    (target: Place): void => {
      const current = modeRef.current;
      if (!current) return;
      setMode(undefined);
      onPlace(current.id, target);
    },
    [onPlace],
  );

  const dropOn = useCallback(
    (target: Element | null): void => {
      const current = modeRef.current;
      const hit = target?.closest('[data-place]')?.getAttribute('data-place');
      const found = current?.places.find((p) => placeKey(p) === hit);
      if (found) place(found);
      else cancel();
    },
    [place, cancel],
  );

  // A picked question starts on the first lit place, so the keyboard can go on from there.
  // After Escape the focus goes back to its Move button, which can take it only once the rows are shown again.
  useEffect(() => {
    if (!mode && returnTo.current) {
      document.querySelector<HTMLElement>(`[data-pick="${returnTo.current}"]`)?.focus();
      returnTo.current = undefined;
    }
    if (mode?.via === 'pick') document.querySelector<HTMLElement>('[data-place]')?.focus();
  }, [mode?.id, mode?.via]);

  return { mode, start, cancel, dropOn, place };
}
