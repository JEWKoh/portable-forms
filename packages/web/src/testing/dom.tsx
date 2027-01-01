import { act, type ReactElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** Runs a change inside act, and lets the promises that follow it finish. */
async function inAct(change: () => void): Promise<void> {
  await act(async () => {
    change();
    await Promise.resolve();
  });
}

const mounted: { root: Root; container: HTMLElement }[] = [];

/** Puts a React element on the page and returns its container. `cleanup` removes everything. */
export async function mount(ui: ReactElement): Promise<HTMLElement> {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  mounted.push({ root, container });
  await inAct(() => {
    root.render(ui);
  });
  return container;
}

export async function cleanup(): Promise<void> {
  for (const { root, container } of mounted.splice(0)) {
    await inAct(() => {
      root.unmount();
    });
    container.remove();
  }
  document.body.innerHTML = '';
}

export function text(container: ParentNode): string {
  return (container.textContent ?? '').replace(/\s+/g, ' ').trim();
}

export function nameOf(el: Element): string {
  const aria = el.getAttribute('aria-label');
  if (aria !== null) return aria.trim();
  const by = el.getAttribute('aria-labelledby');
  if (by !== null) {
    return by
      .split(/\s+/)
      .map((id) => document.getElementById(id)?.textContent ?? '')
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();
  }
  return text(el);
}

/** The controls whose accessible name is this text (a label, aria-label or aria-labelledby). */
export function byLabel(container: ParentNode, label: string): HTMLElement[] {
  const found = new Set<HTMLElement>();
  for (const l of container.querySelectorAll('label')) {
    if (text(l) !== label && text(l).replace(/ \(required\)$/, '') !== label) continue;
    const control = l.htmlFor ? document.getElementById(l.htmlFor) : l.querySelector<HTMLElement>('input, select, textarea');
    if (control) found.add(control);
  }
  for (const el of container.querySelectorAll<HTMLElement>('[aria-label], [aria-labelledby]')) if (nameOf(el) === label) found.add(el);
  return [...found];
}

export function getByLabel(container: ParentNode, label: string): HTMLElement {
  const all = byLabel(container, label);
  const first = all[0];
  if (all.length !== 1 || !first) throw new Error(`Expected one control labelled "${label}", found ${all.length}.\n${container instanceof Element ? container.outerHTML.slice(0, 3000) : ''}`);
  return first;
}

export function queryButton(container: ParentNode, name: string): HTMLButtonElement | undefined {
  const all = [...container.querySelectorAll<HTMLButtonElement>('button')].filter((b) => nameOf(b) === name);
  if (all.length > 1) throw new Error(`Expected one button named "${name}", found ${all.length}.`);
  return all[0];
}

export function getButton(container: ParentNode, name: string): HTMLButtonElement {
  const button = queryButton(container, name);
  if (!button) {
    const names = [...container.querySelectorAll('button')].map(nameOf).join(' | ');
    throw new Error(`No button named "${name}". Buttons: ${names}`);
  }
  return button;
}

/** A row of the Add question list by its kind name. The button is named by the kind name and its help line. */
export function getKindButton(container: ParentNode, name: string): HTMLButtonElement {
  const found = [...container.querySelectorAll<HTMLButtonElement>('button.kind-row')].filter((b) => b.querySelector('.kind-name')?.textContent?.trim() === name);
  if (found.length !== 1 || !found[0]) throw new Error(`Expected one kind row named "${name}", found ${found.length}.`);
  return found[0];
}

export async function click(el: HTMLElement): Promise<void> {
  await inAct(() => {
    el.click();
  });
}

/** Types a whole value into a text field the way a browser reports it: one input event. */
export async function type(el: HTMLElement, value: string): Promise<void> {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  // React watches the value the browser sets. Going through the prototype setter makes React see the change.
  // eslint-disable-next-line @typescript-eslint/unbound-method
  const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
  if (!setter) throw new Error('not a text field');
  await inAct(() => {
    setter.call(el, value);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

/** Lets timers and promises run for `ms` of fake time. */
export async function wait(ms: number, advance: (ms: number) => Promise<unknown>): Promise<void> {
  await act(async () => {
    await advance(ms);
  });
}

/** Chooses the option with this text in a select, the way a person would. */
export async function select(el: HTMLElement, optionText: string): Promise<void> {
  if (!(el instanceof HTMLSelectElement)) throw new Error('not a select');
  const option = [...el.options].find((o) => text(o) === optionText);
  if (!option) throw new Error(`No option "${optionText}". Options: ${[...el.options].map(text).join(' | ')}`);
  await inAct(() => {
    el.value = option.value;
    el.dispatchEvent(new Event('change', { bubbles: true }));
  });
}

/** Lets pending promises finish, for example a load from the backend. */
export async function settle(): Promise<void> {
  await act(async () => {
    for (let i = 0; i < 30; i++) await Promise.resolve();
  });
}

export function optionTexts(el: HTMLElement): string[] {
  return el instanceof HTMLSelectElement ? [...el.options].map(text) : [];
}

/** A key press on an element, as the keyboard sends it (a keydown that bubbles). */
export async function press(el: Element | Document, key: string): Promise<void> {
  await inAct(() => {
    el.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
  });
}

/** A pointer event with a place on the screen. */
export async function pointer(el: Element | Document, type: string, init: { pointerType?: string; x?: number; y?: number } = {}): Promise<void> {
  await inAct(() => {
    el.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 1, pointerType: init.pointerType ?? 'mouse', clientX: init.x ?? 0, clientY: init.y ?? 0, button: 0 }));
  });
}
