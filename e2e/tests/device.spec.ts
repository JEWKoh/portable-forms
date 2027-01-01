import { expect, test } from '@playwright/test';
import { DEVICE_URL } from '../urls';
import { addQuestion, createForm, expectNoAxeViolations, publish, unique } from './support';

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
  await expect(page.getByText('Forms and answers are kept in this browser on this device.')).toBeVisible();
  await expectNoAxeViolations(page);

  const title = unique('Lunch order');
  await createForm(page, title);
  await addQuestion(page, 'Short text', 'Your name', { required: true });
  await addQuestion(page, 'Choose one', 'Choose your lunch', { options: ['Soup', 'Salad'] });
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
  await page.getByRole('link', { name: 'Answers' }).click();
  await expect(page.locator('ol.answers dd', { hasText: 'First respondent' })).toBeVisible();
  await expect(page.locator('ol.answers dd', { hasText: 'Soup' })).toBeVisible();
  await expectNoAxeViolations(page);

  // The data is in the browser, so a reload of the whole page keeps it.
  await page.goto('/#/');
  await page.reload();
  await expect(page.locator('ul.forms li', { hasText: title })).toContainText('1 answer');

  // The meta policy is in force for the whole journey: nothing was blocked.
  const violations = await page.evaluate(() => (window as unknown as { __pfViolations: string[] }).__pfViolations);
  expect(violations).toEqual([]);
  expect(consoleMessages.filter((text) => /content security policy|refused to/i.test(text))).toEqual([]);
});
