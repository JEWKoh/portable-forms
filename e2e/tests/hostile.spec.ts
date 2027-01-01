import { expect, test, type Page } from '@playwright/test';
import { DEVICE_URL } from '../urls';
import { addQuestion, backToList, createForm, downloaded, kindButton, publish, settled, unique } from './support';

/** Texts that run code, break out of a tag or change a database command when a program treats them as more than text. */
const HOSTILE = [
  '<script>window.__ran=1</script>',
  '<img src=x onerror="window.__ran=1">',
  '"><svg onload=window.__ran=1>',
  "javascript:window.__ran=1//'",
  "Robert'); DROP TABLE pf_answers;--",
  '{"$gt":""} ${7*7} {{7*7}}',
] as const;
const [SCRIPT, IMAGE, SVG, LINK, SQL, OPERATOR] = HOSTILE;
/** An operator and a template within the fixed most of 20 characters of a postal code of another country (D-52). */
const SHORT_OPERATOR = '{"$gt":""} ${7*7}';

/** Nothing ran, and no text became an element. */
async function nothingRan(page: Page, where: string): Promise<void> {
  expect(await page.evaluate(() => (window as unknown as { __ran?: number }).__ran), where).toBeUndefined();
  expect(await page.evaluate(() => document.querySelectorAll('img[src="x"], [onerror], [onload], a[href^="javascript:"], body script').length), where).toBe(0);
}

async function journey(page: Page): Promise<void> {
  const title = `${unique('Hostile')} ${SCRIPT}`;
  const dialogs: string[] = [];
  page.on('dialog', (dialog) => {
    dialogs.push(dialog.message());
    void dialog.dismiss();
  });
  await createForm(page, title);

  // Every field of the editor.
  await page.getByRole('button', { name: 'Add question' }).click();
  await kindButton(page, 'Single choice').click();
  await page.getByLabel('Question', { exact: true }).fill(IMAGE);
  await page.getByLabel('Help text (optional)').fill(SVG);
  await page.getByLabel('Option 1', { exact: true }).fill(LINK);
  await page.getByLabel('Option 2', { exact: true }).fill(SQL);
  await backToList(page);
  await page.getByRole('button', { name: 'Add question' }).click();
  await kindButton(page, 'Message box').click();
  await page.getByLabel('Question', { exact: true }).fill(OPERATOR);
  await backToList(page);
  await page.getByRole('button', { name: 'Add section' }).click();
  await page.getByLabel('Section title').fill(SCRIPT);
  await settled(page);
  await expect(page.locator('.row-label').first()).toHaveText(IMAGE);
  await nothingRan(page, 'editor');
  await page.getByRole('button', { name: 'Preview' }).click();
  await nothingRan(page, 'preview');
  await page.getByRole('button', { name: 'Back to editing' }).click();

  // The same form opened from a file.
  const file = await downloaded(page, () => page.getByRole('button', { name: 'Save as file' }).click());
  const editor = page.url();
  const link = await publish(page);

  // Every field of the form itself, and the answer as it is shown to the owner.
  await page.goto(link);
  await expect(page.getByText(SVG)).toBeVisible();
  await page.getByRole('radio', { name: SQL }).check();
  const all = HOSTILE.join('\n');
  await page.getByLabel(OPERATOR).fill(all);
  await nothingRan(page, 'form page');
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByRole('heading', { name: 'Thank you' })).toBeVisible();
  await page.goto(editor);
  await page.getByRole('link', { name: 'Responses' }).click();
  await expect(page.locator('ol.answers > li')).toHaveCount(1);
  // Kept exactly as it was written. Nothing is cut out or changed.
  expect(await page.locator('ol.answers dd').allTextContents()).toEqual([SQL, all]);
  await nothingRan(page, 'responses');

  await page.goto(editor);
  await page.getByRole('link', { name: 'History' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'History' })).toBeVisible();
  await nothingRan(page, 'history');
  await page.goto('/#/');
  await expect(page.getByText(title)).toBeVisible();
  await nothingRan(page, 'list of forms');
  await page.getByRole('link', { name: 'Open file' }).click();
  await page.getByLabel('Choose a file').setInputFiles({ name: file.name, mimeType: 'application/json', buffer: file.bytes });
  await expect(page.getByText('This is a preview. Nothing is stored yet.')).toBeVisible();
  await nothingRan(page, 'opened file');
  expect(dialogs, 'no dialog opened').toEqual([]);
}

test('T-SEC-010: text that looks like code stays text in every field and on every screen, with the server', async ({ page }) => {
  test.setTimeout(60_000);
  await journey(page);
});

test.describe('on a device', () => {
  test.use({ baseURL: DEVICE_URL });

  test('T-SEC-010: text that looks like code stays text in every field and on every screen, without a server', async ({ page }) => {
    test.setTimeout(60_000);
    await journey(page);
  });
});

test('T-SEC-010 T-ADR-001: text that looks like code stays text in an address of another country, and the unit and the building of Singapore do not travel with it', async ({ page }) => {
  test.setTimeout(60_000);
  const dialogs: string[] = [];
  page.on('dialog', (dialog) => {
    dialogs.push(dialog.message());
    void dialog.dismiss();
  });
  await createForm(page, unique('Hostile address'));
  await addQuestion(page, 'Address', 'Home');
  await settled(page);
  const editor = page.url();
  const link = await publish(page);
  await page.goto(link);
  const home = page.getByRole('group', { name: 'Home' });
  // Singapore is the start country. Typed text stays when the country changes, and the unit and the building stay behind.
  await home.getByLabel('Unit number, optional').fill(SQL);
  await home.getByLabel('Building name, optional').fill(LINK);
  await home.getByLabel('Block or house number and street').fill(SCRIPT);
  await home.getByLabel('Postal code').fill(SHORT_OPERATOR);
  await home.getByLabel('Country').fill('Malaysia');
  await home.getByLabel('Country').press('Enter');
  await expect(home.getByLabel('Address', { exact: true })).toHaveValue(SCRIPT);
  await expect(home.getByLabel('Postal code, optional')).toHaveValue(SHORT_OPERATOR);
  await nothingRan(page, 'form page');
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByRole('heading', { name: 'Thank you' })).toBeVisible();
  await page.goto(editor);
  await page.getByRole('link', { name: 'Responses' }).click();
  await expect(page.locator('ol.answers > li')).toHaveCount(1);
  expect(await page.locator('ol.answers dd').allTextContents()).toEqual([`${SCRIPT}\n${SHORT_OPERATOR}\nMalaysia`]);
  await nothingRan(page, 'responses');
  expect(dialogs, 'no dialog opened').toEqual([]);
});
