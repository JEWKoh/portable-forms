import { expect, type Page } from '@playwright/test';
import { addQuestion, createForm, downloaded, publish, rowLabels, settled, unique } from './support';

// Journeys that run in both modes. The server tests and the device tests call the same steps.

/** J-14: changes are kept as entries with words, and a publish is named with its version. */
export async function historyWords(page: Page): Promise<void> {
  await createForm(page, unique('Lunch order'));
  await addQuestion(page, 'Short text', 'Your name');
  await settled(page);
  await publish(page);
  await addQuestion(page, 'Email', 'Your email');
  await settled(page);

  await page.getByRole('link', { name: 'History' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'History' })).toBeVisible();
  await expect(page.getByText('All published versions and the last 50 other entries are kept.')).toBeVisible();
  const entries = page.locator('ol.history > li');
  // Newest first: the edit after the publish, the publish, the edit before it, and the creation last.
  await expect(entries.nth(0)).toContainText('1 question added');
  await expect(entries.nth(1)).toContainText('Published version 1');
  await expect(entries.nth(1).locator('.badge')).toHaveText('Version 1');
  await expect(entries.nth(2)).toContainText('1 question added');
  await expect(entries.last()).toContainText('Form created');
}

/** J-15: an earlier state is shown read only, compared with the form as it is, and restored after a confirmation. */
export async function restoreOlder(page: Page): Promise<void> {
  await createForm(page, unique('Event feedback'));
  await addQuestion(page, 'Short text', 'Your name');
  const link = await publish(page);
  await addQuestion(page, 'Email', 'Your email');
  await settled(page);

  await page.getByRole('link', { name: 'History' }).click();
  await page
    .locator('ol.history > li', { hasText: 'Published version 1' })
    .getByRole('link', { name: /^Open the state of/ })
    .click();
  await expect(page.getByRole('heading', { level: 1, name: 'An earlier state' })).toBeVisible();
  await expect(page.getByText('This is a preview. Nothing is sent.')).toBeVisible();
  await expect(page.getByLabel('Your name')).toBeVisible();
  await expect(page.getByLabel('Your email')).toHaveCount(0);

  await page.getByRole('button', { name: 'Compare with the current form' }).click();
  const compare = page.getByRole('region', { name: 'Differences' });
  await expect(compare.getByRole('heading', { name: 'Added' })).toBeVisible();
  await expect(compare).toContainText('Your email');

  // Cancel changes nothing, Restore asks first.
  await page.getByRole('button', { name: 'Restore', exact: true }).click();
  const confirm = page.getByRole('group', { name: 'Please confirm' });
  await expect(confirm).toContainText('This replaces the draft, including its closing date and response limit. Published versions and responses stay. You can go back from the history.');
  await confirm.getByRole('button', { name: 'Cancel' }).click();
  await expect(confirm).toHaveCount(0);
  await page.getByRole('button', { name: 'Restore', exact: true }).click();
  await page.getByRole('button', { name: 'Restore this state' }).click();
  await expect(page.getByText('Restored. The draft now has this state.')).toBeVisible();

  await page.getByRole('link', { name: 'Open the form' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Edit form' })).toBeVisible();
  await expect(rowLabels(page)).toHaveText(['Your name']);
  await expect(page.getByRole('button', { name: 'Publish changes' })).toBeEnabled();

  // The published version did not change: the link still shows what it showed.
  await page.goto(link);
  await expect(page.getByLabel('Your name')).toBeVisible();
  await expect(page.getByLabel('Your email')).toHaveCount(0);
}

/** J-13: save a form as a file, open the file, see the preview, accept, and get the same form. The second file is the same text. */
export async function exportThenOpen(page: Page): Promise<void> {
  const title = unique('Lunch order');
  await createForm(page, title);
  await addQuestion(page, 'Short text', 'Your name', { required: true });
  await addQuestion(page, 'Single choice', 'Choose your lunch', { options: ['Soup', 'Salad'] });
  await settled(page);

  const first = await downloaded(page, () => page.getByRole('button', { name: 'Save as file' }).click());
  expect(first.name).toMatch(/^[A-Za-z0-9_-]+\.json$/);
  const doc = JSON.parse(first.bytes.toString('utf8')) as Record<string, unknown>;
  expect(doc['title']).toBe(title);
  // What belongs to the server or to the store is not in the file.
  for (const key of ['id', 'revision', 'status', 'publishedVersion', 'frozenNames', 'createdAt', 'updatedAt']) expect(doc).not.toHaveProperty(key);

  await page.goto('/#/');
  await page.getByRole('link', { name: 'Open file' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Open a file' })).toBeVisible();
  await page.getByLabel('Choose a file').setInputFiles({ name: first.name, mimeType: 'application/json', buffer: first.bytes });
  await expect(page.getByText('This is a preview. Nothing is stored yet.')).toBeVisible();
  await expect(page.getByLabel('Your name')).toBeVisible();
  await page.getByRole('button', { name: 'Use this form' }).click();

  await expect(page.getByRole('heading', { level: 1, name: 'Edit form' })).toBeVisible();
  await expect(page.getByLabel('Form title')).toHaveValue(title);
  await expect(rowLabels(page)).toHaveText(['Your name', 'Choose your lunch']);
  await settled(page);
  const second = await downloaded(page, () => page.getByRole('button', { name: 'Save as file' }).click());
  expect(second.bytes.toString('utf8')).toBe(first.bytes.toString('utf8'));

  await page.getByRole('link', { name: 'History' }).click();
  await expect(page.locator('ol.history > li').first()).toContainText('Opened from a file');
}

/** J-17: a limit of 1 takes one answer and then says the form is full. A deleted answer frees the place. */
export async function limitOfOne(page: Page): Promise<void> {
  await createForm(page, unique('Event feedback'));
  await addQuestion(page, 'Short text', 'Your name', { required: true });
  const editor = page.url();
  const link = await publish(page);

  await page.getByRole('button', { name: 'Closing and limit' }).click();
  await expect(page.getByText('Response limit: Not set')).toBeVisible();
  await page.getByLabel('Largest number of responses').fill('1');
  await settled(page);
  await expect(page.getByText('Response limit: 1')).toBeVisible();

  await page.goto(link);
  await page.getByLabel('Your name').fill('First respondent');
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByRole('heading', { name: 'Thank you' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: 'This form has all the answers it takes.' })).toBeVisible();
  // The number of answers is never shown to a respondent.
  await expect(page.getByText('1 response')).toHaveCount(0);

  await page.goto(editor);
  await page.getByRole('link', { name: 'Responses' }).click();
  await page.getByRole('button', { name: /^Delete the response/ }).click();
  await page.getByRole('button', { name: 'Yes, delete the response' }).click();
  await expect(page.getByText('No responses yet.')).toBeVisible();
  await page.goto(link);
  await expect(page.getByLabel('Your name')).toBeVisible();
}
