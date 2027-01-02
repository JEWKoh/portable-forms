import { describe, expect, it } from 'vitest';
import { FORMAT_VERSION, migrateForm, type MigrationSteps } from './migrate.js';

const v0 = {
  id: 'form-000001',
  title: 'Old form',
  status: 'draft',
  revision: 3,
  note: 'unknown field that must survive',
  questions: [
    { id: 'q-000001', type: 'text', label: 'Name', required: true },
    { id: 'q-000002', type: 'choice', label: 'Colour', required: false, options: ['Red', 'Blue'] },
  ],
};

describe('format versions', () => {
  it('T-STO-004: a format 0 document is converted to the current format', () => {
    const result = migrateForm(v0);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const form = result.value;
    expect(form.formatVersion).toBe(FORMAT_VERSION);
    const root = form.items[form.root];
    expect(root).toEqual({ id: form.root, kind: 'container', children: ['q-000001', 'q-000002'] });
    expect(form.items['q-000001']).toMatchObject({ kind: 'question', type: 'shortText', label: 'Name', required: true });
    const colour = form.items['q-000002'];
    expect(colour?.kind === 'question' && colour.type).toBe('radio');
    expect(colour?.kind === 'question' && colour.options?.map((o) => o.label)).toEqual(['Red', 'Blue']);
    expect(colour?.kind === 'question' && colour.options?.map((o) => o.value)).toEqual(['red', 'blue']);
    expect(form.revision).toBe(3);
  });

  it('T-STO-004: conversion keeps fields it does not know', () => {
    const result = migrateForm(v0);
    expect(result.ok && (result.value as unknown as Record<string, unknown>)['note']).toBe('unknown field that must survive');
  });

  it('T-STO-004: a document without a number is format 0', () => {
    expect(migrateForm({ ...v0, formatVersion: undefined }).ok).toBe(true);
  });

  it('T-STO-004: a current document is returned as it is', () => {
    const first = migrateForm(v0);
    if (!first.ok) throw new Error('setup');
    const again = migrateForm(first.value);
    expect(again).toEqual({ ok: true, value: first.value });
  });

  it('T-STO-004: steps run one after the other, oldest first', () => {
    const calls: number[] = [];
    const steps: MigrationSteps = {
      0: (d) => (calls.push(0), { ...d, formatVersion: 1, a: 1 }),
      1: (d) => (calls.push(1), { ...d, formatVersion: 2, b: 2 }),
      2: (d) => (calls.push(2), { ...d, formatVersion: 3, c: 3 }),
    };
    const result = migrateForm({ formatVersion: 1, keep: true }, steps, 3);
    expect(calls).toEqual([1, 2]);
    expect(result).toEqual({ ok: true, value: { formatVersion: 3, keep: true, b: 2, c: 3 } });
  });

  it('T-STO-004: a newer format is refused with E_FORMAT_TOO_NEW and is not changed', () => {
    const doc = { formatVersion: 99, items: { x: 1 }, future: { deep: [1, 2] } };
    const copy = JSON.parse(JSON.stringify(doc)) as unknown;
    const result = migrateForm(doc);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.code).toBe('E_FORMAT_TOO_NEW');
    expect(doc).toEqual(copy);
  });

  it('T-STO-004: the newer-than-known check uses the version the caller says is current', () => {
    const result = migrateForm({ formatVersion: 2 }, {}, 1);
    expect(!result.ok && result.code).toBe('E_FORMAT_TOO_NEW');
  });

  it.each([null, 'text', 7, [], { formatVersion: '1' }, { formatVersion: 1.5 }, { formatVersion: -1 }])('T-STO-004: %j is refused with E_VALIDATION', (doc) => {
    const result = migrateForm(doc);
    expect(!result.ok && result.code).toBe('E_VALIDATION');
  });

  it('T-STO-004: a missing step is reported, never skipped', () => {
    const result = migrateForm({ formatVersion: 0 }, {}, 1);
    expect(!result.ok && result.code).toBe('E_VALIDATION');
  });

  it('T-STO-004: format 0 with a broken question list is refused', () => {
    expect(migrateForm({ id: 'form-000001', questions: 'no' }).ok).toBe(false);
    expect(migrateForm({ id: 'form-000001', questions: [7] }).ok).toBe(false);
  });

  it('T-STO-004: format 0 accepts a document with no questions and a radio spelled out', () => {
    const result = migrateForm({ id: 'form-000001', title: 'T' });
    expect(result.ok).toBe(true);
    const many = migrateForm({ id: 'form-000001', title: 'T', questions: [{ id: 'q-000001', type: 'multi', label: 'L', options: ['a'] }, { id: 'q-000002', type: 'mystery', label: 'M' }] });
    expect(many.ok && many.value.items['q-000001']).toMatchObject({ type: 'checkboxes' });
    expect(many.ok && many.value.items['q-000002']).toMatchObject({ type: 'shortText' });
  });
});

describe('format 1 to 2', () => {
  const v1 = {
    formatVersion: 1,
    id: 'form-000001',
    revision: 4,
    title: 'Lunch',
    status: 'published',
    publishedVersion: 2,
    root: 'root-000001',
    note: 'travels along',
    items: {
      'root-000001': { id: 'root-000001', kind: 'container', children: ['q-000001'] },
      'q-000001': { id: 'q-000001', kind: 'question', type: 'shortText', label: 'Name', required: false, dataName: 'name' },
    },
  };

  it('T-FMT-002: the current format is 3', () => {
    expect(FORMAT_VERSION).toBe(4);
  });

  it('T-FMT-002: the step only changes the number, everything else stays', () => {
    const result = migrateForm(v1);
    expect(result).toEqual({ ok: true, value: { ...v1, formatVersion: 4 } });
  });

  it('T-FMT-002: the input is not changed', () => {
    const copy = JSON.parse(JSON.stringify(v1)) as unknown;
    migrateForm(v1);
    expect(v1).toEqual(copy);
  });

  it('T-FMT-002: format 0 goes through all steps', () => {
    const result = migrateForm({ id: 'form-000001', title: 'Old', questions: [{ id: 'q-000001', type: 'text', label: 'Name' }] });
    expect(result.ok && result.value.formatVersion).toBe(4);
  });

  it('T-FMT-002: a form of format 2 only gets the new number', () => {
    const doc = { ...v1, formatVersion: 2, closesAt: '2028-03-01T17:00:00.000Z' };
    expect(migrateForm(doc)).toEqual({ ok: true, value: { ...doc, formatVersion: 4 } });
  });

  it('T-FMT-002: a form of format 3 only gets the new number', () => {
    const doc = { ...v1, formatVersion: 3, closesAt: '2028-03-01T17:00:00.000Z' };
    expect(migrateForm(doc)).toEqual({ ok: true, value: { ...doc, formatVersion: 4 } });
  });

  it('T-FMT-002: format 5 is refused with E_FORMAT_TOO_NEW and is not cut', () => {
    const doc = { ...v1, formatVersion: 5, future: { deep: [1] } };
    const result = migrateForm(doc);
    expect(!result.ok && result.code).toBe('E_FORMAT_TOO_NEW');
    expect(doc.future).toEqual({ deep: [1] });
  });
});
