import { useCallback, type Dispatch, type MutableRefObject, type SetStateAction } from 'react';
import { dependantsOf, moveItem, orderedQuestionIds, type Form, type Place, type Result } from '@portable-forms/core';
import { neighboursOf } from './neighbours';
import type { FocusPlan } from './useFocus';
import { nameOf, placeWords } from './useMove';
import type { Sections } from './useSections';
import { impact } from './words';

export interface MoveDeps {
  run: (result: Result<Form>, key?: string) => Form | undefined;
  formRef: MutableRefObject<Form>;
  sections: Sections;
  focus: FocusPlan;
  setNotice: Dispatch<SetStateAction<string | undefined>>;
  setMoved: Dispatch<SetStateAction<Form | undefined>>;
  setLive: Dispatch<SetStateAction<string>>;
}

/** The commands that move a question: Up, Down, pick up and drop. Split from useCommands so that each file stays short. */
export function useMoveCommands(deps: MoveDeps) {
  const { run, formRef, sections, focus, setNotice, setMoved, setLive } = deps;
  /** The one place where a move is made: Up, Down, pick up and drop all come here and call the core `moveItem`. */
  const moveTo = useCallback(
    (id: string, place: Place): Form | undefined => {
      const moved = run(moveItem(formRef.current, id, place));
      if (!moved) return undefined;
      sections.reveal(place.containerId);
      const newOrder = orderedQuestionIds(moved);
      const broken = dependantsOf(moved, id).filter((d) => newOrder.indexOf(d) < newOrder.indexOf(id));
      setNotice(broken.length > 0 ? impact(broken.length, nameOf(moved, id)) : undefined);
      return moved;
    },
    [run, formRef, sections],
  );

  const move = useCallback(
    (id: string, by: -1 | 1): void => {
      const place = neighboursOf(formRef.current).get(id)?.[by === -1 ? 'up' : 'down'];
      if (place && moveTo(id, place)) focus.move.current = { id, by };
    },
    [moveTo, formRef, focus],
  );

  /** A place chosen by a tap, a key or a drop. Says "Moved", offers Undo, and leaves focus on the moved row. */
  const placeAt = useCallback(
    (id: string, place: Place): void => {
      const done = moveTo(id, place);
      if (!done) return;
      focus.landed.current = id;
      setMoved(done);
      setLive(`Moved ${nameOf(done, id)} to ${placeWords(done, place)}.`);
    },
    [moveTo, focus],
  );

  return { move, placeAt };
}
