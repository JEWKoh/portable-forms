import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { addQuestion, backToList, createForm, expectNoAxeViolations, openQuestion, publish, showOnlyWhen, unique } from './support';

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
  await addQuestion(page, 'Choose one', 'Choose your lunch', { options: ['Soup', 'Salad'] });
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
  await addQuestion(page, 'Choose one', 'Did you enjoy it?', { options: ['Yes', 'No'] });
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
  await addQuestion(page, 'Choose one', 'Did you enjoy it?', { options: ['Yes', 'No'] });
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
