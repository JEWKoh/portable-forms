// @vitest-environment jsdom
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { editForm, type Form } from '@portable-forms/core';
import { BackendError } from '../backend/types';
import { createBlankForm } from '../forms';
import { cleanup, getByLabel, mount, text, type as typeInto, getButton, click } from '../testing/dom';
import { must } from '../testing/fixtures';
import { useAutosave } from './useAutosave';

/** A title field and the save state, wired the way the editor wires them. */
function Harness(props: { start: Form; save: (form: Form, revision: number) => Promise<Form>; onReady?: (api: { flush: () => Promise<boolean> }) => void }) {
  const [form, setForm] = useState(props.start);
  const autosave = useAutosave({ initialRevision: props.start.revision, save: props.save });
  props.onReady?.(autosave);
  return (
    <div>
      <label htmlFor="title">Form title</label>
      <input
        id="title"
        value={form.title}
        onChange={(e) => {
          const next = must(editForm(form, { title: e.target.value }));
          setForm(next);
          autosave.changed(next);
        }}
      />
      <p role="status">{autosave.text}</p>
      <button type="button" onClick={() => autosave.reset(7)}>
        Reload
      </button>
    </div>
  );
}

const start: Form = { ...createBlankForm('Lunch order', () => 'root-000001'), id: 'form-000001', revision: 1 };

function savedAs(form: Form, revision: number): Form {
  return { ...form, revision };
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(async () => {
  await cleanup();
  vi.useRealTimers();
});

async function advance(ms: number): Promise<void> {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

describe('autosave wiring', () => {
  it('T-QST-010: a change waits 800 ms, then one save runs, and the text goes Unsaved, Saving, Saved', async () => {
    let finish: () => void = () => undefined;
    const save = vi.fn(
      (form: Form, revision: number) =>
        new Promise<Form>((resolve) => {
          finish = () => resolve(savedAs(form, revision + 1));
        }),
    );
    const view = await mount(<Harness start={start} save={save} />);
    expect(text(view)).toContain('All changes saved');

    await typeInto(getByLabel(view, 'Form title'), 'Lunch orders');
    expect(text(view)).toContain('Unsaved changes');
    await typeInto(getByLabel(view, 'Form title'), 'Lunch orders for May');
    await advance(799);
    expect(save).not.toHaveBeenCalled();
    await advance(1);
    expect(save).toHaveBeenCalledTimes(1);
    expect(save.mock.calls[0]?.[0].title).toBe('Lunch orders for May');
    expect(save.mock.calls[0]?.[1]).toBe(1);
    expect(text(view)).toContain('Saving...');
    await act(async () => {
      finish();
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(text(view)).toContain('All changes saved');
    await advance(5000);
    expect(save).toHaveBeenCalledTimes(1);
  });

  it('T-QST-010: a change made while saving is saved next, with the new revision', async () => {
    const save = vi.fn((form: Form, revision: number) => Promise.resolve(savedAs(form, revision + 1)));
    let release: () => void = () => undefined;
    save.mockImplementationOnce((form, revision) => new Promise<Form>((resolve) => (release = () => resolve(savedAs(form, revision + 1)))));
    const view = await mount(<Harness start={start} save={save} />);
    await typeInto(getByLabel(view, 'Form title'), 'A');
    await advance(800);
    expect(text(view)).toContain('Saving...');
    await typeInto(getByLabel(view, 'Form title'), 'AB');
    await act(async () => {
      release();
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(text(view)).toContain('Unsaved changes');
    await advance(800);
    expect(save).toHaveBeenCalledTimes(2);
    expect(save.mock.calls[1]?.[0].title).toBe('AB');
    expect(save.mock.calls[1]?.[1]).toBe(2);
    expect(text(view)).toContain('All changes saved');
  });

  it('T-QST-011: a failed save shows "Not saved. Trying again." and is retried until it works', async () => {
    const save = vi
      .fn<(form: Form, revision: number) => Promise<Form>>()
      .mockRejectedValueOnce(new BackendError('E_NETWORK', 'The server did not answer.'))
      .mockImplementation((form, revision) => Promise.resolve(savedAs(form, revision + 1)));
    const view = await mount(<Harness start={start} save={save} />);
    await typeInto(getByLabel(view, 'Form title'), 'Lunch orders');
    await advance(800);
    expect(save).toHaveBeenCalledTimes(1);
    expect(text(view)).toContain('Not saved. Trying again.');
    await advance(1000);
    expect(save).toHaveBeenCalledTimes(2);
    expect(save.mock.calls[1]?.[0].title).toBe('Lunch orders');
    expect(text(view)).toContain('All changes saved');
  });

  it('T-QST-011: the wait before a retry grows after each failure', async () => {
    const save = vi.fn<(form: Form, revision: number) => Promise<Form>>().mockRejectedValue(new BackendError('E_NETWORK', 'The server did not answer.'));
    const view = await mount(<Harness start={start} save={save} />);
    await typeInto(getByLabel(view, 'Form title'), 'X');
    await advance(800);
    expect(save).toHaveBeenCalledTimes(1);
    await advance(999);
    expect(save).toHaveBeenCalledTimes(1);
    await advance(1);
    expect(save).toHaveBeenCalledTimes(2);
    await advance(1999);
    expect(save).toHaveBeenCalledTimes(2);
    await advance(1);
    expect(save).toHaveBeenCalledTimes(3);
    expect(text(view)).toContain('Not saved. Trying again.');
  });

  it('T-QST-012: a conflict stops saving, keeps the local text and asks for a reload', async () => {
    const save = vi.fn<(form: Form, revision: number) => Promise<Form>>().mockRejectedValue(new BackendError('E_CONFLICT', 'The form was saved by someone else.'));
    const view = await mount(<Harness start={start} save={save} />);
    await typeInto(getByLabel(view, 'Form title'), 'Lunch orders');
    await advance(800);
    expect(text(view)).toContain('This form changed elsewhere. Reload to see it.');
    await typeInto(getByLabel(view, 'Form title'), 'Lunch orders again');
    await advance(60000);
    expect(save).toHaveBeenCalledTimes(1);
    expect((getByLabel(view, 'Form title') as HTMLInputElement).value).toBe('Lunch orders again');
    expect(text(view)).toContain('This form changed elsewhere. Reload to see it.');
  });

  it('T-QST-012: after a reload the state is saved again and saving works with the new revision', async () => {
    const save = vi
      .fn<(form: Form, revision: number) => Promise<Form>>()
      .mockRejectedValueOnce(new BackendError('E_CONFLICT', 'The form was saved by someone else.'))
      .mockImplementation((form, revision) => Promise.resolve(savedAs(form, revision + 1)));
    const view = await mount(<Harness start={start} save={save} />);
    await typeInto(getByLabel(view, 'Form title'), 'Lunch orders');
    await advance(800);
    await click(getButton(view, 'Reload'));
    expect(text(view)).toContain('All changes saved');
    await typeInto(getByLabel(view, 'Form title'), 'Lunch orders 2');
    await advance(800);
    expect(save).toHaveBeenCalledTimes(2);
    expect(save.mock.calls[1]?.[1]).toBe(7);
  });

  it('T-QST-010: flush saves at once and says whether everything is saved', async () => {
    const save = vi.fn((form: Form, revision: number) => Promise.resolve(savedAs(form, revision + 1)));
    let api: { flush: () => Promise<boolean> } | undefined;
    const view = await mount(<Harness start={start} save={save} onReady={(a) => (api = a)} />);
    await typeInto(getByLabel(view, 'Form title'), 'Now');
    let result: boolean | undefined;
    await act(async () => {
      result = await api?.flush();
    });
    expect(result).toBe(true);
    expect(save).toHaveBeenCalledTimes(1);
    expect(text(view)).toContain('All changes saved');
  });
});
