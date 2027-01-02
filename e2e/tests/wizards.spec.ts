import { randomUUID } from 'node:crypto';
import { expect, test, type APIRequestContext, type Locator, type Page } from '@playwright/test';
import { expectNoAxeViolations, unique } from './support';

// Forms of format 4 are made through the API, because the editor for Pages comes in a later batch of Part 5.
// These tests run against the server. The device build needs the same forms in its own store, which the editor will make.

interface Made {
  id: string;
  title: string;
  link: string;
}

type Doc = Record<string, unknown>;

const YES = 'opt-yes-0001';
const NO = 'opt-no-00001';

function question(id: string, label: string, dataName: string, over: Doc = {}): Doc {
  return { id, kind: 'question', type: 'shortText', label, required: false, dataName, ...over };
}

function page(id: string, title: string, children: string[], over: Doc = {}): Doc {
  return { id, kind: 'container', level: 'page', title, children, ...over };
}

async function publishForm(request: APIRequestContext, body: Doc, id: string, title: string): Promise<Made> {
  const created = await request.post('/api/forms', { data: body });
  expect(created.status()).toBe(201);
  const revision = ((await created.json()) as { revision: number }).revision;
  const published = await request.post(`/api/forms/${id}/publish`, { headers: { 'If-Match': `"${revision}"` } });
  expect(published.status()).toBe(200);
  return { id, title, link: `/#/f/${id}` };
}

/**
 * Four Pages. "Reasons" shows only when "Did you enjoy it?" is No. Three Pages are counted when it is Yes.
 * About you: a required name and the choice. Details: a required email and a nickname of at most 5 letters. Last words: a note.
 */
async function wizard(request: APIRequestContext, withStages = false): Promise<Made> {
  const id = randomUUID();
  const root = randomUUID();
  const title = unique('Event feedback');
  const enjoy = question('q-enjoy-0001', 'Did you enjoy it?', 'enjoy', { type: 'radio', options: [{ id: YES, label: 'Yes', value: 'yes' }, { id: NO, label: 'No', value: 'no' }] });
  const items: Record<string, Doc> = {
    'q-name-00001': question('q-name-00001', 'Your name', 'your_name', { required: true }),
    'q-enjoy-0001': enjoy,
    'q-email-0001': question('q-email-0001', 'Your email', 'email', { type: 'email', required: true }),
    'q-nick-00001': question('q-nick-00001', 'Nickname', 'nickname', { maxLength: 5 }),
    'q-wrong-0001': question('q-wrong-0001', 'What went wrong?', 'wrong', { required: true }),
    'q-notes-0001': question('q-notes-0001', 'Notes', 'notes', { type: 'longText' }),
    'page-one-0001': page('page-one-0001', 'About you', ['q-name-00001', 'q-enjoy-0001']),
    'page-two-0001': page('page-two-0001', 'Details', ['q-email-0001', 'q-nick-00001']),
    'page-three-01': page('page-three-01', 'Reasons', ['q-wrong-0001'], { condition: { questionId: 'q-enjoy-0001', op: 'oneOf', values: [NO] } }),
    'page-four-001': page('page-four-001', 'Last words', ['q-notes-0001']),
  };
  let top = ['page-one-0001', 'page-two-0001', 'page-three-01', 'page-four-001'];
  if (withStages) {
    items['stage-one-0001'] = { id: 'stage-one-0001', kind: 'container', level: 'stage', title: 'Your details', children: ['page-one-0001', 'page-two-0001'] };
    items['stage-two-0001'] = { id: 'stage-two-0001', kind: 'container', level: 'stage', title: 'Your view', children: ['page-three-01', 'page-four-001'] };
    top = ['stage-one-0001', 'stage-two-0001'];
  }
  items[root] = { id: root, kind: 'container', children: top };
  return publishForm(request, { formatVersion: 4, id, revision: 0, title, status: 'draft', root, layout: 'wizard', items }, id, title);
}

/** One long page with a required name, a required email and a required choice, for the click test of the Send button. */
async function longPage(request: APIRequestContext): Promise<Made> {
  const id = randomUUID();
  const root = randomUUID();
  const title = unique('Lunch order');
  const items: Record<string, Doc> = {
    'q-name-00001': question('q-name-00001', 'Your name', 'your_name', { required: true }),
    'q-email-0001': question('q-email-0001', 'Your email', 'email', { type: 'email', required: true }),
    'q-dish-00001': question('q-dish-00001', 'Main dish', 'dish', { type: 'radio', required: true, options: [{ id: YES, label: 'Soup', value: 'soup' }, { id: NO, label: 'Salad', value: 'salad' }] }),
    [root]: { id: root, kind: 'container', children: ['q-name-00001', 'q-email-0001', 'q-dish-00001'] },
  };
  return publishForm(request, { formatVersion: 4, id, revision: 0, title, status: 'draft', root, items }, id, title);
}

const stepLine = (page: Page): Locator => page.locator('.wizard-step');
const pageTitle = (page: Page, name: string): Locator => page.getByRole('heading', { level: 2, name, exact: true });

async function answersOf(request: APIRequestContext, id: string): Promise<{ values: Record<string, unknown> }[]> {
  const r = await request.get(`/api/forms/${id}/answers`);
  return ((await r.json()) as { items: { values: Record<string, unknown> }[] }).items;
}

test('T-WIZ-001: Next checks the open Page, Back never does, and a required answer left empty is named', async ({ page, request }) => {
  const made = await wizard(request);
  await page.goto(made.link);
  await expect(page.getByRole('heading', { level: 1, name: made.title })).toBeVisible();
  await expect(stepLine(page)).toHaveText('Step 1 of 4');
  await expect(pageTitle(page, 'About you')).toBeVisible();
  await expect(page.getByLabel('Your email')).toHaveCount(0);

  await page.getByRole('button', { name: 'Next' }).click();
  await expect(page.locator('[data-question] .error')).toHaveText(['Please fill in this field']);
  await expect(stepLine(page)).toHaveText('Step 1 of 4');
  await expect(page.locator('.mistake-line')).toContainText('1 answer needs checking');
  await expect(page.getByRole('button', { name: 'Go to the first one' })).toBeVisible();
  await expectNoAxeViolations(page);

  // The mistake goes when the answer is right, and nothing typed is lost (F-MSG-02).
  await page.getByLabel('Your name').fill('Sam');
  await expect(page.locator('[data-question] .error')).toHaveCount(0);
  await expect(page.locator('.mistake-line')).toHaveText('');
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(stepLine(page)).toHaveText('Step 2 of 4');
  await expect(page.locator('[data-question] .error')).toHaveCount(0);

  // Back checks nothing, and the email that is half typed is still there.
  await page.getByLabel('Your email').fill('half typed');
  await page.getByRole('button', { name: 'Back' }).click();
  await expect(page.locator('[data-question] .error')).toHaveCount(0);
  await expect(page.getByLabel('Your name')).toHaveValue('Sam');
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(page.getByLabel('Your email')).toHaveValue('half typed');
});

test('T-WIZ-002: the step is in words, a hidden Page is not counted, and the browser page title follows', async ({ page, request }) => {
  const made = await wizard(request);
  await page.goto(made.link);
  await expect(stepLine(page)).toHaveText('Step 1 of 4');
  await expect(page).toHaveTitle(`Step 1 of 4: About you - ${made.title}`);
  await page.getByRole('radio', { name: 'No', exact: true }).check();
  await expect(stepLine(page)).toHaveText('Step 1 of 5');
  await page.getByRole('radio', { name: 'Yes', exact: true }).check();
  await expect(stepLine(page)).toHaveText('Step 1 of 4');
  await page.getByLabel('Your name').fill('Sam');
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(page).toHaveTitle(`Step 2 of 4: Details - ${made.title}`);
});

test('T-WIZ-003: after Next and Back the focus is on the title of the Page', async ({ page, request }) => {
  const made = await wizard(request);
  await page.goto(made.link);
  await page.getByLabel('Your name').fill('Sam');
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(pageTitle(page, 'Details')).toBeFocused();
  await page.getByRole('button', { name: 'Back' }).click();
  await expect(pageTitle(page, 'About you')).toBeFocused();
  // The keyboard alone goes on: Enter in the name box is Next.
  await page.getByLabel('Your name').press('Enter');
  await expect(pageTitle(page, 'Details')).toBeFocused();
});

test('T-WIZ-005: choosing an answer does not move to the next Page', async ({ page, request }) => {
  const made = await wizard(request);
  await page.goto(made.link);
  await page.getByRole('radio', { name: 'Yes', exact: true }).check();
  await expect(stepLine(page)).toHaveText('Step 1 of 4');
  await expect(pageTitle(page, 'About you')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Thank you' })).toHaveCount(0);
});

test('T-WIZ-004 and T-STG-001: a reload in the middle goes on at the same Page, and one response is sent at the end', async ({ page, request }) => {
  const made = await wizard(request, true);
  await page.goto(made.link);
  await expect(page.locator('.stage-list li')).toHaveText(['Your details', 'Your view']);
  await expect(page.getByText('Your answers are kept in this browser on this device. They stay until you send the form or clear your browser data.')).toBeVisible();

  await page.getByLabel('Your name').fill('Sam');
  await page.getByRole('radio', { name: 'Yes', exact: true }).check();
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByLabel('Your email').fill('sam@example.com');
  await page.getByRole('button', { name: 'Next' }).click();
  // Yes hides the Reasons Page, so the second Stage opens on the last Page, and the first Stage is completed.
  await expect(pageTitle(page, 'Last words')).toBeVisible();
  await expect(stepLine(page)).toHaveText('Step 3 of 4');
  await expect(page.getByRole('button', { name: 'Your details' })).toBeVisible();
  await page.getByLabel('Notes').fill('Good');
  // The draft is kept a moment after the last key.
  await page.waitForFunction(([form]) => (window.localStorage.getItem(`pf-draft:${form}:1`) ?? '').includes('Good'), [made.id]);
  expect(await answersOf(request, made.id)).toHaveLength(0);

  await page.reload();
  await expect(pageTitle(page, 'Last words')).toBeVisible();
  await expect(stepLine(page)).toHaveText('Step 3 of 4');
  await expect(page.getByLabel('Notes')).toHaveValue('Good');
  await page.getByRole('button', { name: 'Your details' }).click();
  await expect(pageTitle(page, 'About you')).toBeVisible();
  await expect(page.getByLabel('Your name')).toHaveValue('Sam');
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(pageTitle(page, 'Last words')).toBeVisible();

  // Send is on the Page to check answers, which is the last step.
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(pageTitle(page, 'Check your answers')).toBeVisible();
  await expect(stepLine(page)).toHaveText('Step 4 of 4');
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByRole('heading', { name: 'Thank you' })).toBeVisible();
  const stored = await answersOf(request, made.id);
  expect(stored).toHaveLength(1);
  expect(stored[0]?.values).toEqual({ your_name: 'Sam', enjoy: 'yes', email: 'sam@example.com', notes: 'Good' });
  // What was kept on this device is gone once the form is sent.
  expect(await page.evaluate(() => Object.keys(window.localStorage).filter((k) => k.startsWith('pf-wizard:') || k.startsWith('pf-draft:')))).toEqual([]);
});

test('T-CND-013: the questions of a hidden Page are not asked and not sent', async ({ page, request }) => {
  const made = await wizard(request);
  await page.goto(made.link);
  await page.getByLabel('Your name').fill('Sam');
  await page.getByRole('radio', { name: 'No', exact: true }).check();
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByLabel('Your email').fill('sam@example.com');
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(pageTitle(page, 'Reasons')).toBeVisible();
  await page.getByLabel('What went wrong?').fill('Too slow');
  await page.getByRole('button', { name: 'Back' }).click();
  await page.getByRole('button', { name: 'Back' }).click();
  await page.getByRole('radio', { name: 'Yes', exact: true }).check();
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(pageTitle(page, 'Last words')).toBeVisible();
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByRole('heading', { name: 'Thank you' })).toBeVisible();
  const stored = await answersOf(request, made.id);
  expect(stored).toHaveLength(1);
  expect(stored[0]?.values).toEqual({ your_name: 'Sam', enjoy: 'yes', email: 'sam@example.com' });
});

test('T-MSG-001: Send on a long page shows the count above the button, and the way to the first mistake', async ({ page, request }) => {
  const made = await longPage(request);
  await page.goto(made.link);
  await page.getByRole('button', { name: 'Send' }).click();
  const mistakes = page.locator('.mistake-line');
  await expect(mistakes).toContainText('3 answers need checking');
  // The sentence for a screen reader stays.
  await expect(page.getByRole('alert').filter({ hasText: 'Please check 3 answers before sending.' })).toHaveCount(1);
  const line = await mistakes.boundingBox();
  const send = await page.getByRole('button', { name: 'Send' }).boundingBox();
  if (!line || !send) throw new Error('No box.');
  expect(line.y + line.height).toBeLessThanOrEqual(send.y + 0.5);
  await page.getByLabel('Your name').fill('Sam');
  await expect(mistakes).toContainText('2 answers need checking');
  await page.getByRole('button', { name: 'Go to the first one' }).click();
  await expect(page.getByLabel('Your email')).toBeFocused();
  await page.getByLabel('Your email').fill('sam@example.com');
  await page.getByRole('radio', { name: 'Soup', exact: true }).check();
  await expect(mistakes).toHaveText('');
  await expectNoAxeViolations(page);
});

/** Puts a text in a field the way typing does, without any mouse or key, so the mouse button stays down. */
async function setValue(field: Locator, value: string): Promise<void> {
  await field.evaluate((el, next) => {
    // React watches the value that the browser sets, so the value goes through the setter of the prototype.
    // eslint-disable-next-line @typescript-eslint/unbound-method
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
    setter?.call(el, next);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }, value);
}

/**
 * A real press: the mouse goes down on the button, a mistake appears, and the mouse goes up. The button must not have moved,
 * so the release is on the same button and the click counts (F-TST-04, D-53, D-91).
 */
async function pressWhileMistakeAppears(page: Page, button: Locator, makeMistake: () => Promise<void>): Promise<void> {
  await button.evaluate((el) => {
    (window as unknown as { __clicks: number }).__clicks = 0;
    el.addEventListener('click', () => {
      (window as unknown as { __clicks: number }).__clicks += 1;
    });
  });
  const before = await button.boundingBox();
  if (!before) throw new Error('The button has no box.');
  await page.mouse.move(before.x + before.width / 2, before.y + before.height / 2);
  await page.mouse.down();
  await makeMistake();
  await expect(page.locator('[data-question] .error')).toHaveCount(1);
  const during = await button.boundingBox();
  expect(during).toEqual(before);
  await page.mouse.up();
  expect(await page.evaluate(() => (window as unknown as { __clicks: number }).__clicks)).toBe(1);
}

test('T-TST-004: on a long page a mistake that appears between press and release does not move Send', async ({ page, request }) => {
  const made = await longPage(request);
  await page.goto(made.link);
  // A first Send has shown the mistakes, so the places of the next ones are kept from now on.
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.locator('[data-question] .error')).toHaveCount(3);
  await page.getByLabel('Your name').fill('Sam');
  await page.getByLabel('Your email').fill('sam@example.com');
  await page.getByRole('radio', { name: 'Soup', exact: true }).check();
  await expect(page.locator('[data-question] .error')).toHaveCount(0);

  await pressWhileMistakeAppears(page, page.getByRole('button', { name: 'Send' }), () => setValue(page.getByLabel('Your email'), 'x'));
  await expect(page.locator('.mistake-line')).toContainText('1 answer needs checking');
});

test('T-TST-004: in a Wizard a mistake that appears between press and release does not move Next', async ({ page, request }) => {
  const made = await wizard(request);
  await page.goto(made.link);
  await page.getByLabel('Your name').fill('Sam');
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(page.locator('[data-question] .error')).toHaveCount(1);
  await page.getByLabel('Your email').fill('sam@example.com');
  await expect(page.locator('[data-question] .error')).toHaveCount(0);

  await pressWhileMistakeAppears(page, page.getByRole('button', { name: 'Next' }), () => setValue(page.getByLabel('Nickname'), 'far too long'));
  // The click counted: Next checked the Page and stayed, with the mistake named.
  await expect(pageTitle(page, 'Details')).toBeVisible();
  await expect(page.locator('.mistake-line')).toContainText('1 answer needs checking');
});

test('T-WIZ-002: a Wizard has no accessibility violations on a Page, with mistakes, and with Stages', async ({ page, request }) => {
  const made = await wizard(request, true);
  await page.goto(made.link);
  await expectNoAxeViolations(page);
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(page.locator('[data-question] .error')).toHaveCount(1);
  await expectNoAxeViolations(page);
  await page.getByLabel('Your name').fill('Sam');
  await page.getByRole('button', { name: 'Next' }).click();
  await expectNoAxeViolations(page);
});

/**
 * Two Pages and a declaration Page, with closing words. "Hello" shows the name from Page 1 inside an information text.
 * The declaration holds the words, "I agree" and a full name, all required.
 */
async function declarationForm(request: APIRequestContext, over: Doc = {}): Promise<Made & { root: string }> {
  const id = randomUUID();
  const root = randomUUID();
  const title = unique('Visit form');
  const items: Record<string, Doc> = {
    'q-name-00001': question('q-name-00001', 'Your name', 'your_name', { required: true }),
    'info-hello-1': { id: 'info-hello-1', kind: 'info', text: 'Hello {{q-name-00001}}, please read this.' },
    'info-decl-01': { id: 'info-decl-01', kind: 'info', text: 'I declare that the information I gave is true.' },
    'q-agree-0001': question('q-agree-0001', 'I agree', 'i_agree', { type: 'agree', required: true }),
    'q-full-00001': question('q-full-00001', 'Full name', 'full_name', { required: true }),
    'page-one-0001': page('page-one-0001', 'About you', ['q-name-00001']),
    'page-two-0001': page('page-two-0001', 'Please read', ['info-hello-1']),
    'page-decl-001': page('page-decl-001', 'Declaration', ['info-decl-01', 'q-agree-0001', 'q-full-00001'], { declaration: true }),
    [root]: { id: root, kind: 'container', children: ['page-one-0001', 'page-two-0001', 'page-decl-001'] },
  };
  const made = await publishForm(request, { formatVersion: 4, id, revision: 0, title, status: 'draft', root, layout: 'wizard', closing: 'We will call you on Monday.', items, ...over }, id, title);
  return { ...made, root };
}

const reviewRows = (page: Page): Locator => page.locator('.review .review-item');

test('T-DCL-001: a declaration Page needs "I agree", says so in words, and its wording is frozen with the published version', async ({ page, request }) => {
  const made = await declarationForm(request);
  await page.goto(made.link);
  await page.getByLabel('Your name').fill('Sam');
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(pageTitle(page, 'Declaration')).toBeVisible();
  await expect(page.getByText('I declare that the information I gave is true.')).toBeVisible();
  await expect(page.getByLabel('I agree')).not.toBeChecked();

  await page.getByRole('button', { name: 'Next' }).click();
  await expect(page.locator('[data-question] .error')).toHaveText(['Tick the box to agree', 'Please fill in this field']);
  await expect(page.locator('.mistake-line')).toContainText('2 answers need checking');
  await expect(pageTitle(page, 'Declaration')).toBeVisible();
  await expectNoAxeViolations(page);

  // The server checks with the published version, whatever the page did.
  const refused = await request.post(`/api/public/forms/${made.id}/answers`, { data: { id: randomUUID(), version: 1, values: { your_name: 'Sam', full_name: 'Sam Lee' } } });
  expect(refused.status()).toBe(422);
  expect(await answersOf(request, made.id)).toHaveLength(0);

  // A change of the draft after publishing does not reach the person who fills the form.
  const draft = (await (await request.get(`/api/forms/${made.id}`)).json()) as Doc & { revision: number; items: Record<string, Doc> };
  const changed = { ...draft, closing: 'Other words.', items: { ...draft.items, 'info-decl-01': { id: 'info-decl-01', kind: 'info', text: 'Changed words.' } } };
  const saved = await request.put(`/api/forms/${made.id}`, { data: changed, headers: { 'If-Match': `"${draft.revision}"` } });
  expect(saved.status()).toBe(200);
  await page.reload();
  await expect(page.getByText('I declare that the information I gave is true.')).toBeVisible();
  await expect(page.getByText('Changed words.')).toHaveCount(0);
});

test('T-RVW-001: the Page to check answers lists every answer, Change comes back to it, and a finished Stage shows no summary', async ({ page, request }) => {
  const made = await wizard(request, true);
  await page.goto(made.link);
  await page.getByLabel('Your name').fill('Sam');
  await page.getByRole('radio', { name: 'Yes', exact: true }).check();
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByLabel('Your email').fill('sam@example.com');
  await page.getByRole('button', { name: 'Next' }).click();
  // The first Stage is completed. Nothing lists its answers again.
  await expect(pageTitle(page, 'Last words')).toBeVisible();
  await expect(page.locator('.review')).toHaveCount(0);
  await page.getByLabel('Notes').fill('Good');
  await page.getByRole('button', { name: 'Next' }).click();

  await expect(pageTitle(page, 'Check your answers')).toBeVisible();
  await expect(stepLine(page)).toHaveText('Step 4 of 4');
  await expect(page.getByRole('button', { name: 'Send' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Next' })).toHaveCount(0);
  await expect(page.locator('.review').getByRole('heading', { name: 'Your details', exact: true })).toBeVisible();
  await expect(page.locator('.review').getByRole('heading', { name: 'Your view', exact: true })).toBeVisible();
  await expect(reviewRows(page).locator('dt')).toHaveText(['Your name', 'Did you enjoy it?', 'Your email', 'Nickname', 'Notes']);
  await expect(reviewRows(page).locator('.review-answer')).toHaveText(['Sam', 'Yes', 'sam@example.com', 'Not answered', 'Good']);
  await expect(page.getByText('What went wrong?')).toHaveCount(0);
  await expectNoAxeViolations(page);

  // Change goes to the Page of the answer, and Next comes straight back.
  await page.getByRole('button', { name: 'Change Your email' }).click();
  await expect(pageTitle(page, 'Details')).toBeVisible();
  await page.getByLabel('Your email').fill('sam.lee@example.com');
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(pageTitle(page, 'Check your answers')).toBeVisible();
  await expect(reviewRows(page).locator('.review-answer').nth(2)).toHaveText('sam.lee@example.com');

  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByRole('heading', { name: 'Thank you' })).toBeVisible();
  const stored = await answersOf(request, made.id);
  expect(stored).toHaveLength(1);
  expect(stored[0]?.values).toEqual({ your_name: 'Sam', enjoy: 'yes', email: 'sam.lee@example.com', notes: 'Good' });
});

test('T-RVW-001: the Change buttons are touch targets of 44 px at 320 px wide, and the Page has no axe violations there', async ({ page, request }) => {
  const made = await wizard(request);
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto(made.link);
  await page.getByLabel('Your name').fill('Sam');
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByLabel('Your email').fill('sam@example.com');
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(pageTitle(page, 'Check your answers')).toBeVisible();
  const buttons = page.locator('.review .review-item button');
  expect(await buttons.count()).toBeGreaterThan(3);
  for (const box of await buttons.evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON() as { width: number; height: number }))) {
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(box.width).toBeGreaterThanOrEqual(44);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expectNoAxeViolations(page);
});

test('T-INF-001: an information text shows an earlier answer as text, and the closing Page says the words of the designer', async ({ page, request }) => {
  const made = await declarationForm(request);
  await page.goto(made.link);
  const hostile = '<img src=x onerror="window.__pwned=1">';
  await page.getByLabel('Your name').fill(hostile);
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(pageTitle(page, 'Please read')).toBeVisible();
  await expect(page.locator('.info-text')).toHaveText(`Hello ${hostile}, please read this.`);
  await expect(page.locator('.info-text img')).toHaveCount(0);
  expect(await page.evaluate(() => (window as unknown as { __pwned?: number }).__pwned)).toBeUndefined();
  await expectNoAxeViolations(page);

  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByLabel('I agree').check();
  await page.getByLabel('Full name').fill('Sam Lee');
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(pageTitle(page, 'Check your answers')).toBeVisible();
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByRole('heading', { name: 'Thank you' })).toBeVisible();
  await expect(page.getByText('We will call you on Monday.')).toBeVisible();
  await expect(page.getByText('Your answer was sent.')).toHaveCount(0);
  await expectNoAxeViolations(page);
  const stored = await answersOf(request, made.id);
  expect(stored[0]?.values).toEqual({ your_name: hostile, i_agree: 'true', full_name: 'Sam Lee' });
});

test('T-INF-001: a form without closing words says "Your answer was sent."', async ({ page, request }) => {
  const made = await longPage(request);
  await page.goto(made.link);
  await page.getByLabel('Your name').fill('Sam');
  await page.getByLabel('Your email').fill('sam@example.com');
  await page.getByRole('radio', { name: 'Soup', exact: true }).check();
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByRole('heading', { name: 'Thank you' })).toBeVisible();
  await expect(page.getByText('Your answer was sent.')).toBeVisible();
});
