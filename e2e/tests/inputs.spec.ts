import { expect, test, type Page } from '@playwright/test';
import { DEVICE_URL } from '../urls';
import { addQuestion, backToList, createForm, expectNoAxeViolations, expectTargets44, openLimits, openQuestion, publish, settled, unique } from './support';

/** The red of a mistake (--bad in styles.css). */
const RED = 'rgb(163, 35, 26)';

const SVG = '"><svg onload=window.__ran=1>';
const HOSTILE = ['<script>window.__ran=1</script>', '<img src=x onerror="window.__ran=1">', "javascript:window.__ran=1//'", '{"$gt":""}', "Robert'); DROP TABLE pf_answers;--"] as const;
const [SCRIPT, IMAGE, LINK, OPERATOR, SQL] = HOSTILE;

async function nothingRan(page: Page, where: string): Promise<void> {
  expect(await page.evaluate(() => (window as unknown as { __ran?: number }).__ran), where).toBeUndefined();
  expect(await page.evaluate(() => document.querySelectorAll('img[src="x"], [onerror], [onload], a[href^="javascript:"], a[href^="data:"], body script').length), where).toBe(0);
}

/** A form with one question of each simple input. Gives the link to fill it and the address of the editor. */
async function simpleForm(page: Page): Promise<{ link: string; editor: string }> {
  await createForm(page, unique('Simple inputs'));
  await addQuestion(page, 'Phone number', 'Phone');
  await addQuestion(page, 'Web address', 'Website');
  await addQuestion(page, 'Number', 'Amount');
  await openQuestion(page, 'Amount');
  await openLimits(page);
  await page.getByLabel('Unit', { exact: true }).fill('SGD');
  await page.getByLabel('Smallest number').fill('0');
  await page.getByLabel('Largest number').fill('1000');
  await page.getByLabel('Decimals', { exact: true }).fill('2');
  await expectNoAxeViolations(page);
  await backToList(page);
  await addQuestion(page, 'Yes or no', 'Happy');
  await addQuestion(page, 'Dropdown', 'City', { options: ['Berlin', 'Bergen', 'Bonn'] });
  await addQuestion(page, 'Star rating', 'Stars');
  await addQuestion(page, 'I agree', 'Terms', { required: true });
  await settled(page);
  const editor = page.url();
  return { link: await publish(page), editor };
}

const mistake = (page: Page, label: string) => page.locator('.field', { has: page.getByText(label, { exact: true }) }).locator('.error');

async function fillAll(page: Page): Promise<void> {
  await page.getByLabel('Phone', { exact: true }).fill('+65 6123-4567');
  await page.getByLabel('Website').fill('https://example.org/a?b=1');
  await page.getByLabel('Amount').fill('12.50');
  await page.getByRole('group', { name: 'Happy' }).getByLabel('No').check();
  const city = page.getByRole('combobox', { name: 'City' });
  await city.fill('ber');
  await expect(page.getByRole('option')).toHaveText(['Berlin', 'Bergen']);
  await city.press('ArrowDown');
  await city.press('ArrowDown');
  await city.press('Enter');
  await expect(city).toHaveValue('Bergen');
  await page.getByRole('radio', { name: '4 stars' }).check();
  await page.getByRole('checkbox', { name: /Terms/ }).check();
}

async function journey(page: Page): Promise<void> {
  test.setTimeout(90_000);
  const { link, editor } = await simpleForm(page);
  await page.goto(link);
  await expect(page.getByRole('checkbox', { name: /Terms/ })).not.toBeChecked();
  await expect(page.locator('.hint')).toHaveText('Between 0 and 1000, up to 2 decimals');
  await expect(page.locator('.unit')).toHaveText('SGD');
  await expectNoAxeViolations(page);

  // Wrong values stand in red under their field, and nothing is sent.
  await page.getByLabel('Phone', { exact: true }).fill('abc');
  await page.getByLabel('Website').fill('javascript:alert(1)');
  await page.getByLabel('Amount').fill('1e5');
  await page.getByRole('button', { name: 'Send' }).click();
  for (const [label, words] of [['Phone', /phone number with 7 to 15 digits/], ['Website', /web address that starts with http/], ['Amount', /digits only/], ['Terms', /Tick the box/]] as const) {
    const sentence = page.locator('.field', { has: page.locator('label', { hasText: label }) }).locator('.error');
    await expect(sentence).toHaveText(words);
    await expect(sentence).toHaveCSS('color', RED);
  }
  await expect(page.getByRole('heading', { name: 'Thank you' })).toHaveCount(0);
  await expectNoAxeViolations(page);

  await fillAll(page);
  await expectNoAxeViolations(page);
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByRole('heading', { name: 'Thank you' })).toBeVisible();

  await page.goto(editor);
  await page.getByRole('link', { name: 'Responses' }).click();
  await expect(page.locator('ol.answers > li')).toHaveCount(1);
  expect(await page.locator('ol.answers dd').allTextContents()).toEqual(['+6561234567', 'https://example.org/a?b=1', '12.50', 'No', 'Bergen', '4 of 5 stars', 'Yes']);
  // A web address is shown as text, never as a link.
  await expect(page.locator('ol.answers a')).toHaveCount(0);
}

test('T-PHN-001 T-URL-001 T-NUM-001 T-YNO-001 T-DRP-001 T-RAT-001 T-AGR-001: each simple input is built, filled, refused when wrong and read back, with the server', async ({ page }) => {
  await journey(page);
});

test.describe('on a device', () => {
  test.use({ baseURL: DEVICE_URL });

  test('T-PHN-001 T-URL-001 T-NUM-001 T-YNO-001 T-DRP-001 T-RAT-001 T-AGR-001: each simple input is built, filled, refused when wrong and read back, without a server', async ({ page }) => {
    await journey(page);
  });
});

test('T-SEC-011: the server refuses a wrong shape for each simple input', async ({ page, request }) => {
  const { link } = await simpleForm(page);
  const id = link.split('/').pop() ?? '';
  const refused = (status: number): boolean => status >= 400 && status < 500;
  const send = (values: unknown, n: number) => request.post(`/api/public/forms/${id}/answers`, { data: { id: `answer-${String(n).padStart(8, '0')}-${Math.random().toString(36).slice(2, 8)}`, version: 1, values } });
  // The same route takes a good answer, so a refusal below is about the shape and not about a wrong address.
  expect((await send({ phone: '+6561234567', terms: 'true' }, 1)).status()).toBe(201);
  // The server takes 60 answers a minute from one address, and the other tests send answers too. So one wrong shape for each input.
  let n = 1;
  for (const [name, value] of [['phone', { $gt: '' }], ['website', ['a']], ['amount', 5], ['happy', true], ['city', { $ne: null }], ['stars', null], ['terms', { $where: 'sleep(1000)' }]] as const) {
    const r = await send({ terms: 'true', [name]: value }, ++n);
    expect(refused(r.status()), `${name} ${JSON.stringify(value)} gave ${r.status()}`).toBe(true);
    expect((await r.json()) as { code: string }, name).toMatchObject({ code: expect.stringMatching(/^E_(VALIDATION|BAD_REQUEST)$/) as string });
  }
});

test('T-SEC-010: text that looks like code stays text in every simple input and on every screen', async ({ page }) => {
  test.setTimeout(90_000);
  const dialogs: string[] = [];
  page.on('dialog', (dialog) => {
    dialogs.push(dialog.message());
    void dialog.dismiss();
  });
  await createForm(page, unique('Hostile inputs'));
  await addQuestion(page, 'Phone number', SCRIPT);
  await addQuestion(page, 'Web address', IMAGE);
  await addQuestion(page, 'Number', LINK);
  await openQuestion(page, LINK);
  await openLimits(page);
  await page.getByLabel('Unit', { exact: true }).fill('<b>&"');
  await backToList(page);
  await addQuestion(page, 'Yes or no', OPERATOR);
  await addQuestion(page, 'Dropdown', SQL, { options: [SCRIPT, IMAGE] });
  await addQuestion(page, 'I agree', SVG);
  await settled(page);
  await nothingRan(page, 'editor');
  const editor = page.url();
  const link = await publish(page);
  await page.goto(link);
  await nothingRan(page, 'form page');
  await expect(page.locator('.unit')).toHaveText('<b>&"');
  // Text that looks like code is refused by the rule of each input, and is never run.
  for (const label of [SCRIPT, IMAGE, LINK]) await page.locator('.field', { has: page.locator('label', { hasText: label }) }).locator('input').first().fill(OPERATOR);
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.locator('.field .error').first()).toBeVisible();
  await nothingRan(page, 'form page with mistakes');
  const city = page.getByRole('combobox', { name: SQL });
  await city.fill(SCRIPT);
  await expect(page.getByRole('option', { name: SCRIPT })).toBeVisible();
  await nothingRan(page, 'dropdown with a hostile option');
  await city.fill('zzz');
  await expect(page.getByText('No option matches')).toBeVisible();
  await nothingRan(page, 'dropdown');
  await page.goto(editor);
  await page.getByRole('link', { name: 'History' }).click();
  await nothingRan(page, 'history');
  expect(dialogs, 'no dialog opened').toEqual([]);
});

test.describe('the number by the language of the browser', () => {
  test.use({ locale: 'de-DE' });

  test('T-NUM-002: in German a comma is the decimal separator, and 1.234 is asked about', async ({ page }) => {
    test.setTimeout(60_000);
    await createForm(page, unique('Number form'));
    await addQuestion(page, 'Number', 'Weight');
    await settled(page);
    const editor = page.url();
    const link = await publish(page);
    await page.goto(link);
    await page.getByLabel('Weight').fill('1.234');
    const ask = page.getByRole('group', { name: 'Which number do you mean?' });
    await expect(ask).toBeVisible();
    await expectNoAxeViolations(page);
    await page.getByRole('button', { name: 'Send' }).click();
    await expect(mistake(page, 'Weight')).toHaveText('Choose which number you mean.');
    await ask.getByRole('button', { name: '1.234' }).click();
    await expect(ask).toHaveCount(0);
    await expect(page.getByLabel('Weight')).toHaveValue('1,234');
    await page.getByLabel('Weight').fill('12,5');
    await page.getByRole('button', { name: 'Send' }).click();
    await expect(page.getByRole('heading', { name: 'Thank you' })).toBeVisible();
    await page.goto(editor);
    await page.getByRole('link', { name: 'Responses' }).click();
    await expect(page.locator('ol.answers > li')).toHaveCount(1);
    expect(await page.locator('ol.answers dd').allTextContents()).toEqual(['12.5']);
  });
});

test('T-LIM-009: the visible counter changes at once and the spoken one follows after 800 ms', async ({ page }) => {
  await createForm(page, unique('Counter form'));
  await addQuestion(page, 'Short text', 'Nickname');
  await openQuestion(page, 'Nickname');
  await openLimits(page);
  await page.getByLabel('Most characters').fill('100');
  await backToList(page);
  await settled(page);
  const link = await publish(page);
  await page.goto(link);
  const visible = page.locator('.counter');
  const spoken = page.locator('.counter-live');
  await expect(spoken).toHaveAttribute('aria-live', 'polite');
  await expect(visible).not.toHaveAttribute('aria-live', /.*/);
  await page.getByLabel('Nickname').pressSequentially('abcdefghijkl');
  await expect(visible).toHaveText('12 of 100 characters', { timeout: 300 });
  await expect(spoken).toHaveText('0 of 100 characters', { timeout: 300 });
  await expect(spoken).toHaveText('12 of 100 characters', { timeout: 3000 });
  await expectNoAxeViolations(page);
});

test('T-ADD-004: the Add question list with twelve rows passes axe and every row is 44 px high', async ({ page }) => {
  await createForm(page, unique('Lunch order'));
  await page.getByRole('button', { name: 'Add question' }).click();
  const group = page.getByRole('group', { name: 'Kinds of question' });
  await expect(group.locator('li')).toHaveCount(12);
  for (const svg of await group.locator('svg[aria-hidden="true"]').all()) await expect(svg).toBeVisible();
  await expectTargets44(group.getByRole('button'));
  await expectNoAxeViolations(page);
});

test('T-SUG-001: the editor suggests yes/no for two options and changes nothing until the tap, and the type dialog passes axe', async ({ page }) => {
  await createForm(page, unique('Suggestion form'));
  await addQuestion(page, 'Single choice', 'Coffee or tea', { options: ['Coffee', 'Tea'] });
  await openQuestion(page, 'Coffee or tea');
  const suggestion = page.locator('.suggestion');
  await expect(suggestion).toContainText('Yes or no fits 2 options better.');
  await expect(page.locator('section.panel .tag')).toHaveText('Single choice');
  await expectNoAxeViolations(page);
  await suggestion.getByRole('button', { name: 'Change to Yes or no' }).click();
  const dialog = page.getByRole('dialog', { name: 'Change type' });
  await expect(dialog).toContainText('replaces the texts "Coffee" and "Tea" with Yes and No.');
  await expectNoAxeViolations(page);
  await dialog.getByRole('button', { name: 'Change type' }).click();
  await expect(page.locator('section.panel .tag')).toHaveText('Yes or no');
});

test('T-LIM-010: the Limits section of a rating and of a phone, with a refusal, passes axe', async ({ page }) => {
  await createForm(page, unique('Limits form'));
  await addQuestion(page, 'Star rating', 'Service');
  await openQuestion(page, 'Service');
  await openLimits(page);
  await page.getByLabel('Number of stars').fill('11');
  await expect(page.getByText('A rating has 3 to 10 stars.')).toBeVisible();
  await expectNoAxeViolations(page);
  await page.getByLabel('Number of stars').fill('7');
  await expect(page.getByText('A rating has 3 to 10 stars.')).toHaveCount(0);
  await backToList(page);
  await addQuestion(page, 'Phone number', 'Mobile');
  await openQuestion(page, 'Mobile');
  await openLimits(page);
  await expect(page.locator('.limits-section')).toContainText('At most 15 digits');
  await expectNoAxeViolations(page);
});
