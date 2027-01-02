import { failWith, ok, type Problem, type Result } from '../errors.js';
import { ID_PATTERN } from '../ids.js';
import { findUncleanText } from '../text.js';
import { holdsOptions, inputSettingsProblem } from './inputLimits.js';
import { MAX_CLOSING, MAX_INFO_TEXT, MAX_INFO_TEXTS, MAX_PAGES, MAX_QUESTIONS, MAX_SECTIONS, MAX_STAGES, textLimitProblem } from './limits.js';
import { migrateForm } from './migrate.js';
import { choiceLimitProblem, isValidClosesAt, isValidMaxAnswers, MAX_SECTION_TITLE } from './rules.js';
import { mayHold, roleOf, type Role } from './tree.js';
import { isInputType, isLayout, isLevel, type Form, type Item } from './types.js';

const DATA_NAME = /^[a-z][a-z0-9_]{0,63}$/;
const STATUSES = ['draft', 'published', 'closed'];
const OPTION_VALUE = /^[a-z0-9][a-z0-9_]{0,63}$/;
const OPS = ['oneOf', 'noneOf', 'given'];

type Doc = Record<string, unknown>;

function isRecord(value: unknown): value is Doc {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function text(value: unknown, min: number, max: number): boolean {
  return typeof value === 'string' && value.trim().length >= min && value.length <= max;
}

function validOptions(options: unknown): boolean {
  if (!Array.isArray(options) || options.length > 50) return false;
  const ids = new Set<string>();
  const values = new Set<string>();
  for (const o of options as unknown[]) {
    if (!isRecord(o) || typeof o['id'] !== 'string' || !ID_PATTERN.test(o['id']) || ids.has(o['id']) || !text(o['label'], 1, 200)) return false;
    if (typeof o['value'] !== 'string' || !OPTION_VALUE.test(o['value']) || values.has(o['value'])) return false;
    ids.add(o['id']);
    values.add(o['value']);
  }
  return true;
}

function validCondition(c: unknown): boolean {
  if (!isRecord(c) || typeof c['questionId'] !== 'string' || typeof c['op'] !== 'string' || !OPS.includes(c['op'])) return false;
  const values = c['values'];
  if (values === undefined) return true;
  return Array.isArray(values) && values.length <= 50 && values.every((v) => typeof v === 'string' && v.length <= 200);
}

function validateHeader(form: Doc, add: Add): void {
  if (typeof form['id'] !== 'string' || !ID_PATTERN.test(form['id'])) add('id', 'pattern', 'The form id must be 8 to 64 letters, digits, - or _.');
  if (!text(form['title'], 1, 200)) add('title', 'length', 'The title needs 1 to 200 characters.');
  if (form['description'] !== undefined && !text(form['description'], 0, 2000)) add('description', 'length', 'The description has at most 2000 characters.');
  if (typeof form['status'] !== 'string' || !STATUSES.includes(form['status'])) add('status', 'enum', 'The status must be draft, published or closed.');
  if (typeof form['revision'] !== 'number' || !Number.isInteger(form['revision']) || form['revision'] < 0) add('revision', 'integer', 'The revision must be a whole number.');
  if (form['closesAt'] !== undefined && !isValidClosesAt(form['closesAt'])) add('closesAt', 'closesAt', 'The closing date must be a UTC time like 2028-03-01T17:00:00.000Z, from the year 2000 to 2100.');
  if (form['layout'] !== undefined && !isLayout(form['layout'])) add('layout', 'layout', 'The layout must be all, scroll or wizard');
  if (form['maxAnswers'] !== undefined && !isValidMaxAnswers(form['maxAnswers'])) add('maxAnswers', 'maxAnswers', 'The response limit must be a whole number from 1 to 10,000.');
  if (form['review'] !== undefined && typeof form['review'] !== 'boolean') add('review', 'review', 'The Page to check answers must be true or false.');
  if (form['closing'] !== undefined && !text(form['closing'], 1, MAX_CLOSING)) add('closing', 'closing', `The closing text needs 1 to ${MAX_CLOSING} characters.`);
}

const NESTED: Record<string, string> = {
  root: 'The top of the form holds the wrong kind of item',
  stage: 'A Stage holds Pages only',
  page: 'A Page holds Sections and questions only',
  section: 'A Section holds questions only',
};

/** One container: its list of children (counted in `owners`), its title, its level, and the table of which child fits (D-79). */
function validateContainer(item: Doc, key: string, form: Doc, owners: Map<string, number>, add: Add): void {
  const items = form['items'] as Doc;
  if (item['declaration'] !== undefined && (typeof item['declaration'] !== 'boolean' || item['level'] !== 'page')) add(key, 'declaration', 'Only a Page can be a declaration, and the flag is true or false.');
  const children = item['children'];
  if (!Array.isArray(children) || !children.every((c) => typeof c === 'string')) {
    add(key, 'children', 'The children must be a list of ids.');
    return;
  }
  const isRoot = key === form['root'];
  if (item['level'] !== undefined && (!isLevel(item['level']) || isRoot)) add(key, 'level', 'The level must be page or stage, and not on the top');
  const layout = isLayout(form['layout']) ? form['layout'] : undefined;
  const parent: Role = isRoot ? 'root' : isLevel(item['level']) ? item['level'] : 'section';
  const roles = new Set<Role>();
  for (const child of children) {
    owners.set(child, (owners.get(child) ?? 0) + 1);
    const found = Object.hasOwn(items, child) ? items[child] : undefined;
    if (found === undefined) add(child, 'exists', 'A list holds an id that is not an item.');
    else if (isRecord(found) && (found['kind'] === 'question' || found['kind'] === 'container' || found['kind'] === 'info')) {
      const role = roleOf(found as unknown as Item, child === form['root']);
      roles.add(role);
      if (!mayHold(parent, role, layout)) add(key, 'nested', NESTED[parent] ?? NESTED['section'] ?? '');
    }
  }
  if (isRoot && layout === 'wizard' && roles.has('page') && roles.has('stage')) add(key, 'nested', 'The top of a Wizard holds Pages or Stages, not both');
  if (item['title'] !== undefined && !text(item['title'], 1, MAX_SECTION_TITLE)) add(key, 'title', `The title needs 1 to ${MAX_SECTION_TITLE} characters`);
  if (item['condition'] !== undefined && (isRoot || !validCondition(item['condition']))) add(key, 'condition', isRoot ? 'The top of the form has no condition.' : 'The condition is not well formed.');
}

/** Every item on its own, and who holds it. Returns how many lists hold each id. */
function validateEachItem(form: Doc, items: Doc, add: Add): Map<string, number> {
  const owners = new Map<string, number>();
  const names = new Set<string>();
  for (const [key, item] of Object.entries(items)) {
    if (!ID_PATTERN.test(key)) add(key, 'pattern', 'The id of an item must be 8 to 64 letters, digits, - or _, and must not start with two underscores.');
    if (!isRecord(item)) {
      add(key, 'type', 'An item must be an object.');
      continue;
    }
    if (item['id'] !== key) add(key, 'id', 'The id of an item must equal its key.');
    if (item['kind'] === 'container') validateContainer(item, key, form, owners, add);
    else if (item['kind'] === 'question') validateQuestion(item, key, names, add);
    else if (item['kind'] === 'info') validateInfo(item, key, add);
    else add(key, 'kind', 'The kind must be question, container or info.');
  }
  return owners;
}

/** The ids reached from the root. */
function reachedFrom(rootId: string, items: Doc): Set<string> {
  const reached = new Set<string>();
  const walk = (id: string): void => {
    if (reached.has(id)) return;
    reached.add(id);
    const c = Object.hasOwn(items, id) ? items[id] : undefined;
    if (isRecord(c) && c['kind'] === 'container' && Array.isArray(c['children'])) for (const child of c['children'] as unknown[]) if (typeof child === 'string') walk(child);
  };
  walk(rootId);
  return reached;
}

/** An information text has words and nothing else (D-84). Its place is checked by the list that holds it. */
function validateInfo(item: Doc, key: string, add: Add): void {
  if (!text(item['text'], 1, MAX_INFO_TEXT)) add(key, 'text', `The information text needs 1 to ${MAX_INFO_TEXT} characters.`);
  for (const name of Object.keys(item)) if (!['id', 'kind', 'text'].includes(name)) add(key, 'info', 'An information text holds words only.');
}

function validateReach(form: Doc, items: Doc, owners: Map<string, number>, add: Add): void {
  for (const [id, n] of owners) if (n > 1) add(id, 'duplicate', 'An item stands in a list more than once.');
  for (const [key, item] of Object.entries(items)) {
    if (isRecord(item) && item['kind'] === 'container' && key !== form['root'] && !owners.has(key)) add(key, 'orphan', 'A section is in no list.');
  }
  const root = typeof form['root'] === 'string' && Object.hasOwn(items, form['root']) ? items[form['root']] : undefined;
  if (!isRecord(root) || root['kind'] !== 'container') {
    add('root', 'exists', 'The root must be a container.');
    return;
  }
  const reached = reachedFrom(root['id'] as string, items);
  for (const [key, item] of Object.entries(items)) {
    if (isRecord(item) && item['kind'] === 'question' && !reached.has(key)) add(key, 'orphan', 'A question is in no list.');
    if (isRecord(item) && item['kind'] === 'info' && !reached.has(key)) add(key, 'orphan', 'An information text is in no list.');
  }
}

/** Every broken rule of the form structure, all at once. Conditions are checked by findProblems. */
export function validateForm(form: unknown): Problem[] {
  const out: Problem[] = [];
  const add: Add = (path, rule, message) => void out.push({ path, rule, message });
  if (!isRecord(form)) return [{ path: 'form', rule: 'type', message: 'The form must be an object.' }];
  validateHeader(form, add);
  const items = form['items'];
  if (!isRecord(items)) {
    add('items', 'type', 'The items must be an object.');
    return out;
  }
  validateReach(form, items, validateEachItem(form, items, add), add);
  validateFrozen(form['frozenNames'], items, add);
  return out;
}

type Add = (path: string, rule: string, message: string) => void;

function frozenEntries(value: unknown): Map<string, { dataName: string; options: Record<string, string> }> | undefined {
  if (!isRecord(value)) return undefined;
  const out = new Map<string, { dataName: string; options: Record<string, string> }>();
  for (const [id, entry] of Object.entries(value)) {
    if (!isRecord(entry) || typeof entry['dataName'] !== 'string' || !DATA_NAME.test(entry['dataName'])) return undefined;
    const options = entry['options'];
    if (options !== undefined && (!isRecord(options) || !Object.values(options).every((v) => typeof v === 'string' && OPTION_VALUE.test(v)))) return undefined;
    out.set(id, { dataName: entry['dataName'], options: (options ?? {}) as Record<string, string> });
  }
  return out;
}

/** What was published stays (D-21): a name belongs to its question id for good, an option value to its option id. */
function validateFrozen(value: unknown, items: Doc, add: Add): void {
  if (value === undefined) return;
  const frozen = frozenEntries(value);
  if (!frozen) {
    add('frozenNames', 'frozenNames', 'The frozen names must be an object of data names and option values.');
    return;
  }
  const owners = new Map<string, string>();
  for (const [id, entry] of frozen) owners.set(entry.dataName, id);
  for (const [id, item] of Object.entries(items)) {
    if (!isRecord(item) || item['kind'] !== 'question' || typeof item['dataName'] !== 'string') continue;
    const mine = frozen.get(id);
    const owner = owners.get(item['dataName']);
    if (mine ? mine.dataName !== item['dataName'] : owner !== undefined) {
      add(`items.${id}.dataName`, 'frozen', 'A data name that was published belongs to its question for good.');
    }
    if (!mine || !Array.isArray(item['options'])) continue;
    for (const o of item['options'] as unknown[]) {
      if (!isRecord(o) || typeof o['id'] !== 'string' || typeof o['value'] !== 'string') continue;
      const kept = Object.hasOwn(mine.options, o['id']) ? mine.options[o['id']] : undefined;
      const reused = Object.entries(mine.options).some(([optionId, v]) => v === o['value'] && optionId !== o['id']);
      if (kept === undefined ? reused : kept !== o['value']) {
        add(`items.${id}.options.${o['id']}.value`, 'frozen', 'An option value that was published belongs to its option for good.');
      }
    }
  }
}

function validateQuestion(q: Doc, id: string, names: Set<string>, add: Add): void {
  const type = q['type'];
  if (!isInputType(type)) add(id, 'type', 'This kind of question does not exist.');
  if (!text(q['label'], 1, 200)) add(id, 'label', 'The label needs 1 to 200 characters.');
  if (q['help'] !== undefined && !text(q['help'], 0, 500)) add(id, 'help', 'The help text has at most 500 characters.');
  if (typeof q['required'] !== 'boolean') add(id, 'required', 'Required must be true or false.');
  const name = q['dataName'];
  if (typeof name !== 'string' || !DATA_NAME.test(name)) add(id, 'dataName', 'The data name must be lower case letters, digits and _, starting with a letter.');
  else if (names.has(name)) add(id, 'dataName-unique', 'Two questions have the same data name.');
  else names.add(name);
  const options = q['options'];
  const choice = holdsOptions(type);
  if (options !== undefined && !validOptions(options)) add(id, 'options', 'The options must have ids and labels of 1 to 200 characters.');
  else if (choice && (!Array.isArray(options) || options.length === 0)) add(id, 'options', 'A choice question needs at least one option.');
  else if (!choice && options !== undefined) add(id, 'options', 'Only choice questions have options.');
  if (q['condition'] !== undefined && !validCondition(q['condition'])) add(id, 'condition', 'The condition is not well formed.');
  const limits = choiceLimitProblem(type, q['minChoices'], q['maxChoices'], Array.isArray(options) ? options.length : 0);
  if (limits !== undefined) add(id, 'choiceLimits', limits);
  const chars = textLimitProblem(type, q['minLength'], q['maxLength']);
  if (chars !== undefined) add(id, 'textLimits', chars);
  const settings = inputSettingsProblem(type, q);
  if (settings !== undefined) add(id, 'settings', settings);
}

type Counted = 'question' | 'info' | 'section' | 'page' | 'stage';

/** How many items of one kind the form holds, the top container left out. A Section is a container without a level. */
function countOf(items: Doc, wanted: Counted, root: unknown): number {
  return Object.entries(items).filter(([key, i]) => {
    if (!isRecord(i) || key === root) return false;
    if (wanted === 'question') return i['kind'] === 'question';
    if (wanted === 'info') return i['kind'] === 'info';
    if (i['kind'] !== 'container') return false;
    return wanted === 'section' ? i['level'] !== 'page' && i['level'] !== 'stage' : i['level'] === wanted;
  }).length;
}

const LIMITS: { of: Counted; most: number; rule: string; message: string }[] = [
  { of: 'question', most: MAX_QUESTIONS, rule: 'max-questions', message: `A form has at most ${MAX_QUESTIONS} questions.` },
  { of: 'info', most: MAX_INFO_TEXTS, rule: 'max-info-texts', message: `A form has at most ${MAX_INFO_TEXTS} information texts.` },
  { of: 'section', most: MAX_SECTIONS, rule: 'max-sections', message: `A form has at most ${MAX_SECTIONS} sections.` },
  { of: 'page', most: MAX_PAGES, rule: 'max-pages', message: `A form has at most ${MAX_PAGES} pages.` },
  { of: 'stage', most: MAX_STAGES, rule: 'max-stages', message: `A form has at most ${MAX_STAGES} stages.` },
];

/** The count limit first (E_LIMIT), then the structure (E_VALIDATION). Does not convert or look at characters. */
export function checkForm(form: unknown): Result<Form> {
  if (isRecord(form) && isRecord(form['items'])) {
    for (const limit of LIMITS) {
      if (countOf(form['items'], limit.of, limit.of === 'question' || limit.of === 'info' ? undefined : form['root']) > limit.most) {
        return failWith('E_LIMIT', [{ path: 'items', rule: limit.rule, message: limit.message }]);
      }
    }
  }
  const problems = validateForm(form);
  return problems.length > 0 ? failWith('E_VALIDATION', problems) : ok(form as Form);
}

/** A form received from outside or read from a store: characters, then conversion, then the rules. */
export function parseForm(json: unknown): Result<Form> {
  const unclean = findUncleanText(json);
  if (unclean !== undefined) return failWith('E_BAD_REQUEST', [{ path: unclean, rule: 'characters', message: 'The text holds characters that cannot be stored.' }]);
  const migrated = migrateForm(json);
  return migrated.ok ? checkForm(migrated.value) : migrated;
}
