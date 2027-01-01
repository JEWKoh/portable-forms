import { expect, test } from '@playwright/test';
import { DEVICE_URL } from '../urls';
import { exportThenOpen, historyWords, limitOfOne, restoreOlder } from './journeys';
import { addQuestion, createForm, downloaded, expectNoAxeViolations, publish, unique, watchPolicy } from './support';

// Device mode: a static build with no server. Everything is kept in this browser.
test.use({ baseURL: DEVICE_URL });

test('T-STO-002: on a device, create, publish, fill and read answers with the same screens', async ({ page }) => {
  await page.addInitScript(`
    window.__pfViolations = [];
    document.addEventListener('securitypolicyviolation', (event) => {
      window.__pfViolations.push(event.violatedDirective + ' ' + event.blockedURI);
    });
  `);
  const consoleMessages: string[] = [];
  page.on('console', (message) => consoleMessages.push(message.text()));
  await page.goto('/#/');
  await expect(page.locator('meta[http-equiv="Content-Security-Policy"]')).toHaveCount(1);
  await expect(page.getByText('Forms and responses are kept in this browser on this device.')).toBeVisible();
  await expectNoAxeViolations(page);

  const title = unique('Lunch order');
  await createForm(page, title);
  await addQuestion(page, 'Short text', 'Your name', { required: true });
  await addQuestion(page, 'Single choice', 'Choose your lunch', { options: ['Soup', 'Salad'] });
  const editor = page.url();
  const link = await publish(page);
  await expect(page.getByText('The link works in this browser only')).toBeVisible();
  await expectNoAxeViolations(page);

  await page.goto(link);
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.locator('[data-question] .error')).toHaveCount(1);
  await page.getByLabel('Your name').fill('First respondent');
  await page.getByRole('radio', { name: 'Soup', exact: true }).check();
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByRole('heading', { name: 'Thank you' })).toBeVisible();

  await page.goto(editor);
  await page.getByRole('link', { name: 'Responses' }).click();
  await expect(page.locator('ol.answers dd', { hasText: 'First respondent' })).toBeVisible();
  await expect(page.locator('ol.answers dd', { hasText: 'Soup' })).toBeVisible();
  await expectNoAxeViolations(page);

  // The data is in the browser, so a reload of the whole page keeps it.
  await page.goto('/#/');
  await page.reload();
  await expect(page.locator('ul.forms li', { hasText: title })).toContainText('1 response');

  // The meta policy is in force for the whole journey: nothing was blocked.
  const violations = await page.evaluate(() => (window as unknown as { __pfViolations: string[] }).__pfViolations);
  expect(violations).toEqual([]);
  expect(consoleMessages.filter((text) => /content security policy|refused to/i.test(text))).toEqual([]);
});

test('T-HIS-008: on a device, changes, a publish and the creation show as entries with words in the history', async ({ page }) => {
  await historyWords(page);
});

test('T-RST-004: on a device, an earlier state is restored after a confirmation and the published version stays', async ({ page }) => {
  await restoreOlder(page);
});

test('T-IMP-006: on a device, a form saved as a file opens again as the same form', async ({ page }) => {
  await exportThenOpen(page);
});

test('T-CLS-005: on a device, a limit of 1 takes one answer and then says the form is full', async ({ page }) => {
  await limitOfOne(page);
});

test('T-TEC-17: the device build shows the QR code, saves files and exports CSV under the content policy without a violation', async ({ page }) => {
  const violations = await watchPolicy(page);
  await page.goto('/#/');
  await expect(page.locator('meta[http-equiv="Content-Security-Policy"]')).toHaveCount(1);

  await createForm(page, unique('Lunch order'));
  await addQuestion(page, 'Short text', 'Your name');
  const editor = page.url();
  const link = await publish(page);
  await expect(page.locator('section.share svg.qr')).toBeVisible();
  const file = await downloaded(page, () => page.getByRole('button', { name: 'Save as file' }).click());
  expect(file.name).toMatch(/\.json$/);

  await page.goto(link);
  await page.getByLabel('Your name').fill('First respondent');
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByRole('heading', { name: 'Thank you' })).toBeVisible();

  await page.goto(editor);
  await page.getByRole('link', { name: 'Responses' }).click();
  await expect(page.locator('ol.answers > li')).toHaveCount(1);
  const csv = await downloaded(page, () => page.getByRole('button', { name: 'Export CSV' }).click());
  expect(csv.bytes.toString('utf8')).toContain('First respondent');

  await page.goto('/#/import');
  await page.getByLabel('Choose a file').setInputFiles({ name: file.name, mimeType: 'application/json', buffer: file.bytes });
  await expect(page.getByText('This is a preview. Nothing is stored yet.')).toBeVisible();
  expect(await violations()).toEqual([]);
});
