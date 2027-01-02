import { fail, type Result } from '../errors.js';
import type { Form } from '../format/types.js';
import type { IdFn } from './commands.js';

export interface AddInfoInput {
  id?: string;
  text: string;
  /** The container that gets the text at its end. The top container when missing. */
  containerId?: string;
  /** An item of that container, or of any container: the text goes right behind it. */
  afterId?: string;
}

const todo = <T>(args: readonly unknown[]): Result<T> => fail('E_VALIDATION', '', 'todo', `Not built yet (${args.length}).`);

export function addInfoText(...args: [Form, AddInfoInput, IdFn?]): Result<{ form: Form; id: string }> {
  return todo(args);
}

export function editInfoText(...args: [Form, string, string]): Result<Form> {
  return todo(args);
}

export function deleteInfoText(...args: [Form, string]): Result<Form> {
  return todo(args);
}

export interface DeclarationInput {
  id?: string;
  /** The title of the Page. "Declaration" when missing. */
  title?: string;
  /** The words of the declaration. */
  text: string;
  /** Adds the required short text "Full name". */
  fullName?: boolean;
  /** Adds the required date "Date". */
  date?: boolean;
}

export function addDeclarationPage(...args: [Form, DeclarationInput, IdFn?]): Result<{ form: Form; id: string }> {
  return todo(args);
}
