// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, mount, settle, text } from './testing/dom';
import { buildForm } from './testing/fixtures';
import { seeded } from './testing/backend';
import { App } from './App';

afterEach(cleanup);

describe('app', () => {
  it('T-STO-002: the hash chooses the screen, and a change of hash changes the screen', async () => {
    const { form } = buildForm('Lunch order', [{ label: 'Name' }]);
    const { backend } = await seeded(form);
    window.location.hash = '#/';
    const view = await mount(<App backend={backend} />);
    await settle();
    expect(view.querySelector('h1')?.textContent).toBe('Your forms');
    window.location.hash = `#/forms/${form.id}`;
    window.dispatchEvent(new HashChangeEvent('hashchange'));
    await settle();
    expect(text(view)).toContain('Form title');
    window.location.hash = '#/nothing-here';
    window.dispatchEvent(new HashChangeEvent('hashchange'));
    await settle();
    expect(text(view)).toContain('This page does not exist.');
  });

  it('T-A11Y-001: the page has one main area, a skip link, and the name of the product', async () => {
    const { backend } = await seeded();
    window.location.hash = '#/';
    const view = await mount(<App backend={backend} />);
    await settle();
    expect(view.querySelectorAll('main')).toHaveLength(1);
    expect(view.querySelector('a.skip')?.getAttribute('href')).toBe('#main');
    expect(text(view.querySelector('header') ?? view)).toContain('Portable Forms');
  });
});
