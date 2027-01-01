import { useCallback, useState, type MutableRefObject, type RefObject } from 'react';
import {
  addQuestion,
  addSection,
  copyQuestion,
  deleteQuestion,
  deleteSection,
  dependantsOf,
  editQuestion,
  findParent,
  getQuestion,
  moveItem,
  orderedQuestionIds,
  renameSection,
  setQuestionLimits,
  type Form,
  type InputType,
  type Place,
  type QuestionLimits,
  type QuestionPatch,
  type Result,
} from '@portable-forms/core';
import { neighboursOf } from './neighbours';
import type { EditorState } from './useEditor';
import { useFocus } from './useFocus';
import { nameOf, placeWords } from './useMove';
import type { Sections } from './useSections';
import { loweredWords } from './typeWords';
import { impact, impactGone } from './words';

/** The commands of the editor: each runs a core command, shows a refusal as a sentence, and keeps the focus where it belongs. */
export function useCommands(editor: EditorState, formRef: MutableRefObject<Form>, addButton: RefObject<HTMLButtonElement | null>, sections: Sections) {
  const { form, commit } = editor;
  const [openId, setOpenId] = useState<string>();
  const [adding, setAdding] = useState(false);
  const [notice, setNotice] = useState<string>();
  const [problem, setProblem] = useState<string>();
  /** The form that a drag or a pick-up made. While it is on the screen, "Moved" and Undo show. */
  const [moved, setMoved] = useState<Form>();
  const [live, setLive] = useState('');
  const open = openId !== undefined ? getQuestion(form, openId) : undefined;
  const focus = useFocus(open);

  /** Runs a command of the core. A refusal shows as a sentence, and the form stays as it was. */
  const run = useCallback(
    (result: Result<Form>, key?: string): Form | undefined => {
      if (!result.ok) {
        setProblem(result.problems[0]?.message ?? 'That change is not possible.');
        return undefined;
      }
      setProblem(undefined);
      commit(result.value, key);
      return result.value;
    },
    [commit],
  );

  const openQuestion = useCallback(
    (id: string): void => {
      focus.panel.current = true;
      sections.reveal(findParent(formRef.current, id)?.id);
      setOpenId(id);
    },
    [focus, sections, formRef],
  );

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

  const add = (type: InputType): void => {
    const added = addQuestion(form, { type });
    if (!added.ok) {
      setProblem(added.problems[0]?.message);
      return;
    }
    setProblem(undefined);
    setNotice(undefined);
    commit(added.value.form);
    setAdding(false);
    openQuestion(added.value.id);
  };

  const patch = (id: string) => (changes: QuestionPatch, key?: string) => {
    const before = getQuestion(form, id);
    const next = run(editQuestion(form, id, changes), key);
    const after = next ? getQuestion(next, id) : undefined;
    const lowered = before && after && changes.options ? loweredWords(before, after) : undefined;
    if (lowered) setNotice(lowered);
  };

  /** The Limits section: the sentence of a refusal goes back to the field, and the form stays as it was. */
  const limits = (id: string) => (changes: QuestionLimits, key: string): string | undefined => {
    const result = setQuestionLimits(form, id, changes);
    if (!result.ok) return result.problems[0]?.message ?? 'That limit is not possible.';
    commit(result.value, key);
    return undefined;
  };

  const remove = (id: string): void => {
    const q = getQuestion(form, id);
    const dependants = dependantsOf(form, id).length;
    if (!run(deleteQuestion(form, id)) || !q) return;
    setNotice(dependants > 0 ? impact(dependants, q.label) : undefined);
    setOpenId(undefined);
    addButton.current?.focus();
  };

  const copy = (id: string): void => {
    const copied = copyQuestion(form, id);
    if (!copied.ok) {
      setProblem(copied.problems[0]?.message);
      return;
    }
    setProblem(undefined);
    commit(copied.value.form);
    openQuestion(copied.value.id);
  };

  const addNewSection = (): void => {
    const added = addSection(form, {});
    if (!added.ok) {
      setProblem(added.problems[0]?.message);
      return;
    }
    setProblem(undefined);
    commit(added.value.form);
    sections.setEditing(added.value.id);
  };

  const rename = (id: string, title: string): void => void run(renameSection(form, id, title), `section:${id}`);

  const removeSection = (id: string, withQuestions: boolean): void => {
    const section = form.items[id];
    const gone = withQuestions && section?.kind === 'container' ? section.children : [];
    const left = new Set(gone.flatMap((q) => dependantsOf(form, q)).filter((d) => !gone.includes(d)));
    if (!run(deleteSection(form, id, { withQuestions }))) return;
    sections.setEditing(undefined);
    if (openId !== undefined && gone.includes(openId)) setOpenId(undefined);
    setNotice(left.size > 0 ? impactGone(left.size) : undefined);
  };

  return { open, focus, openId, setOpenId, adding, setAdding, notice, setNotice, problem, setProblem, moved, live, setLive, run, openQuestion, move, placeAt, add, patch, limits, remove, copy, addNewSection, rename, removeSection };
}
