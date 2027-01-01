// @vitest-environment jsdom
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { encode } from 'uqr';
import { exportForm } from '@portable-forms/core';
import { cleanup, click, getButton, getByLabel, settle, text, type as typeInto } from '../testing/dom';
import { middle } from '../testing/fixtures';
import { openEditor, openQuestion } from '../testing/editorView';
import { modulesOf } from '../testing/qr';

interface Saved {
  name: string;
  href: string;
  blob: Blob;
}

let saved: Saved[] = [];
let revoked: string[] = [];

beforeEach(() => {
  saved = [];
  revoked = [];
  const blobs = new Map<string, Blob>();
  let n = 0;
  URL.createObjectURL = (blob: Blob | MediaSource): string => {
    const url = `blob:test-${++n}`;
    blobs.set(url, blob as Blob);
    return url;
  };
  URL.revokeObjectURL = (url: string): void => void revoked.push(url);
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    saved.push({ name: this.download, href: this.href, blob: blobs.get(this.href) as Blob });
  });
});

afterEach(async () => {
  await cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('save a form as a file (F-IMP-01)', () => {
  it('T-IMP-001: Save as file downloads the text the core makes, under a name from the title, and frees the address', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const { form } = middle();
    const { view, backend } = await openEditor(form);
    await click(getButton(view, 'Save as file'));
    expect(saved).toHaveLength(1);
    expect(saved[0]?.name).toBe('Event-feedback.json');
    expect(saved[0]?.blob.type).toContain('application/json');
    expect(await saved[0]?.blob.text()).toBe(exportForm(await backend.getForm(form.id)));
    // The address is freed a little later, because some browsers read it after the click returned.
    expect(revoked).toEqual([]);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2000);
    });
    expect(revoked).toEqual([saved[0]?.href]);
  });

  it('T-IMP-001: the file holds what is on the screen, also an edit that is not saved yet, and saving twice gives the same text', async () => {
    const { form } = middle();
    const { view } = await openEditor(form);
    await openQuestion(view, 'A');
    await typeInto(getByLabel(view, 'Question'), 'Alpha');
    await click(getButton(view, 'Save as file'));
    await click(getButton(view, 'Save as file'));
    const one = await saved[0]?.blob.text();
    expect(one).toContain('"label": "Alpha"');
    expect(await saved[1]?.blob.text()).toBe(one);
  });
});

describe('QR code of the link (F-QRC-01)', () => {
  it('T-QRC-001: a published form shows a code made from exactly the link in the field', async () => {
    const { form } = middle();
    const { view } = await openEditor(form);
    expect(view.querySelector('.share svg')).toBeNull();
    await click(getButton(view, 'Publish'));
    await settle();
    const link = (getByLabel(view, 'Link to fill this form') as HTMLInputElement).value;
    const svg = view.querySelector('.share svg') as SVGElement;
    expect(svg.getAttribute('role')).toBe('img');
    expect(svg.querySelector('title')?.textContent).toBe('QR code of the link to this form');
    expect(modulesOf(svg)).toEqual(encode(link).data);
    expect(text(view.querySelector('.share') as HTMLElement)).toContain('QR code of the link to this form');
  });

  it('T-QRC-001: a closed form shows no code, because it takes no answers', async () => {
    const { form } = middle();
    const { view } = await openEditor(form);
    await click(getButton(view, 'Publish'));
    await settle();
    await click(getButton(view, 'Close form'));
    await settle();
    expect(view.querySelector('.share svg')).toBeNull();
  });
});
