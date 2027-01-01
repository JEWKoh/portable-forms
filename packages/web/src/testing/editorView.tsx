import { act } from 'react';
import type { Form } from '@portable-forms/core';
import { vi } from 'vitest';
import { Editor } from '../screens/Editor';
import { seeded } from './backend';
import { click, mount, settle } from './dom';

/** An editor on a device backend with this form, and what it takes to read the list. */
export async function openEditor(form: Form) {
  const { backend, store } = await seeded(form);
  const view = await mount(<Editor backend={backend} formId={form.id} />);
  await settle();
  return { view, backend, store };
}

export const labelsOf = (view: HTMLElement): string[] => [...view.querySelectorAll('.row-label')].map((e) => e.textContent ?? '');

export function rowFor(view: HTMLElement, label: string): HTMLElement {
  const row = [...view.querySelectorAll<HTMLElement>('li.row')].find((li) => li.querySelector('.row-label')?.textContent === label);
  if (!row) throw new Error(`No row "${label}". Rows: ${labelsOf(view).join(' | ')}`);
  return row;
}

export function sectionFor(view: HTMLElement, title: string): HTMLElement {
  const found = [...view.querySelectorAll<HTMLElement>('li.section')].find((li) => li.querySelector('.section-title')?.textContent === title);
  if (!found) throw new Error(`No section "${title}"`);
  return found;
}

/** The labels of the questions inside one section, in order. */
export const insideSection = (view: HTMLElement, title: string): string[] => [...sectionFor(view, title).querySelectorAll('.row-label')].map((e) => e.textContent ?? '');

export async function openQuestion(view: HTMLElement, label: string): Promise<void> {
  await click(rowFor(view, label).querySelector('button.row-open') as HTMLElement);
}

/** The saved form as the backend has it, after the autosave had time to run. Needs fake timers. */
export async function savedOrder(backend: { getForm(id: string): Promise<Form> }, id: string): Promise<Form> {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(5000);
  });
  await settle();
  return backend.getForm(id);
}

/** The phone layout: matchMedia answers for the same width rule as the style sheet. */
export function phone(on: boolean): void {
  window.matchMedia = (query: string) => ({
    matches: on && query.includes('max-width: 719px'),
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    addListener: () => undefined,
    removeListener: () => undefined,
    onchange: null,
    dispatchEvent: () => false,
  });
}

/** Every control a keyboard can reach that is not inside something inert. */
export function reachable(root: ParentNode): HTMLElement[] {
  const all = [...root.querySelectorAll<HTMLElement>('a[href], button, input, select, textarea, [tabindex]')];
  return all.filter((el) => !el.closest('[inert]') && !el.closest('[hidden]') && !(el as HTMLButtonElement).disabled && el.getAttribute('tabindex') !== '-1');
}

/** The button that opens the Limits section of the open question. Its name is "Limits", or "Limits (set)" when something is set. */
export function limitsButton(view: HTMLElement): HTMLButtonElement | undefined {
  return [...view.querySelectorAll<HTMLButtonElement>('button[aria-expanded]')].find((b) => /^Limits( \(set\))?$/.test((b.textContent ?? '').trim()));
}

/** Opens the Limits section of the open question. It is closed at first (F-LIM-01). */
export async function openLimits(view: HTMLElement): Promise<void> {
  const button = limitsButton(view);
  if (!button) throw new Error('The open question has no Limits section.');
  if (button.getAttribute('aria-expanded') !== 'true') await click(button);
}
