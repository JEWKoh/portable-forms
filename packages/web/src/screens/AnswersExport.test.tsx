// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, click, getButton, mount, settle, text } from '../testing/dom';
import { buildForm } from '../testing/fixtures';
import { seeded } from '../testing/backend';
import { AnswersPage } from './Answers';

interface Saved {
  name: string;
  blob: Blob;
}

let saved: Saved[] = [];

beforeEach(() => {
  saved = [];
  const blobs = new Map<string, Blob>();
  let n = 0;
  URL.createObjectURL = (blob: Blob | MediaSource): string => {
    const url = `blob:csv-${++n}`;
    blobs.set(url, blob as Blob);
    return url;
  };
  URL.revokeObjectURL = () => undefined;
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    saved.push({ name: this.download, blob: blobs.get(this.href) as Blob });
  });
});

afterEach(async () => {
  await cleanup();
  vi.restoreAllMocks();
});

async function published() {
  const { form } = buildForm('Lunch order', [{ label: 'Name' }, { label: 'Dish', type: 'radio', options: ['Soup', 'Salad'] }, { label: 'Days', type: 'checkboxes', options: ['Mon', 'Tue'] }]);
  const made = await seeded(form);
  await made.backend.publishForm(form.id, 1);
  return { ...made, form };
}

/** The text of the file with its byte order mark, which reading a blob as text removes. */
const csvOf = async (): Promise<string> => {
  const blob = saved[0]?.blob as Blob;
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const bom = bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf;
  return `${bom ? '\uFEFF' : ''}${await blob.text()}`;
};

describe('export the answers as CSV (F-CSV-01)', () => {
  it('T-CSV-006: Export CSV downloads a file with the header, the answers as the responses page shows them, and a name from the title', async () => {
    const { backend, form } = await published();
    await backend.sendAnswer(form.id, { id: 'answer-00001', version: 1, values: { name: 'Sam', dish: 'soup', days: ['mon', 'tue'] } });
    await backend.sendAnswer(form.id, { id: 'answer-00002', version: 1, values: { name: 'Ana, "the" cook', dish: 'salad' } });
    const view = await mount(<AnswersPage backend={backend} formId={form.id} />);
    await settle();
    await click(getButton(view, 'Export CSV'));
    await settle();
    expect(saved).toHaveLength(1);
    expect(saved[0]?.name).toBe('Lunch-order-responses.csv');
    expect(saved[0]?.blob.type).toContain('text/csv');
    const lines = (await csvOf()).split('\r\n');
    expect(lines[0]).toBe('\uFEFF_id,_submitted_at,_version,name,dish,days');
    expect(lines).toHaveLength(4);
    expect(lines[1]).toMatch(/^answer-00002,.*,1,"Ana, ""the"" cook",Salad,$/);
    expect(lines[2]).toMatch(/^answer-00001,.*,1,Sam,Soup,Mon; Tue$/);
    expect(lines[3]).toBe('');
  });

  it('T-CSV-003: a cell that would start a formula in a spreadsheet gets a quote in front', async () => {
    const { backend, form } = await published();
    await backend.sendAnswer(form.id, { id: 'answer-00001', version: 1, values: { name: '=HYPERLINK("http://evil.example")' } });
    await backend.sendAnswer(form.id, { id: 'answer-00002', version: 1, values: { name: '+1' } });
    const view = await mount(<AnswersPage backend={backend} formId={form.id} />);
    await settle();
    await click(getButton(view, 'Export CSV'));
    await settle();
    const csv = await csvOf();
    expect(csv).toContain(`'+1`);
    expect(csv).toContain(`"'=HYPERLINK(""http://evil.example"")"`);
  });

  it('T-CSV-001: no answers give a file with the header row only', async () => {
    const { backend, form } = await published();
    const view = await mount(<AnswersPage backend={backend} formId={form.id} />);
    await settle();
    await click(getButton(view, 'Export CSV'));
    await settle();
    // With no answer there is no version to read the columns from, so the three fixed columns are the whole header.
    expect(await csvOf()).toBe('\uFEFF_id,_submitted_at,_version\r\n');
  });

  it('T-CSV-001: all answers are in the file, not only the first page of the screen', async () => {
    const { backend, form } = await published();
    for (let i = 0; i < 130; i++) await backend.sendAnswer(form.id, { id: `answer-${String(i).padStart(5, '0')}`, version: 1, values: { name: `Person ${i}` } });
    const view = await mount(<AnswersPage backend={backend} formId={form.id} pageSize={10} />);
    await settle();
    expect(view.querySelectorAll('ol.answers > li')).toHaveLength(10);
    await click(getButton(view, 'Export CSV'));
    await settle();
    const rows = (await csvOf()).split('\r\n').filter(Boolean);
    expect(rows).toHaveLength(131);
    expect(new Set(rows.map((r) => r.split(',')[0])).size).toBe(131);
  });

  it('T-CSV-004: answers of an older version keep their own columns and labels', async () => {
    const { backend, form } = await published();
    await backend.sendAnswer(form.id, { id: 'answer-00001', version: 1, values: { name: 'Sam', dish: 'soup' } });
    const current = await backend.getForm(form.id);
    const dish = Object.values(current.items).find((i) => i.kind === 'question' && i.dataName === 'dish');
    const next = { ...current, items: { ...current.items, [dish?.id ?? '']: { ...dish, label: 'Main dish' } } } as typeof current;
    const saved2 = await backend.saveForm(next, current.revision);
    await backend.publishForm(form.id, saved2.revision);
    await backend.sendAnswer(form.id, { id: 'answer-00002', version: 2, values: { name: 'Ana', dish: 'salad' } });
    const view = await mount(<AnswersPage backend={backend} formId={form.id} />);
    await settle();
    await click(getButton(view, 'Export CSV'));
    await settle();
    const lines = (await csvOf()).split('\r\n');
    expect(lines[0]).toBe('\uFEFF_id,_submitted_at,_version,name,dish,days');
    expect(lines[1]).toMatch(/^answer-00002,.*,2,Ana,Salad,$/);
    expect(lines[2]).toMatch(/^answer-00001,.*,1,Sam,Soup,$/);
  });

  it('T-CSV-006: a failure says so in a sentence and downloads nothing', async () => {
    const { backend, form } = await published();
    // The screen loads its first page, and only the export after it fails.
    let calls = 0;
    const failing = { ...backend, listAnswers: (...args: Parameters<typeof backend.listAnswers>) => (++calls > 1 ? Promise.reject(new Error('boom')) : backend.listAnswers(...args)) };
    const view = await mount(<AnswersPage backend={failing} formId={form.id} />);
    await settle();
    await click(getButton(view, 'Export CSV'));
    await settle();
    expect(saved).toHaveLength(0);
    expect(text(view)).toContain('The file could not be made.');
  });
});
