import { deriveDataName } from '../dataName.js';
import { fail, ok, type Result } from '../errors.js';
import { findParent, getContainer } from '../format/access.js';
import { infoCount, MAX_INFO_TEXT, MAX_INFO_TEXTS, MAX_PAGES, MAX_QUESTIONS, pageCount, questionCount } from '../format/limits.js';
import { MAX_SECTION_TITLE } from '../format/rules.js';
import { layoutOf, mayHold, roleOf } from '../format/tree.js';
import type { Container, Form, InfoItem, Question } from '../format/types.js';
import { newId } from '../ids.js';
import { usedNames, type IdFn } from './commands.js';

export interface AddInfoInput {
  id?: string;
  text: string;
  /** The container that gets the text at its end. The top container when missing. */
  containerId?: string;
  /** An item of a container: the text goes right behind it, into the same container. */
  afterId?: string;
}

/** The words as stored: trimmed. An empty text or one that is too long is refused. */
function wordsOf(text: string): Result<string> {
  const words = text.trim();
  if (words === '' || words.length > MAX_INFO_TEXT) return fail('E_VALIDATION', 'text', 'text', `The information text needs 1 to ${MAX_INFO_TEXT} characters.`);
  return ok(words);
}

/** The container and the place in it where a new item of this kind goes, or the reason why not. */
function placeFor(form: Form, input: Pick<AddInfoInput, 'containerId' | 'afterId'>): Result<{ container: Container; at: number }> {
  let container = getContainer(form, input.containerId ?? form.root);
  if (input.afterId !== undefined) {
    container = findParent(form, input.afterId);
    if (!container) return fail('E_NOT_FOUND', input.afterId, 'exists', 'The place to add after does not exist.');
  }
  if (!container) return fail('E_NOT_FOUND', input.containerId ?? form.root, 'exists', 'The place does not exist.');
  if (!mayHold(roleOf(container, container.id === form.root), 'info', layoutOf(form))) return fail('E_VALIDATION', container.id, 'nested', 'An information text cannot stand here.');
  return ok({ container, at: input.afterId === undefined ? container.children.length : container.children.indexOf(input.afterId) + 1 });
}

export function addInfoText(form: Form, input: AddInfoInput, ids: IdFn = newId): Result<{ form: Form; id: string }> {
  const words = wordsOf(input.text);
  if (!words.ok) return words;
  if (infoCount(form) >= MAX_INFO_TEXTS) return fail('E_LIMIT', '', 'max-info-texts', `A form has at most ${MAX_INFO_TEXTS} information texts.`);
  const id = input.id ?? ids();
  if (Object.hasOwn(form.items, id)) return fail('E_VALIDATION', id, 'unique', 'This id is already used.');
  const place = placeFor(form, input);
  if (!place.ok) return place;
  const { container, at } = place.value;
  const item: InfoItem = { id, kind: 'info', text: words.value };
  const children = [...container.children.slice(0, at), id, ...container.children.slice(at)];
  return ok({ form: { ...form, items: { ...form.items, [id]: item, [container.id]: { ...container, children } } }, id });
}

function infoOf(form: Form, id: string): Result<InfoItem> {
  const item = Object.hasOwn(form.items, id) ? form.items[id] : undefined;
  return item?.kind === 'info' ? ok(item) : fail('E_NOT_FOUND', id, 'exists', 'The information text does not exist.');
}

export function editInfoText(form: Form, id: string, text: string): Result<Form> {
  const found = infoOf(form, id);
  if (!found.ok) return found;
  const words = wordsOf(text);
  if (!words.ok) return words;
  if (found.value.text === words.value) return ok(form);
  return ok({ ...form, items: { ...form.items, [id]: { ...found.value, text: words.value } } });
}

/** An information text holds no answer, so nothing else changes. A mark that names a deleted question shows nothing (D-84). */
export function deleteInfoText(form: Form, id: string): Result<Form> {
  const found = infoOf(form, id);
  if (!found.ok) return found;
  const parent = findParent(form, id);
  const items = { ...form.items };
  delete items[id];
  if (parent) items[parent.id] = { ...parent, children: parent.children.filter((c) => c !== id) };
  return ok({ ...form, items });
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

const DECLARATION_TITLE = 'Declaration';

/** Where a new Page of a Wizard goes: the end of the last Stage, or the end of the top container when it holds Pages. */
function lastPlace(form: Form): Container | undefined {
  const root = getContainer(form, form.root);
  const last = root?.children[root.children.length - 1];
  const stage = last === undefined ? undefined : getContainer(form, last);
  return stage?.level === 'stage' ? stage : root;
}

/**
 * A declaration Page (F-DCL-01, D-84): the words as an information text, a required "I agree", and, when asked, a required "Full name"
 * and a required "Date". The answers are ordinary questions, so the response stays flat. It is made in a Wizard only (D-98), and goes
 * to the end.
 */
export function addDeclarationPage(form: Form, input: DeclarationInput, ids: IdFn = newId): Result<{ form: Form; id: string }> {
  if (layoutOf(form) !== 'wizard') return fail('E_VALIDATION', 'layout', 'layout', 'A declaration Page needs a Wizard.');
  const words = wordsOf(input.text);
  if (!words.ok) return words;
  const title = input.title?.trim() || DECLARATION_TITLE;
  if (title.length > MAX_SECTION_TITLE) return fail('E_VALIDATION', 'title', 'title', `The title of a Page needs 1 to ${MAX_SECTION_TITLE} characters.`);
  const wanted: { label: string; type: Question['type'] }[] = [{ label: 'I agree', type: 'agree' }];
  if (input.fullName) wanted.push({ label: 'Full name', type: 'shortText' });
  if (input.date) wanted.push({ label: 'Date', type: 'date' });
  if (questionCount(form) + wanted.length > MAX_QUESTIONS) return fail('E_LIMIT', '', 'max-questions', `A form has at most ${MAX_QUESTIONS} questions.`);
  if (pageCount(form) >= MAX_PAGES) return fail('E_LIMIT', '', 'max-pages', `A form has at most ${MAX_PAGES} pages.`);
  if (infoCount(form) >= MAX_INFO_TEXTS) return fail('E_LIMIT', '', 'max-info-texts', `A form has at most ${MAX_INFO_TEXTS} information texts.`);
  const holder = lastPlace(form);
  if (!holder) return fail('E_VALIDATION', 'root', 'exists', 'The form has no top container.');
  const pageId = input.id ?? ids();
  if (Object.hasOwn(form.items, pageId)) return fail('E_VALIDATION', pageId, 'unique', 'This id is already used.');
  const infoId = ids();
  const taken = usedNames(form);
  const items: Form['items'] = { ...form.items, [infoId]: { id: infoId, kind: 'info', text: words.value } };
  const children = [infoId];
  for (const { label, type } of wanted) {
    const id = ids();
    const dataName = deriveDataName(label, taken);
    taken.add(dataName);
    items[id] = { id, kind: 'question', type, label, required: true, dataName };
    children.push(id);
  }
  items[pageId] = { id: pageId, kind: 'container', level: 'page', declaration: true, title, children };
  items[holder.id] = { ...holder, children: [...holder.children, pageId] };
  return ok({ form: { ...form, items }, id: pageId });
}
