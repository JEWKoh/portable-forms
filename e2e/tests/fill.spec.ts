import { expect, test, type Page } from '@playwright/test';
import { limitOfOne } from './journeys';
import { addQuestion, createForm, expectNoAxeViolations, publish, settled, unique } from './support';

interface Published {
  link: string;
  editor: string;
}

/** A form with a required name, a required email and a required choice. Gives the fill link and the editor address. */
async function contactForm(page: Page): Promise<Published> {
  await createForm(page, unique('Event feedback'));
  await addQuestion(page, 'Short text', 'Your name', { required: true });
  await addQuestion(page, 'Email', 'Your email', { required: true });
  await addQuestion(page, 'Single choice', 'Choose your lunch', { required: true, options: ['Soup', 'Salad'] });
  const editor = page.url();
  return { link: await publish(page), editor };
}

async function answerValid(page: Page, name: string): Promise<void> {
  await page.getByLabel('Your name').fill(name);
  await page.getByLabel('Your email').fill('someone@example.com');
  await page.getByRole('radio', { name: 'Salad', exact: true }).check();
}

test('T-FIL-001: a respondent opens the link, answers and sends, and the answer is stored', async ({ page }) => {
  const { link, editor } = await contactForm(page);
  await page.goto(link);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expectNoAxeViolations(page);
  await answerValid(page, 'First respondent');
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByRole('heading', { name: 'Thank you' })).toBeVisible();
  await expectNoAxeViolations(page);

  await page.goto(editor);
  await page.getByRole('link', { name: 'Responses' }).click();
  await expect(page.locator('ol.answers > li')).toHaveCount(1);
  await expect(page.locator('ol.answers dd', { hasText: 'First respondent' })).toBeVisible();
});

test('T-FIL-002: all mistakes show at once under their fields and focus goes to the first', async ({ page }) => {
  const { link } = await contactForm(page);
  await page.goto(link);
  await page.getByLabel('Your email').fill('not an email');
  await page.getByRole('button', { name: 'Send' }).click();

  await expect(page.getByRole('alert').filter({ hasText: 'Please check 3 answers before sending.' })).toBeVisible();
  await expect(page.locator('[data-question] .error')).toHaveCount(3);
  for (const label of ['Your name', 'Your email', 'Choose your lunch']) {
    const field = page.locator('[data-question]', { hasText: label });
    await expect(field.locator('.error')).toHaveCount(1);
    const control = await field.locator('fieldset, input[type="text"], input[type="email"]').first().boundingBox();
    const message = await field.locator('.error').boundingBox();
    if (!control || !message) throw new Error('A field has no box.');
    expect(message.y).toBeGreaterThanOrEqual(control.y + control.height);
  }
  await expect(page.locator('.problem')).toHaveCount(0);
  // The red edge: the same colour as the message.
  const colour = await page.locator('[data-question] .error').first().evaluate((el) => getComputedStyle(el).color);
  await expect(page.getByLabel('Your email')).toHaveCSS('border-top-color', colour);
  for (const choice of await page.locator('fieldset .choice').all()) await expect(choice).toHaveCSS('border-top-color', colour);
  await expect(page.getByLabel('Your name')).toBeFocused();
  await expect(page.getByLabel('Your name')).toBeInViewport();
  await expectNoAxeViolations(page);

  await answerValid(page, 'First respondent');
  await expect(page.locator('[data-question] .error')).toHaveCount(0);
});

test('T-FIL-003: half-filled answers are back after a reload', async ({ page }) => {
  const { link } = await contactForm(page);
  await page.goto(link);
  await page.getByLabel('Your name').fill('Half filled');
  await page.getByRole('radio', { name: 'Soup', exact: true }).check();
  // The typed values are kept a moment after the last change.
  await expect.poll(() => page.evaluate(() => window.localStorage.length)).toBeGreaterThan(0);
  await page.reload();
  await expect(page.getByLabel('Your name')).toHaveValue('Half filled');
  await expect(page.getByRole('radio', { name: 'Soup', exact: true })).toBeChecked();
});

test('T-FIL-004: a lost connection keeps the typed answer and one more try stores one answer', async ({ page }) => {
  const { link, editor } = await contactForm(page);
  await page.goto(link);
  await answerValid(page, 'First respondent');
  await page.route('**/api/public/forms/*/answers', (route) => route.abort());
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'Your answer was not sent.' })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByLabel('Your name')).toHaveValue('First respondent');
  await expectNoAxeViolations(page);

  await page.unroute('**/api/public/forms/*/answers');
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByRole('heading', { name: 'Thank you' })).toBeVisible();

  await page.goto(editor);
  await page.getByRole('link', { name: 'Responses' }).click();
  await expect(page.locator('ol.answers > li')).toHaveCount(1);
});

test('T-E2E-09: the responses page shows an empty state, then the response with question and option labels', async ({ page }) => {
  const { link, editor } = await contactForm(page);
  await page.getByRole('link', { name: 'Responses' }).click();
  await expect(page.getByText('No responses yet.')).toBeVisible();
  await expectNoAxeViolations(page);

  await page.goto(link);
  await answerValid(page, 'First respondent');
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByRole('heading', { name: 'Thank you' })).toBeVisible();

  await page.goto(editor);
  await page.getByRole('link', { name: 'Responses' }).click();
  const answer = page.locator('ol.answers > li').first();
  await expect(answer.locator('dt', { hasText: 'Choose your lunch' })).toBeVisible();
  await expect(answer.locator('dd', { hasText: 'Salad' })).toBeVisible();
  await expectNoAxeViolations(page);
});

test('T-E2E-03: deleting an answer asks first and removes only that answer', async ({ page }) => {
  const { link, editor } = await contactForm(page);
  for (const name of ['First respondent', 'Second respondent']) {
    await page.goto(link);
    await answerValid(page, name);
    await page.getByRole('button', { name: 'Send' }).click();
    await expect(page.getByRole('heading', { name: 'Thank you' })).toBeVisible();
    await page.getByRole('button', { name: 'Send another answer' }).click();
  }
  await page.goto(editor);
  await page.getByRole('link', { name: 'Responses' }).click();
  await expect(page.locator('ol.answers > li')).toHaveCount(2);

  await page.getByRole('button', { name: /^Delete the response/ }).first().click();
  await expect(page.getByText('This cannot be undone.')).toBeVisible();
  await expectNoAxeViolations(page);
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.locator('ol.answers > li')).toHaveCount(2);

  await page.getByRole('button', { name: /^Delete the response/ }).first().click();
  await page.getByRole('button', { name: 'Yes, delete the response' }).click();
  await expect(page.locator('ol.answers > li')).toHaveCount(1);
  await expect(page.locator('ol.answers dd', { hasText: 'First respondent' })).toBeVisible();
  await expect(page.locator('ol.answers dd', { hasText: 'Second respondent' })).toHaveCount(0);
});

test('T-E2E-04: a closed form says it takes no more answers', async ({ page }) => {
  const { link } = await contactForm(page);
  await page.getByRole('button', { name: 'Close form' }).click();
  await expect(page.getByText('This form takes no more responses.')).toBeVisible();
  await expectNoAxeViolations(page);

  await page.goto(link);
  await expect(page.getByRole('heading', { name: 'This form takes no more answers.' })).toBeVisible();
  await expectNoAxeViolations(page);
});

test('T-E2E-05: deleting a form removes it and its link stops working', async ({ page }) => {
  const { link, editor } = await contactForm(page);
  await page.goto(link);
  await answerValid(page, 'First respondent');
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByRole('heading', { name: 'Thank you' })).toBeVisible();

  await page.goto(editor);
  await page.getByRole('button', { name: 'Delete form' }).click();
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Edit form' })).toBeVisible();
  await page.getByRole('button', { name: 'Delete form' }).click();
  await page.getByRole('button', { name: 'Yes, delete the form' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Your forms' })).toBeVisible();

  await page.goto(link);
  await expect(page.getByRole('heading', { name: 'This form is not available.' })).toBeVisible();
  await expectNoAxeViolations(page);
});

test('T-CLS-005: a form with a limit of 1 takes one answer and then says it is full, and a deleted answer frees the place', async ({ page }) => {
  await limitOfOne(page);
});

test('T-CLS-007: a closing date in the future is said on the page, a date in the past closes the form, and clearing it opens it again', async ({ page }) => {
  const { link, editor } = await contactForm(page);

  await page.getByRole('button', { name: 'Closing and limit' }).click();
  await page.getByLabel('Closing date and time').fill('2099-03-03T12:00');
  await settled(page);
  await page.goto(link);
  await expect(page.locator('p.fill-note')).toHaveText('This form closes on 3 March 2099.');
  await expect(page.getByRole('button', { name: 'Send' })).toBeVisible();

  await page.goto(editor);
  await page.getByRole('button', { name: 'Closing and limit' }).click();
  await page.getByLabel('Closing date and time').fill('2020-01-01T12:00');
  await expect(page.getByText('This date has passed, so the form takes no more responses.')).toBeVisible();
  await settled(page);
  await page.goto(link);
  await expect(page.getByRole('heading', { level: 1, name: 'This form closed on 1 January 2020.' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Send' })).toHaveCount(0);
  await expectNoAxeViolations(page);

  await page.goto(editor);
  await page.getByRole('button', { name: 'Closing and limit' }).click();
  await page.getByRole('button', { name: 'Clear the closing date' }).click();
  await expect(page.getByText('Closing date: Not set')).toBeVisible();
  await settled(page);
  await page.goto(link);
  await expect(page.getByRole('button', { name: 'Send' })).toBeVisible();
});
