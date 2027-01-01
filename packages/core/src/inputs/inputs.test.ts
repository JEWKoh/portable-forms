import { describe, expect, it } from 'vitest';
import { INPUT_TYPES } from '../format/types.js';
import { question } from '../testing/fixtures.js';
import { handlerFor, INPUT_HANDLERS } from './index.js';

const options = [{ id: 'opt-a-0001', label: 'Cheese' }, { id: 'opt-b-0001', label: 'Olives' }];

describe('input handlers', () => {
  it('there is one handler for each type and nothing else', () => {
    expect(Object.keys(INPUT_HANDLERS).sort()).toEqual([...INPUT_TYPES].sort());
    for (const type of INPUT_TYPES) expect(handlerFor(type).type).toBe(type);
  });

  it.each([
    ['shortText', 'text'],
    ['longText', 'text'],
    ['email', 'text'],
    ['radio', 'text'],
  ])('%s takes a string and nothing else', (type) => {
    const h = handlerFor(type as 'shortText');
    expect(h.isShape('abc')).toBe(true);
    for (const bad of [{}, { a: 1 }, [], ['a'], 3, true, null, undefined]) expect(h.isShape(bad)).toBe(false);
  });

  it('checkboxes takes a list of strings and nothing else', () => {
    const h = handlerFor('checkboxes');
    expect(h.isShape(['a', 'b'])).toBe(true);
    expect(h.isShape([])).toBe(true);
    for (const bad of ['a', {}, [{}], [1], [['a']], null, undefined, 3]) expect(h.isShape(bad)).toBe(false);
  });

  it('text is trimmed and empty text is not given', () => {
    const q = question('q-000001');
    expect(handlerFor('shortText').normalise('  hi  ', q)).toBe('hi');
    expect(handlerFor('shortText').normalise('   ', q)).toBeUndefined();
    expect(handlerFor('radio').normalise('', q)).toBeUndefined();
    expect(handlerFor('checkboxes').normalise([], q)).toBeUndefined();
    expect(handlerFor('checkboxes').normalise(['a'], q)).toEqual(['a']);
  });

  it('the schema fragments carry the length limits', () => {
    const q = question('q-000001');
    expect(handlerFor('shortText').schema(q)).toMatchObject({ type: 'string', minLength: 1, maxLength: 500 });
    expect(handlerFor('longText').schema(q)).toMatchObject({ type: 'string', minLength: 1, maxLength: 5000 });
    expect(handlerFor('email').schema(q)).toMatchObject({ type: 'string', maxLength: 254 });
  });

  it('choice fragments list the option ids', () => {
    const q = question('q-000001', { type: 'checkboxes', options });
    expect(handlerFor('radio').schema(q)).toMatchObject({ type: 'string', enum: ['opt-a-0001', 'opt-b-0001'] });
    expect(handlerFor('checkboxes').schema(q)).toMatchObject({ type: 'array', minItems: 1, maxItems: 2, uniqueItems: true, items: { enum: ['opt-a-0001', 'opt-b-0001'] } });
    expect(handlerFor('radio').schema(question('q-000002'))).toMatchObject({ enum: [] });
  });

  it('an answer is shown as its labels', () => {
    const q = question('q-000001', { type: 'checkboxes', options });
    expect(handlerFor('checkboxes').render(['opt-b-0001', 'opt-a-0001'], q)).toBe('Olives, Cheese');
    expect(handlerFor('radio').render('opt-a-0001', q)).toBe('Cheese');
    expect(handlerFor('radio').render('gone-000001', q)).toBe('gone-000001');
    expect(handlerFor('shortText').render('Hello', q)).toBe('Hello');
    expect(handlerFor('checkboxes').render(['x'], question('q-000003'))).toBe('x');
  });

  it('which types have options', () => {
    expect(INPUT_TYPES.filter((t) => handlerFor(t).hasOptions)).toEqual(['radio', 'checkboxes']);
  });
});
