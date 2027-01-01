import { expect, test, type Page } from '@playwright/test';
import { DEVICE_URL } from '../urls';
import { addQuestion, backToList, createForm, expectNoAxeViolations, openQuestion, publish, showOnlyWhen, unique } from './support';

/** Walks every screen and every state of Part 1 and asks axe about each one. */
async function walk(page: Page): Promise<void> {
  // Forms list, and the create form with its mistake.
  await page.goto('/#/');
  await expect(page.getByRole('heading', { level: 1, name: 'Your forms' })).toBeVisible();
  await expectNoAxeViolations(page);
  await page.getByRole('button', { name: 'New form' }).click();
  await page.getByRole('button', { name: 'Create form' }).click();
  await expect(page.getByText('Give the form a title.')).toBeVisible();
  await expectNoAxeViolations(page);
  // Cancel closes the create panel, so createForm finds the New form button again.
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByRole('button', { name: 'New form' })).toBeVisible();

  // Editor: empty, kinds open, a choice question with options, a condition.
  await createForm(page, unique('Event feedback'));
  await expectNoAxeViolations(page);
  await page.getByRole('button', { name: 'Add question' }).click();
  await expect(page.getByRole('group', { name: 'Kinds of question' })).toBeVisible();
  await expectNoAxeViolations(page);
  await page.getByRole('button', { name: 'Choose one', exact: true }).click();
  await page.getByLabel('Question', { exact: true }).fill('Did you enjoy it?');
  await page.getByLabel('Answer is required').check();
  await page.getByLabel('Option 1', { exact: true }).fill('Yes');
  await page.getByLabel('Option 2', { exact: true }).fill('No');
  await expectNoAxeViolations(page);
  await backToList(page);
  await addQuestion(page, 'Message box', 'What went wrong?');
  await showOnlyWhen(page, 'What went wrong?', 'Did you enjoy it?', 'is one of', ['No']);
  await openQuestion(page, 'What went wrong?');
  await expect(page.getByRole('group', { name: 'When to show' })).toBeVisible();
  await expectNoAxeViolations(page);
  await backToList(page);

  // Problems after the earlier question is deleted.
  await openQuestion(page, 'Did you enjoy it?');
  await page.getByRole('button', { name: 'Delete question' }).click();
  await expect(page.getByRole('region', { name: 'Problems to fix' })).toBeVisible();
  await expectNoAxeViolations(page);
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Problems to fix' })).toHaveCount(0);

  // Delete confirmation of the form.
  await page.getByRole('button', { name: 'Delete form' }).click();
  await expect(page.getByRole('group', { name: 'Please confirm' })).toBeVisible();
  await expectNoAxeViolations(page);
  await page.getByRole('button', { name: 'Cancel' }).click();

  // Published, and the fill page: plain, with mistakes, with the thank-you.
  const editor = page.url();
  const link = await publish(page);
  await expectNoAxeViolations(page);
  await page.goto(link);
  await expect(page.getByRole('button', { name: 'Send' })).toBeVisible();
  await expectNoAxeViolations(page);
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.locator('[data-question] .error')).toHaveCount(1);
  await expectNoAxeViolations(page);
  await page.getByRole('radio', { name: 'Yes', exact: true }).check();
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByRole('heading', { name: 'Thank you' })).toBeVisible();
  await expectNoAxeViolations(page);

  // Answers: with one answer, with the confirmation open.
  await page.goto(editor);
  await page.getByRole('link', { name: 'Answers' }).click();
  await expect(page.locator('ol.answers > li')).toHaveCount(1);
  await expectNoAxeViolations(page);
  await page.getByRole('button', { name: /^Delete the answer/ }).click();
  await expect(page.getByRole('group', { name: 'Please confirm' })).toBeVisible();
  await expectNoAxeViolations(page);

  // Closed form, unknown form, unknown page.
  await page.goto(editor);
  await page.getByRole('button', { name: 'Close form' }).click();
  await expect(page.getByText('This form takes no more answers.')).toBeVisible();
  await page.goto(link);
  await expect(page.getByRole('heading', { name: 'This form takes no more answers.' })).toBeVisible();
  await expectNoAxeViolations(page);
  await page.goto('/#/f/unknown-form-0001');
  await expect(page.getByRole('heading', { name: 'This form is not available.' })).toBeVisible();
  await expectNoAxeViolations(page);
  await page.goto('/#/nothing/here');
  await expect(page.getByRole('heading', { name: 'This page does not exist.' })).toBeVisible();
  await expectNoAxeViolations(page);
}

test('T-A11Y-001: every screen and state has no axe violation in server mode', async ({ page }) => {
  await walk(page);
});

test.describe('device mode', () => {
  test.use({ baseURL: DEVICE_URL });

  test('T-A11Y-001: every screen and state has no axe violation in device mode', async ({ page }) => {
    await walk(page);
  });
});
