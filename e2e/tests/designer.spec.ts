import { randomUUID } from 'node:crypto';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { addQuestion, backToList, createForm, expectNoAxeViolations, kindButton, type Kind, openLimits, openQuestion, publish, rowLabels, settled, showOnlyWhen, unique } from './support';

test('T-E2E-01: create a form, add three questions, publish and get the share link', async ({ page }) => {
  await page.goto('/#/');
  await expect(page.getByRole('heading', { level: 1, name: 'Your forms' })).toBeVisible();
  await page.getByRole('button', { name: 'New form' }).click();
  await page.getByRole('button', { name: 'Create form' }).click();
  await expect(page.getByText('Give the form a title.')).toBeVisible();
  await expectNoAxeViolations(page);

  const title = unique('Lunch order');
  await page.getByLabel('Title of the new form').fill(title);
  await page.getByRole('button', { name: 'Create form' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Edit form' })).toBeVisible();
  await expect(page.getByText('This form has no questions. Add the first one.')).toBeVisible();
  await expectNoAxeViolations(page);

  await addQuestion(page, 'Short text', 'Your name', { required: true });
  await addQuestion(page, 'Single choice', 'Choose your lunch', { options: ['Soup', 'Salad'] });
  await addQuestion(page, 'Email', 'Email');
  await expect(page.locator('ol.questions > li')).toHaveCount(3);
  await expectNoAxeViolations(page);

  await openQuestion(page, 'Choose your lunch');
  await expectNoAxeViolations(page);
  await backToList(page);

  const link = await publish(page);
  expect(link).toContain('#/f/');
  await expect(page.getByRole('button', { name: 'Copy link' })).toBeVisible();
  await expectNoAxeViolations(page);

  await page.goto('/#/');
  await expect(page.locator('ul.forms li', { hasText: title })).toContainText('Published');
});

test('T-E2E-02: a condition shows and hides a question, and the typed text comes back', async ({ page }) => {
  await createForm(page, unique('Event feedback'));
  await addQuestion(page, 'Single choice', 'Did you enjoy it?', { options: ['Yes', 'No'] });
  await addQuestion(page, 'Short text', 'What went wrong?');
  await showOnlyWhen(page, 'What went wrong?', 'Did you enjoy it?', 'is one of', ['No']);
  await expect(page.locator('.tie', { hasText: 'If "Did you enjoy it?" is No' })).toBeVisible();
  await expect(page.locator('li[data-row][data-level="1"]')).toHaveCount(1);
  await expectNoAxeViolations(page);

  const link = await publish(page);
  await page.goto(link);
  const wrong = page.getByLabel('What went wrong?');
  await expect(wrong).toHaveCount(0);
  await page.getByRole('radio', { name: 'No', exact: true }).check();
  await wrong.fill('The room was too loud');
  await page.getByRole('radio', { name: 'Yes', exact: true }).check();
  await expect(wrong).toHaveCount(0);
  await page.getByRole('radio', { name: 'No', exact: true }).check();
  await expect(wrong).toHaveValue('The room was too loud');
});

test('T-CND-008: a deleted earlier question blocks publishing until the condition is fixed', async ({ page }) => {
  await createForm(page, unique('Event feedback'));
  await addQuestion(page, 'Single choice', 'Did you enjoy it?', { options: ['Yes', 'No'] });
  await addQuestion(page, 'Short text', 'What went wrong?');
  await showOnlyWhen(page, 'What went wrong?', 'Did you enjoy it?', 'is one of', ['No']);
  await expect(page.getByRole('button', { name: 'Publish', exact: true })).toBeEnabled();

  await openQuestion(page, 'Did you enjoy it?');
  await page.getByRole('button', { name: 'Delete question' }).click();
  await expect(page.getByText('1 question depends on "Did you enjoy it?".')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Publish', exact: true })).toBeDisabled();
  const problems = page.getByRole('region', { name: 'Problems to fix' });
  await expect(problems).toContainText('What went wrong?');
  await expectNoAxeViolations(page);

  await openQuestion(page, 'What went wrong?');
  await page.getByLabel('Show this question').selectOption('always');
  await backToList(page);
  await expect(problems).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Publish', exact: true })).toBeEnabled();
});

test('T-E2E-06: a form with 99 questions takes one more and then stops at 100', async ({ page, request }) => {
  const root = randomUUID();
  const items: Record<string, unknown> = {};
  const children: string[] = [];
  for (let n = 1; n <= 99; n++) {
    const id = randomUUID();
    children.push(id);
    items[id] = { id, kind: 'question', type: 'shortText', label: `Question number ${n}`, required: false, dataName: `question_${n}` };
  }
  items[root] = { id: root, kind: 'container', children };
  const id = randomUUID();
  const created = await request.post('/api/forms', { data: { formatVersion: 1, id, revision: 0, title: unique('Long form'), status: 'draft', root, items } });
  expect(created.status()).toBe(201);

  await page.goto(`/#/forms/${id}`);
  await expect(page.getByText('99 of 100 questions')).toBeVisible();
  await addQuestion(page, 'Short text', 'The hundredth question');
  await expect(page.getByText('100 of 100 questions')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Add question' })).toBeDisabled();
  await expect(page.getByText('A form has at most 100 questions.')).toBeVisible();
  await expectNoAxeViolations(page);
});

test('T-E2E-07: undo takes a question back step by step and redo puts it on again', async ({ page }) => {
  await createForm(page, unique('Lunch order'));
  const undo = page.getByRole('button', { name: 'Undo', exact: true });
  const redo = page.getByRole('button', { name: 'Redo', exact: true });
  await expect(undo).toBeDisabled();
  // Adding a question and typing its label are two steps.
  await addQuestion(page, 'Short text', 'Your name');
  await expect(page.locator('ol.questions > li')).toHaveCount(1);
  await undo.click();
  await undo.click();
  await expect(page.locator('ol.questions > li')).toHaveCount(0);
  await expect(page.getByText('This form has no questions. Add the first one.')).toBeVisible();
  await redo.click();
  await redo.click();
  await expect(page.locator('.row-label', { hasText: 'Your name' })).toBeVisible();
});

test('T-E2E-08: the save state shows unsaved, saved, and not saved with a retry', async ({ page }) => {
  await createForm(page, unique('Lunch order'));
  const state = page.locator('p.save-state');
  await expect(state).toHaveText('All changes saved');

  await page.getByLabel('Form title').fill(unique('Lunch order'));
  await expect(state).toHaveText('Unsaved changes');
  await expect(state).toHaveText('All changes saved');

  await page.route('**/api/forms/*', async (route) => {
    if (route.request().method() === 'PUT') await route.abort();
    else await route.fallback();
  });
  await page.getByLabel('Form title').fill(unique('Lunch order'));
  await expect(state).toHaveText('Not saved. Trying again.', { timeout: 15_000 });
  await expectNoAxeViolations(page);

  await page.unroute('**/api/forms/*');
  await expect(state).toHaveText('All changes saved', { timeout: 20_000 });
});

test('T-SCT-005: a section is made, filled, closed, renamed and shown on the fill page with its title', async ({ page }) => {
  await createForm(page, unique('Lunch order'));
  for (const label of ['A', 'B', 'C']) await addQuestion(page, 'Short text', label);
  await page.getByRole('button', { name: 'Add section' }).click();
  await page.getByLabel('Section title').fill('Extras');
  await page.getByRole('button', { name: 'Edit section "Extras"' }).click();
  const toggle = page.getByRole('button', { name: /^Extras/ }).first();
  await expect(toggle).toContainText('0 questions');

  await page.getByRole('button', { name: 'Move "B" to another place', exact: true }).click();
  await page.getByRole('button', { name: 'Place here: "B", position 1 of Extras' }).click();
  await expect(toggle).toContainText('1 question');
  await expect(rowLabels(page)).toHaveText(['A', 'C', 'B']);

  // Closing a section only hides its rows. The form is not changed, so there is nothing new to save.
  await settled(page);
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await expect(rowLabels(page)).toHaveText(['A', 'C']);
  await expect(page.locator('p.save-state')).toHaveText('All changes saved');
  await toggle.click();
  await expect(rowLabels(page)).toHaveText(['A', 'C', 'B']);

  await page.getByRole('button', { name: 'Edit section "Extras"' }).click();
  await page.getByLabel('Section title').fill('Side dishes');
  await settled(page);
  const link = await publish(page);
  await page.goto(link);
  const section = page.locator('section.fill-section[aria-label="Side dishes"]');
  await expect(section.getByRole('heading', { level: 2, name: 'Side dishes' })).toBeVisible();
  await expect(section.getByLabel('B', { exact: true })).toBeVisible();
  await expect(page.getByLabel('A', { exact: true })).toBeVisible();
  await expectNoAxeViolations(page);
});

test('T-SCT-006: deleting a section keeps its questions in the form, and the other choice removes them with a count asked first', async ({ page }) => {
  await createForm(page, unique('Lunch order'));
  for (const label of ['A', 'B']) await addQuestion(page, 'Short text', label);
  for (const name of ['First', 'Second']) {
    await page.getByRole('button', { name: 'Add section' }).click();
    await page.getByLabel('Section title').fill(name);
    await page.getByRole('button', { name: `Edit section "${name}"` }).click();
  }
  await page.getByRole('button', { name: 'Move "A" to another place', exact: true }).click();
  await page.getByRole('button', { name: 'Place here: "A", position 1 of First' }).click();
  await page.getByRole('button', { name: 'Move "B" to another place', exact: true }).click();
  await page.getByRole('button', { name: 'Place here: "B", position 1 of Second' }).click();

  await page.getByRole('button', { name: 'Edit section "First"' }).click();
  await page.getByRole('button', { name: 'Delete section', exact: true }).click();
  await expect(page.locator('li[data-section]')).toHaveCount(1);
  await expect(rowLabels(page)).toHaveText(['A', 'B']);

  await page.getByRole('button', { name: 'Edit section "Second"' }).click();
  await page.getByRole('button', { name: 'Delete section and its questions' }).click();
  await expect(page.getByText('This deletes the section and its 1 question.')).toBeVisible();
  await expectNoAxeViolations(page);
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(rowLabels(page)).toHaveText(['A', 'B']);
  await page.getByRole('button', { name: 'Delete section and its questions' }).click();
  await page.getByRole('button', { name: 'Yes, delete them' }).click();
  await expect(rowLabels(page)).toHaveText(['A']);
});

test('T-CPY-002: a copy from the list opens as a new draft with the same questions and says where it came from', async ({ page }) => {
  const title = unique('Lunch order');
  await createForm(page, title);
  await addQuestion(page, 'Short text', 'Your name');
  await addQuestion(page, 'Single choice', 'Choose your lunch', { options: ['Soup', 'Salad'] });
  await settled(page);
  const original = page.url();

  await page.goto('/#/');
  await page.getByRole('button', { name: `Copy "${title}"`, exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Edit form' })).toBeVisible();
  expect(page.url()).not.toBe(original);
  await expect(page.getByLabel('Form title')).toHaveValue(`Copy of ${title}`);
  await expect(rowLabels(page)).toHaveText(['Your name', 'Choose your lunch']);
  await page.getByRole('link', { name: 'History' }).click();
  await expect(page.locator('ol.history > li').first()).toContainText(`Copied from ${title}`);

  await page.goto('/#/');
  await expect(page.locator('ul.forms li', { hasText: title })).toHaveCount(2);
});

test('T-TYP-005: a change of type says what it loses first, Cancel changes nothing, and the change keeps the question', async ({ page }) => {
  await createForm(page, unique('Lunch order'));
  await addQuestion(page, 'Email', 'Your email');
  await openQuestion(page, 'Your email');
  await page.locator('#change-type').click();
  const dialog = page.getByRole('dialog', { name: 'Change type' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByLabel('New type')).toBeFocused();
  await expect(dialog).toContainText('Going from "Email" to "Short text" stops checking that the answer looks like an email address.');
  await expectNoAxeViolations(page);

  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.locator('section.panel .tag')).toHaveText('Email');
  await expect(page.locator('#change-type')).toBeFocused();

  await page.locator('#change-type').click();
  await page.getByRole('dialog', { name: 'Change type' }).getByRole('button', { name: 'Change type' }).click();
  await expect(page.locator('section.panel .tag')).toHaveText('Short text');
  await expect(page.getByLabel('Question', { exact: true })).toHaveValue('Your email');
  await backToList(page);
  await expect(page.locator('li[data-row] .row-tag')).toHaveText('Short text');
  await settled(page);
});

test('T-TYP-006: limits on the number of choices are set in the editor and held on the fill page', async ({ page }) => {
  await createForm(page, unique('Lunch order'));
  await addQuestion(page, 'Multiple choice', 'Toppings', { options: ['Cheese', 'Ham'] });
  await openQuestion(page, 'Toppings');
  await page.getByRole('button', { name: 'Add option' }).click();
  await page.getByLabel('Option 3', { exact: true }).fill('Olives');
  await openLimits(page);
  await page.getByLabel('Fewest choices').fill('2');
  await page.getByLabel('Most choices').fill('2');
  await expectNoAxeViolations(page);
  await backToList(page);
  const link = await publish(page);

  await page.goto(link);
  // The question is optional, so the fewest counts only when something was ticked.
  await page.getByRole('checkbox', { name: 'Cheese', exact: true }).check();
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByText('Choose at least 2.')).toBeVisible();
  for (const name of ['Cheese', 'Ham', 'Olives']) await page.getByRole('checkbox', { name, exact: true }).check();
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByText('Choose at most 2.')).toBeVisible();
  await page.getByRole('checkbox', { name: 'Olives', exact: true }).uncheck();
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByRole('heading', { name: 'Thank you' })).toBeVisible();
});

test('T-QST-013: a new question and its options show placeholders, and Publish names a question without a text', async ({ page }) => {
  await createForm(page, unique('Placeholders'));
  await expect(page.getByRole('link', { name: 'Responses' })).toHaveCount(0);
  await addQuestion(page, 'Short text', 'Your name');
  await page.getByRole('button', { name: 'Add question' }).click();
  await kindButton(page, 'Single choice').click();
  const label = page.getByLabel('Question', { exact: true });
  const option = page.getByLabel('Option 1', { exact: true });
  await expect(label).toHaveValue('');
  await expect(label).toHaveAttribute('placeholder', 'Untitled question');
  await expect(option).toHaveValue('');
  await expect(option).toHaveAttribute('placeholder', 'Option 1');
  await option.fill('Yes');
  // Back does not leave an unfinished question (F-QST-09). The draft is saved, so a reload reaches the list.
  await settled(page);
  await page.reload();
  await page.getByRole('button', { name: 'Publish', exact: true }).click();
  // The question opens, with the message under its field and the focus in it.
  await expect(page.getByText('Give this question a text before you publish.')).toBeVisible();
  await expect(label).toBeFocused();
  await expectNoAxeViolations(page);
  // The list repeats the refusal under the row. On a phone the open question covers it, but the row is there.
  await expect(page.locator('li[data-row]').nth(1).locator('.missing')).toHaveText('Question 2 has no text yet.');
  await expect(page.locator('li[data-row]').first().locator('.missing')).toHaveCount(0);
  await settled(page);
  await page.reload();

  // Typed, cleared and typed again: the placeholder comes back, and nothing has to be deleted.
  await openUnnamed(page);
  await label.fill('Will you come?');
  await expect(page.getByText('Give this question a text before you publish.')).toHaveCount(0);
  await label.fill('');
  await expect(label).toHaveAttribute('placeholder', 'Untitled question');
  await label.fill('Will you come?');

  // A choice needs two options with a text. The message stands under the empty one, and the focus goes there.
  await settled(page);
  await page.reload();
  await page.getByRole('button', { name: 'Publish', exact: true }).click();
  const second = page.getByLabel('Option 2', { exact: true });
  await expect(page.getByText('Fill in this option. At least 2 are needed.')).toHaveCount(1);
  await expect(second).toBeFocused();
  await second.fill('No');
  await expect(page.getByText('Fill in this option. At least 2 are needed.')).toHaveCount(0);
  await backToList(page);
  await publish(page);
  await expect(page.getByRole('link', { name: 'Responses' })).toBeVisible();
  await expectNoAxeViolations(page);
});

test('T-QST-014: a text that starts like a placeholder keeps every letter while it is typed', async ({ page }) => {
  await createForm(page, unique('Typed letters'));
  await page.getByRole('button', { name: 'Add question' }).click();
  await kindButton(page, 'Single choice').click();
  for (const [name, start, rest] of [
    ['Question', 'Untitled question', ' about food'],
    ['Option 1', 'Option 1', ' with rice'],
    ['Option 2', 'Option 2', '5 plates'],
  ] as const) {
    const field = page.getByLabel(name, { exact: true });
    await field.pressSequentially(start);
    await expect(field).toHaveValue(start);
    await field.pressSequentially(rest);
    await expect(field).toHaveValue(start + rest);
    await field.fill('');
    await expect(field).toHaveValue('');
    await expect(field).toHaveAttribute('placeholder', start);
    await field.pressSequentially(start);
  }
  // Moving on to the next field does not empty the one before it.
  for (const [name, text] of [['Question', 'Untitled question'], ['Option 1', 'Option 1'], ['Option 2', 'Option 2']] as const) {
    await expect(page.getByLabel(name, { exact: true })).toHaveValue(text);
  }
  await page.getByLabel('Question', { exact: true }).press('End');
  await page.getByLabel('Question', { exact: true }).pressSequentially(' about food');
  await page.getByLabel('Option 1', { exact: true }).press('End');
  await page.getByLabel('Option 1', { exact: true }).pressSequentially(' with rice');
  await backToList(page);
  await settled(page);
  await page.reload();
  await page.getByRole('button', { name: /Untitled question about food/ }).first().click();
  await expect(page.getByLabel('Option 1', { exact: true })).toHaveValue('Option 1 with rice');
});

const NO_TEXT = 'Give this question a text before you publish.';
const TWO_NEEDED = 'Fill in this option. At least 2 are needed.';

/** The sentence of a mistake as the panel shows it: an alert under its field. */
const sentence = (page: Page, text: string) => page.getByRole('alert').filter({ hasText: text });
const marked = (page: Page) => page.locator('[aria-invalid="true"]');

/** Adds a question of this kind and leaves it as it starts: no text, and for a choice two empty options. */
async function startQuestion(page: Page, kind: Kind): Promise<void> {
  await page.getByRole('button', { name: 'Add question' }).click();
  await kindButton(page, kind).click();
  await expect(page.getByLabel('Question', { exact: true })).toBeFocused();
}

/** A real mouse press at the middle of a box that was read earlier: down, then up, with no click helper in between. */
async function pressAt(page: Page, box: { x: number; y: number; width: number; height: number }): Promise<void> {
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.up();
}

/** The place of a control on the screen, read after it was scrolled into view. */
async function boxOf(locator: Locator): Promise<{ x: number; y: number; width: number; height: number }> {
  await locator.scrollIntoViewIfNeeded();
  const box = await locator.boundingBox();
  if (!box) throw new Error('The control has no place on the screen.');
  return box;
}

for (const kind of ['Single choice', 'Ranking', 'Dropdown'] as const) {
  test(`T-QST-015: leaving an empty text and an empty option of ${kind} shows the sentence and the red edge at once`, async ({ page }) => {
    await createForm(page, unique('Left fields'));
    await startQuestion(page, kind);
    const label = page.getByLabel('Question', { exact: true });
    const first = page.getByLabel('Option 1', { exact: true });
    const second = page.getByLabel('Option 2', { exact: true });

    await first.focus();
    await expect(sentence(page, NO_TEXT)).toBeVisible();
    await expect(label).toHaveAttribute('aria-invalid', 'true');
    await expect(sentence(page, TWO_NEEDED)).toHaveCount(0);

    await second.focus();
    await expect(sentence(page, TWO_NEEDED)).toHaveCount(1);
    await expect(first).toHaveAttribute('aria-invalid', 'true');
    await expect(second).not.toHaveAttribute('aria-invalid', 'true');

    await page.getByLabel('Help text (optional)').focus();
    await expect(sentence(page, TWO_NEEDED)).toHaveCount(2);
    await expect(second).toHaveAttribute('aria-invalid', 'true');
    await expectNoAxeViolations(page);
  });
}

test('T-QST-015: with more than two options an empty one may be removed, and the sentence says so', async ({ page }) => {
  await createForm(page, unique('Left fields'));
  await startQuestion(page, 'Single choice');
  await page.getByRole('button', { name: 'Add option' }).click();
  await page.getByLabel('Option 3', { exact: true }).focus();
  await page.getByLabel('Help text (optional)').focus();
  await expect(sentence(page, 'Fill in this option or remove it.')).toHaveCount(1);
});

test('T-QST-016: a new question shows no red, only the field that was left is marked, and a reload clears the marks', async ({ page }) => {
  await createForm(page, unique('Left fields'));
  await startQuestion(page, 'Single choice');
  await expect(marked(page)).toHaveCount(0);
  await expect(page.getByRole('alert')).toHaveCount(0);

  await page.getByLabel('Help text (optional)').focus();
  await expect(marked(page)).toHaveCount(1);
  await expect(page.getByLabel('Question', { exact: true })).toHaveAttribute('aria-invalid', 'true');
  await expect(page.getByLabel('Option 1', { exact: true })).not.toHaveAttribute('aria-invalid', 'true');
  await expect(page.getByLabel('Option 2', { exact: true })).not.toHaveAttribute('aria-invalid', 'true');

  await settled(page);
  await page.reload();
  await page.locator('li[data-row] .row-open').first().click();
  await expect(page.getByLabel('Question', { exact: true })).toBeVisible();
  await expect(marked(page)).toHaveCount(0);
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('T-QST-017: typing marks nothing, and a mistake that is shown goes when the field is right', async ({ page }) => {
  await createForm(page, unique('Left fields'));
  await startQuestion(page, 'Single choice');
  const label = page.getByLabel('Question', { exact: true });
  await label.pressSequentially('Will you');
  await expect(marked(page)).toHaveCount(0);
  await label.fill('');
  await expect(marked(page)).toHaveCount(0);
  await expect(sentence(page, NO_TEXT)).toHaveCount(0);

  await page.getByLabel('Option 1', { exact: true }).focus();
  await expect(sentence(page, NO_TEXT)).toBeVisible();
  await label.focus();
  await label.pressSequentially('W');
  await expect(sentence(page, NO_TEXT)).toHaveCount(0);
  await expect(label).not.toHaveAttribute('aria-invalid', 'true');
  // Option 1 was typed into for the first time: nothing turns red while the text grows.
  const option = page.getByLabel('Option 1', { exact: true });
  await option.pressSequentially('Ye');
  await expect(option).not.toHaveAttribute('aria-invalid', 'true');
});

test('T-QST-018: Delete and Undo leave no message, Back stays on an unfinished question and focuses the first mistake', async ({ page }) => {
  await createForm(page, unique('Left fields'));
  await addQuestion(page, 'Short text', 'Your name');
  await startQuestion(page, 'Single choice');
  const label = page.getByLabel('Question', { exact: true });
  const back = page.getByRole('button', { name: 'Back to the list' });

  // Delete question always works, and Undo brings the question back with no message for a field that was not left.
  await page.getByRole('button', { name: 'Delete question' }).click();
  await expect(page.locator('li[data-row]')).toHaveCount(1);
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(page.locator('li[data-row]')).toHaveCount(2);
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(marked(page)).toHaveCount(0);

  if ((page.viewportSize()?.width ?? 0) < 720) {
    // On a phone the open question covers the list, so the way out is Back.
    if (!(await back.isVisible())) await page.locator('li[data-row] .row-open').nth(1).click();
    await back.click();
    await expect(label).toBeVisible();
    await expect(label).toBeFocused();
    await expect(sentence(page, NO_TEXT)).toBeVisible();
    await expect(sentence(page, TWO_NEEDED)).toHaveCount(2);
    await label.fill('Will you come?');
    await back.click();
    await expect(page.getByLabel('Option 1', { exact: true })).toBeFocused();
    await page.getByLabel('Option 1', { exact: true }).fill('Yes');
    await back.click();
    await expect(page.getByLabel('Option 2', { exact: true })).toBeFocused();
    await page.getByLabel('Option 2', { exact: true }).fill('No');
    await back.click();
    await expect(label).toHaveCount(0);
    await expect(rowLabels(page)).toHaveText(['Your name', 'Will you come?']);
  } else {
    // A wide screen: another row can be chosen, and the row of the unfinished question says what is missing.
    // Undo leaves no question open, so the unfinished one is opened first and then left for another row.
    await page.locator('li[data-row] .row-open', { hasText: 'Untitled question' }).click();
    await expect(label).toHaveValue('');
    await expect(page.locator('li[data-row] .missing')).toHaveCount(0);
    await page.locator('li[data-row] .row-open', { hasText: 'Your name' }).click();
    await expect(label).toHaveValue('Your name');
    await expect(page.locator('li[data-row]').nth(1).locator('.missing')).toHaveText('Question 2 has no text yet.');
    await expect(page.locator('li[data-row]').first().locator('.missing')).toHaveCount(0);
  }
});

test('T-QST-019: the draft is saved with mistakes, and Publish opens the question with the focus in the first mistake', async ({ page }) => {
  await createForm(page, unique('Left fields'));
  await startQuestion(page, 'Single choice');
  await page.getByLabel('Option 1', { exact: true }).focus();
  await settled(page);
  await page.reload();
  await expect(page.locator('li[data-row]')).toHaveCount(1);
  await expect(marked(page)).toHaveCount(0);

  await page.getByRole('button', { name: 'Publish', exact: true }).click();
  const label = page.getByLabel('Question', { exact: true });
  await expect(label).toBeFocused();
  await expect(sentence(page, NO_TEXT)).toBeVisible();
  await expect(sentence(page, TWO_NEEDED)).toHaveCount(2);
  await expect(page.getByLabel('Link to fill this form')).toHaveCount(0);
});

test('T-QST-020: a real mouse press right after leaving an empty field hits Add option, Remove, another field and Back', async ({ page }) => {
  await createForm(page, unique('Left fields'));
  await startQuestion(page, 'Single choice');
  const label = page.getByLabel('Question', { exact: true });

  // Add option: the place is read before the field is left. The sentence appears on the press, and the press still hits.
  const add = await boxOf(page.getByRole('button', { name: 'Add option' }));
  await pressAt(page, add);
  await expect(sentence(page, NO_TEXT)).toBeVisible();
  await expect(page.getByLabel('Option 3', { exact: true })).toBeVisible();

  // Remove: the focus is in an empty option, its place is read, and the press removes option 1.
  await page.getByLabel('Option 2', { exact: true }).focus();
  const remove = await boxOf(page.getByRole('button', { name: 'Remove option 1' }));
  await pressAt(page, remove);
  await expect(page.getByLabel('Option 3', { exact: true })).toHaveCount(0);
  await expect(page.getByLabel('Option 2', { exact: true })).toBeVisible();

  // Another field: a press on the field of the first option moves the focus there.
  await label.focus();
  const other = await boxOf(page.getByLabel('Option 1', { exact: true }));
  await pressAt(page, other);
  await expect(page.getByLabel('Option 1', { exact: true })).toBeFocused();

  // Switching to another window is not leaving the field.
  await label.fill('Will you come?');
  await page.getByLabel('Option 1', { exact: true }).fill('Yes');
  await page.getByLabel('Option 2', { exact: true }).focus();
  // A browser sends this to the focused field when the window loses focus.
  await page.evaluate(() => document.activeElement?.dispatchEvent(new FocusEvent('focusout', { bubbles: true })));
  await expect(sentence(page, TWO_NEEDED)).toHaveCount(0);
  await expect(page.getByLabel('Option 2', { exact: true })).not.toHaveAttribute('aria-invalid', 'true');

  // Back to the list, on a phone: option 2 is empty and is left by this press. Back is refused and the focus goes to the field.
  const back = page.getByRole('button', { name: 'Back to the list' });
  if ((page.viewportSize()?.width ?? 0) < 720) {
    const place = await boxOf(back);
    await pressAt(page, place);
    await expect(page.getByLabel('Option 2', { exact: true })).toBeFocused();
    await expect(sentence(page, TWO_NEEDED)).toHaveCount(1);
    await page.getByLabel('Option 2', { exact: true }).fill('No');
    await pressAt(page, await boxOf(back));
    await expect(label).toHaveCount(0);
    await expect(rowLabels(page)).toHaveText(['Will you come?']);
  }
});

/** Opens the question that has no text yet. */
async function openUnnamed(page: Page): Promise<void> {
  await page.locator('li[data-row] .row-open', { hasText: 'Untitled question' }).click();
}

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('T-LAY-001: a tap on a row opens the question over the whole screen and Back returns', async ({ page }) => {
    await createForm(page, unique('Lunch order'));
    await addQuestion(page, 'Short text', 'Your name');
    await page.locator('li[data-row] .row-open', { hasText: 'Your name' }).click();
    const panel = page.getByRole('region', { name: 'Question details' });
    await expect(panel).toBeVisible();
    const box = await panel.boundingBox();
    expect(box).not.toBeNull();
    expect(box?.x).toBe(0);
    expect(box?.y).toBe(0);
    // A scroll bar may take a few pixels of the width.
    expect(box?.width).toBeGreaterThan(370);
    expect(box?.height).toBeGreaterThanOrEqual(800);
    await expectNoAxeViolations(page);
    await page.getByRole('button', { name: 'Back to the list' }).click();
    await expect(panel).toHaveCount(0);
    await expect(page.locator('li[data-row] .row-open', { hasText: 'Your name' })).toBeFocused();
  });
});

test.describe('on a wide screen', () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test('T-LAY-002: a click on a row opens the question beside the list', async ({ page }) => {
    await createForm(page, unique('Lunch order'));
    await addQuestion(page, 'Short text', 'Your name');
    await page.locator('li[data-row] .row-open', { hasText: 'Your name' }).click();
    const panel = page.getByRole('region', { name: 'Question details' });
    const list = page.getByRole('region', { name: 'Questions' });
    await expect(panel).toBeVisible();
    await expect(list).toBeVisible();
    const panelBox = await panel.boundingBox();
    const listBox = await list.boundingBox();
    expect(panelBox).not.toBeNull();
    expect(listBox).not.toBeNull();
    expect((panelBox?.x ?? 0) >= (listBox?.x ?? 0) + (listBox?.width ?? 0) - 1).toBe(true);
    await expect(page.getByRole('button', { name: 'Back to the list' })).toBeHidden();
    await expectNoAxeViolations(page);
  });
});
