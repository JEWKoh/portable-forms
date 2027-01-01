import { expect, test, type Page } from '@playwright/test';
import { DEVICE_URL } from '../urls';
import { addQuestion, backToList, createForm, downloaded, expectNoAxeViolations, kindButton, openLimits, openQuestion, publish, settled, showOnlyWhen, unique } from './support';

/** Walks every screen and every state of Part 1 and asks axe about each one. */
async function walk(page: Page): Promise<void> {
  // Many axe runs in one walk need more than the 30 seconds of an ordinary test.
  test.setTimeout(120_000);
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
  await kindButton(page, 'Single choice').click();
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
  await page.getByRole('link', { name: 'Responses' }).click();
  await expect(page.locator('ol.answers > li')).toHaveCount(1);
  await expectNoAxeViolations(page);
  await page.getByRole('button', { name: /^Delete the response/ }).click();
  await expect(page.getByRole('group', { name: 'Please confirm' })).toBeVisible();
  await expectNoAxeViolations(page);

  // Closed form, unknown form, unknown page.
  await page.goto(editor);
  await page.getByRole('button', { name: 'Close form' }).click();
  await expect(page.getByText('This form takes no more responses.')).toBeVisible();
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

/** Walks the screens and states that Part 2 adds and asks axe about each one. */
async function walkPart2(page: Page): Promise<void> {
  // About 25 axe runs in one walk need more than the 30 seconds of an ordinary test.
  test.setTimeout(120_000);
  const title = unique('Event feedback');
  await createForm(page, title);
  await addQuestion(page, 'Short text', 'Your name');
  await addQuestion(page, 'Email', 'Your email');
  await addQuestion(page, 'Multiple choice', 'Toppings', { options: ['Cheese', 'Ham'] });
  await settled(page);

  // Sections: the title field, and a held question with the places lit.
  await page.getByRole('button', { name: 'Add section' }).click();
  await page.getByLabel('Section title').fill('Extras');
  await expectNoAxeViolations(page);
  await page.getByRole('button', { name: 'Edit section "Extras"' }).click();
  await page.getByRole('button', { name: 'Move "Your name" to another place', exact: true }).click();
  await expect(page.locator('button.place-button').first()).toBeVisible();
  await expectNoAxeViolations(page);
  await page.getByRole('button', { name: 'Place here: "Your name", position 1 of Extras' }).click();
  await expect(page.getByRole('button', { name: 'Undo the move' })).toBeVisible();
  await expectNoAxeViolations(page);
  await page.getByRole('button', { name: 'Edit section "Extras"' }).click();
  await expectNoAxeViolations(page);
  await page.getByRole('button', { name: 'Delete section and its questions' }).click();
  await expect(page.getByRole('group', { name: 'Please confirm' })).toBeVisible();
  await expectNoAxeViolations(page);
  await page.getByRole('button', { name: 'Cancel' }).click();
  await page.getByRole('button', { name: 'Edit section "Extras"' }).click();

  // The change type dialog and the limits on choices.
  await openQuestion(page, 'Your email');
  await page.locator('#change-type').click();
  await expect(page.getByRole('dialog', { name: 'Change type' })).toBeVisible();
  await expectNoAxeViolations(page);
  await page.getByRole('dialog', { name: 'Change type' }).getByRole('button', { name: 'Cancel' }).click();
  await backToList(page);
  await openQuestion(page, 'Toppings');
  await openLimits(page);
  await expect(page.getByRole('group', { name: 'Number of choices' })).toBeVisible();
  await page.getByLabel('Most choices').fill('1');
  await expectNoAxeViolations(page);
  await backToList(page);

  // The closing date and the limit, with a date that has passed.
  await page.getByRole('button', { name: 'Closing and limit' }).click();
  await expect(page.getByRole('region', { name: 'Closing and limit' })).toBeVisible();
  await expectNoAxeViolations(page);
  await page.getByLabel('Closing date and time').fill('2020-01-01T12:00');
  await page.getByLabel('Largest number of responses').fill('5');
  await expect(page.getByText('This date has passed, so the form takes no more responses.')).toBeVisible();
  await expectNoAxeViolations(page);
  await page.getByRole('button', { name: 'Closing and limit' }).click();

  // The preview.
  await page.getByRole('button', { name: 'Preview' }).click();
  await expect(page.getByRole('region', { name: 'Preview' })).toBeVisible();
  await expectNoAxeViolations(page);
  await page.getByRole('button', { name: 'Back to editing' }).click();

  // A file of this form, saved now and opened below.
  await settled(page);
  const file = await downloaded(page, () => page.getByRole('button', { name: 'Save as file' }).click());

  // Published: the link and the code.
  const editor = page.url();
  const link = await publish(page);
  await expect(page.locator('section.share svg.qr')).toBeVisible();
  await expectNoAxeViolations(page);

  // History: the list, an entry, the differences and the confirmation.
  await page.getByRole('link', { name: 'History' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'History' })).toBeVisible();
  await expectNoAxeViolations(page);
  await page.locator('ol.history > li').first().getByRole('link', { name: /^Open the state of/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'An earlier state' })).toBeVisible();
  await expectNoAxeViolations(page);
  await page.getByRole('button', { name: 'Compare with the current form' }).click();
  await expect(page.getByRole('region', { name: 'Differences' })).toBeVisible();
  await expectNoAxeViolations(page);
  await page.getByRole('button', { name: 'Restore', exact: true }).click();
  await expect(page.getByRole('group', { name: 'Please confirm' })).toBeVisible();
  await expectNoAxeViolations(page);
  await page.getByRole('button', { name: 'Restore this state' }).click();
  await expect(page.getByText('Restored. The draft now has this state.')).toBeVisible();
  await expectNoAxeViolations(page);

  // Opening a file: the choice, a wrong file, the preview.
  await page.goto('/#/');
  await expectNoAxeViolations(page);
  await page.getByRole('link', { name: 'Open file' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Open a file' })).toBeVisible();
  await expectNoAxeViolations(page);
  const chooser = page.getByLabel('Choose a file');
  await chooser.setInputFiles({ name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('this is not json') });
  await expect(page.getByRole('alert')).toContainText('This file cannot be used. Nothing was stored.');
  await expectNoAxeViolations(page);
  await chooser.setInputFiles({ name: file.name, mimeType: 'application/json', buffer: file.bytes });
  await expect(page.getByText('This is a preview. Nothing is stored yet.')).toBeVisible();
  await expectNoAxeViolations(page);

  // The forms list with a copy, the answers with Export CSV, and the closed pages.
  await page.goto('/#/');
  await page.getByRole('button', { name: `Copy "${title}"`, exact: true }).click();
  await expect(page.getByLabel('Form title')).toHaveValue(`Copy of ${title}`);
  await expectNoAxeViolations(page);
  await page.goto(editor);
  await page.getByRole('link', { name: 'Responses' }).click();
  await expect(page.getByRole('button', { name: 'Export CSV' })).toBeVisible();
  await expectNoAxeViolations(page);

  await page.goto(link);
  await expect(page.getByRole('heading', { level: 1, name: 'This form closed on 1 January 2020.' })).toBeVisible();
  await expectNoAxeViolations(page);
  await page.goto(editor);
  await page.getByRole('button', { name: 'Closing and limit' }).click();
  await page.getByRole('button', { name: 'Clear the closing date' }).click();
  await page.getByLabel('Largest number of responses').fill('1');
  await settled(page);
  await page.goto(link);
  await expect(page.getByLabel('Your name')).toBeVisible();
  await expectNoAxeViolations(page);
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByRole('heading', { name: 'Thank you' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: 'This form has all the answers it takes.' })).toBeVisible();
  await expectNoAxeViolations(page);
}

test('T-A11Y-002: the screens and states of Part 2 have no axe violation in server mode', async ({ page }) => {
  await walkPart2(page);
});

test.describe('device mode of Part 2', () => {
  test.use({ baseURL: DEVICE_URL });

  test('T-A11Y-002: the screens and states of Part 2 have no axe violation in device mode', async ({ page }) => {
    await walkPart2(page);
  });
});
