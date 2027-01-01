import { describe, expect, it } from 'vitest';
import { INPUT_TYPES } from '../format/types.js';
import { question } from '../testing/fixtures.js';
import { handlerFor, INPUT_HANDLERS } from './index.js';

const options = [{ id: 'opt-a-0001', label: 'Cheese', value: 'cheese' }, { id: 'opt-b-0001', label: 'Olives', value: 'olives' }];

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

  it('the text schema carries the limits of the designer, and the cap when there is no most', () => {
    expect(handlerFor('shortText').schema(question('q-000001', { minLength: 3, maxLength: 10 }))).toMatchObject({ minLength: 3, maxLength: 10 });
    expect(handlerFor('longText').schema(question('q-000001', { minLength: 3 }))).toMatchObject({ minLength: 3, maxLength: 5000 });
    expect(handlerFor('shortText').schema(question('q-000001', { maxLength: 10 }))).toMatchObject({ minLength: 1, maxLength: 10 });
  });

  it('choice fragments list the option values', () => {
    const q = question('q-000001', { type: 'checkboxes', options });
    expect(handlerFor('radio').schema(q)).toMatchObject({ type: 'string', enum: ['cheese', 'olives'] });
    expect(handlerFor('checkboxes').schema(q)).toMatchObject({ type: 'array', minItems: 1, maxItems: 2, uniqueItems: true, items: { enum: ['cheese', 'olives'] } });
    expect(handlerFor('radio').schema(question('q-000002'))).toMatchObject({ enum: [] });
  });

  it('an answer is shown as its labels', () => {
    const q = question('q-000001', { type: 'checkboxes', options });
    expect(handlerFor('checkboxes').render(['olives', 'cheese'], q)).toBe('Olives, Cheese');
    expect(handlerFor('radio').render('cheese', q)).toBe('Cheese');
    expect(handlerFor('radio').render('gone', q)).toBe('gone');
    expect(handlerFor('shortText').render('Hello', q)).toBe('Hello');
    expect(handlerFor('checkboxes').render(['x'], question('q-000003'))).toBe('x');
  });

  it('which types have options', () => {
    expect(INPUT_TYPES.filter((t) => handlerFor(t).hasOptions)).toEqual(['radio', 'checkboxes', 'dropdown', 'ranking']);
  });

  it('T-INP-010: an email address is checked by the rule of the HTML standard, with an ending and without stray dots', () => {
    const pattern = new RegExp((handlerFor('email').schema(question('q-000001', { type: 'email' })) as { pattern: string }).pattern, 'u');
    for (const good of ['ann@example.com', 'ann.lee+news@mail.example.co.uk', "o'neil_1@ex-ample.sg", 'a@b.museum', 'x@xn--bcher-kva.example', 'x@example.xn--p1ai']) expect(pattern.test(good), good).toBe(true);
    for (const bad of ['', 'ann', 'ann@', '@example.com', 'ann@example', 'ann@example.c', 'ann@example..com', 'ann@.example.com', 'ann@-example.com', 'ann@example-.com', '.ann@example.com', 'ann.@example.com', 'an..n@example.com', 'ann lee@example.com', 'ann@exam ple.com', 'ann@@example.com', 'ann@example.com.', 'ann@example.123', 'ann,bob@example.com', '<ann@example.com>', 'javascript:alert(1)@x']) expect(pattern.test(bad), bad).toBe(false);
  });

  it('T-INP-010: a long wrong address is refused at once', () => {
    const pattern = new RegExp((handlerFor('email').schema(question('q-000001', { type: 'email' })) as { pattern: string }).pattern, 'u');
    const start = Date.now();
    for (const text of ['a.'.repeat(5000), `a@${'a-'.repeat(5000)}`, `a@${'a.'.repeat(5000)}`, `${'a'.repeat(10000)}@`]) expect(pattern.test(text)).toBe(false);
    expect(Date.now() - start).toBeLessThan(500);
  });
});
