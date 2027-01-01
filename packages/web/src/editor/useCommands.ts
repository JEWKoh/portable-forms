import { useCallback, useState, type MutableRefObject, type RefObject } from 'react';
import {
  addQuestion,
  copyQuestion,
  deleteQuestion,
  dependantsOf,
  editQuestion,
  getQuestion,
  moveQuestion,
  orderedQuestionIds,
  type Form,
  type InputType,
  type QuestionPatch,
  type Result,
} from '@portable-forms/core';
import { useFocus } from './useFocus';
import type { EditorState } from './useEditor';
import { impact } from './words';

/** The commands of the editor: each runs a core command, shows a refusal as a sentence, and keeps the focus where it belongs. */
export function useCommands(editor: EditorState, formRef: MutableRefObject<Form>, addButton: RefObject<HTMLButtonElement | null>) {
  const { form, commit } = editor;
  const [openId, setOpenId] = useState<string>();
  const [adding, setAdding] = useState(false);
  const [notice, setNotice] = useState<string>();
  const [problem, setProblem] = useState<string>();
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
      setOpenId(id);
    },
    [focus],
  );

  const move = useCallback(
    (id: string, by: -1 | 1): void => {
      const current = formRef.current;
      const at = orderedQuestionIds(current).indexOf(id);
      const moved = run(moveQuestion(current, id, at + by));
      if (!moved) return;
      focus.move.current = { id, by };
      const newOrder = orderedQuestionIds(moved);
      const broken = dependantsOf(moved, id).filter((d) => newOrder.indexOf(d) < newOrder.indexOf(id));
      const label = getQuestion(moved, id)?.label ?? '';
      setNotice(broken.length > 0 ? impact(broken.length, label) : undefined);
    },
    [run, formRef, focus],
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

  const patch = (id: string) => (changes: QuestionPatch, key?: string) => void run(editQuestion(form, id, changes), key);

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

  return { open, focus, openId, setOpenId, adding, setAdding, notice, setNotice, problem, setProblem, run, openQuestion, move, add, patch, remove, copy };
}
