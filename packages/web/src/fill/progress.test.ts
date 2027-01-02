// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { REVIEW_STEP_ID } from '@portable-forms/core';
import { wizardOf } from '../testing/fixtures';
import { clearDraft, saveDraft } from './draft';
import { clearProgress, loadProgress, progressKey, saveProgress } from './progress';

beforeEach(() => {
  window.localStorage.clear();
});

const built = wizardOf('Event feedback', [
  { title: 'Name', stage: 'Your details', questions: [{ label: 'Your name' }] },
  { title: 'Lunch', stage: 'Your order', questions: [{ label: 'Main dish' }] },
]);
const page = built.ids['page:Lunch'] ?? '';
const stage = built.ids['stage:Your details'] ?? '';

describe('T-STG-001: the progress of a Wizard is kept in the browser (D-85)', () => {
  it('the key is pf-wizard, the form and the version', () => {
    expect(progressKey('form-aaaa-0001', 3)).toBe('pf-wizard:form-aaaa-0001:3');
  });

  it('the open Page and the completed Stages come back, and the value holds no answers', () => {
    saveProgress(window.localStorage, 'form-aaaa-0001', 1, { page, stages: [stage] });
    expect(JSON.parse(window.localStorage.getItem(progressKey('form-aaaa-0001', 1)) ?? '')).toEqual({ page, stages: [stage] });
    expect(loadProgress(window.localStorage, 'form-aaaa-0001', 1, built.form)).toEqual({ page, stages: [stage] });
  });

  it('the Page to check answers can be the open Page, unless the form has none (D-86)', () => {
    saveProgress(window.localStorage, 'form-aaaa-0001', 1, { page: REVIEW_STEP_ID, stages: [stage] });
    expect(loadProgress(window.localStorage, 'form-aaaa-0001', 1, built.form)).toEqual({ page: REVIEW_STEP_ID, stages: [stage] });
    expect(loadProgress(window.localStorage, 'form-aaaa-0001', 1, { ...built.form, review: false })).toEqual({ stages: [stage] });
  });

  it('nothing kept gives an empty progress', () => {
    expect(loadProgress(window.localStorage, 'form-aaaa-0001', 1, built.form)).toEqual({ stages: [] });
  });

  it.each([
    ['text that is not JSON', 'not json'],
    ['a list', '[1]'],
    ['a number', '5'],
    ['a page that is a question', JSON.stringify({ page: built.ids['Your name'], stages: [] })],
    ['a page that is a Stage', JSON.stringify({ page: stage, stages: [] })],
    ['names the form does not have', JSON.stringify({ page: 'page-gone-0001', stages: ['stage-gone-001'] })],
    ['names that are the keys of an object', JSON.stringify({ page: '__proto__', stages: ['constructor', 7, null] })],
  ])('%s is never trusted: what the form does not have is dropped', (_name, raw) => {
    window.localStorage.setItem(progressKey('form-aaaa-0001', 1), raw);
    expect(loadProgress(window.localStorage, 'form-aaaa-0001', 1, built.form)).toEqual({ stages: [] });
  });

  it('a Stage that is a Page is dropped and the Page stays', () => {
    window.localStorage.setItem(progressKey('form-aaaa-0001', 1), JSON.stringify({ page, stages: [page] }));
    expect(loadProgress(window.localStorage, 'form-aaaa-0001', 1, built.form)).toEqual({ page, stages: [] });
  });

  it('a Stage that is there stays when the Page is not', () => {
    window.localStorage.setItem(progressKey('form-aaaa-0001', 1), JSON.stringify({ page: 'page-gone-0001', stages: [stage, stage] }));
    expect(loadProgress(window.localStorage, 'form-aaaa-0001', 1, built.form)).toEqual({ stages: [stage] });
  });

  it('another version of the form has its own progress', () => {
    saveProgress(window.localStorage, 'form-aaaa-0001', 1, { page, stages: [] });
    expect(loadProgress(window.localStorage, 'form-aaaa-0001', 2, built.form)).toEqual({ stages: [] });
  });

  it('it is removed with the draft when the form is sent, and on its own', () => {
    saveProgress(window.localStorage, 'form-aaaa-0001', 1, { page, stages: [] });
    saveDraft(window.localStorage, 'form-aaaa-0001', 1, new Map([['q-1', 'x']]));
    clearDraft(window.localStorage, 'form-aaaa-0001', 1);
    expect(window.localStorage.getItem(progressKey('form-aaaa-0001', 1))).toBeNull();
    saveProgress(window.localStorage, 'form-aaaa-0001', 1, { page, stages: [] });
    clearProgress(window.localStorage, 'form-aaaa-0001', 1);
    expect(window.localStorage.getItem(progressKey('form-aaaa-0001', 1))).toBeNull();
  });

  it('a full or blocked storage is not an error', () => {
    const broken = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('full');
      },
      removeItem: () => {
        throw new Error('blocked');
      },
    } as unknown as Storage;
    expect(() => saveProgress(broken, 'form-aaaa-0001', 1, { page, stages: [] })).not.toThrow();
    expect(() => clearProgress(broken, 'form-aaaa-0001', 1)).not.toThrow();
    expect(loadProgress(broken, 'form-aaaa-0001', 1, built.form)).toEqual({ stages: [] });
  });
});
