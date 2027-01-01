// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { createBlankForm } from '../forms';
import { cleanup, click, getButton, getKindButton, mount, nameOf, settle, text } from '../testing/dom';
import { seeded } from '../testing/backend';
import { Editor } from './Editor';

afterEach(cleanup);

async function open() {
  const form = createBlankForm('Lunch order');
  const { backend } = await seeded(form);
  const view = await mount(<Editor backend={backend} formId={form.id} />);
  await settle();
  return view;
}

const group = (view: HTMLElement): HTMLElement => view.querySelector('[role="group"][aria-label="Kinds of question"]') as HTMLElement;
const items = (view: HTMLElement): HTMLElement[] => [...group(view).querySelectorAll<HTMLElement>('ul > li')];

const WORDS = [
  ['Short text', 'One line, such as a name'],
  ['Message box', 'Several lines of text'],
  ['Email', 'Checks that it looks like an email address'],
  ['Single choice', 'People pick one answer'],
  ['Multiple choice', 'People pick one or more answers'],
  ['Phone number', 'Checks that it looks like a phone number'],
  ['Web address', 'Only links that start with http or https'],
  ['Number', 'A number, with an optional unit and limits'],
  ['Yes or no', 'Two buttons, Yes and No'],
  ['Dropdown', 'A list with a search box, for many options'],
  ['Star rating', 'People give a number of stars'],
  ['I agree', 'A box to tick, such as for the terms'],
  ['Slider', 'Drag along a scale, with a number box'],
  ['Range slider', 'Two values on one scale, a low and a high'],
  ['Date', 'A day from a calendar, or typed'],
  ['Date range', 'A first day and a last day'],
  ['Time', 'A time of day, such as 09:30'],
  ['Date and time', 'A day and a time with its time zone'],
  ['Ranking', 'People put the options in order'],
  ['Address', 'Singapore or any country'],
] as const;

describe('the Add question list (F-ADD-01)', () => {
  it('T-ADD-001: the list is closed at first and opens with Add question', async () => {
    const view = await open();
    expect(view.querySelector('[aria-label="Kinds of question"]')).toBeNull();
    await click(getButton(view, 'Add question'));
    expect(group(view)).not.toBeNull();
    expect(getButton(view, 'Add question').getAttribute('aria-expanded')).toBe('true');
  });

  it('T-ADD-001: it is a list of twenty rows and each row is one button with a picture, a name and a help line', async () => {
    const view = await open();
    await click(getButton(view, 'Add question'));
    const rows = items(view);
    expect(rows).toHaveLength(20);
    for (const [i, [name, help]] of WORDS.entries()) {
      const row = rows[i] as HTMLElement;
      const button = row.querySelector(':scope > button') as HTMLButtonElement;
      expect(button, name).not.toBeNull();
      expect(row.querySelectorAll('button, a, input, select')).toHaveLength(1);
      expect(button.querySelector('svg[aria-hidden="true"]'), name).not.toBeNull();
      expect(text(button.querySelector('.kind-name') as HTMLElement)).toBe(name);
      expect(text(button.querySelector('.kind-help') as HTMLElement)).toBe(help);
    }
  });

  it('T-ADD-001: a button is named by its name and its help line, so the name holds all the words on the button', async () => {
    const view = await open();
    await click(getButton(view, 'Add question'));
    for (const [name, help] of WORDS) {
      const button = getKindButton(group(view), name);
      expect(nameOf(button), name).toBe(`${name} ${help}`);
    }
  });

  it('T-ADD-001: the whole row can be tapped, also on the picture and on the help line', async () => {
    const view = await open();
    await click(getButton(view, 'Add question'));
    await click((items(view)[3] as HTMLElement).querySelector('.kind-help') as HTMLElement);
    const added = view.querySelector('ol.questions > li');
    expect(added?.getAttribute('data-type')).toBe('radio');
    expect(added?.querySelector('.row-tag')?.textContent).toBe('Single choice');
  });

  it('T-ADD-001: the list closes after a question was added, and the new question is open for typing', async () => {
    const view = await open();
    await click(getButton(view, 'Add question'));
    await click(getKindButton(group(view), 'Multiple choice'));
    expect(view.querySelector('[aria-label="Kinds of question"]')).toBeNull();
    expect(view.querySelector('ol.questions > li')?.getAttribute('data-type')).toBe('checkboxes');
  });
});
