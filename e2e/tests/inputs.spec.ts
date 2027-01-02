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
  await addQuestion(page, 'Phone', 'Phone');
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
  await addQuestion(page, 'Address', 'Home');
  await settled(page);
  const editor = page.url();
  return { link: await publish(page), editor };
}

const mistake = (page: Page, label: string) => page.locator('.field', { has: page.getByText(label, { exact: true }) }).locator('.error');

async function fillAll(page: Page): Promise<void> {
  await page.getByLabel('Phone number', { exact: true }).fill('+65 6123-4567');
  await page.getByLabel('Block or house number and street').fill('12 Example Road');
  await page.getByLabel('Postal code', { exact: true }).fill('123 456');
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
  await page.getByLabel('Phone number', { exact: true }).fill('abc');
  await page.getByLabel('Website').fill('javascript:alert(1)');
  await page.getByLabel('Amount').fill('1e5');
  await page.getByRole('button', { name: 'Send' }).click();
  for (const [label, words] of [['Phone', /^Enter a number like 8123 4567$/], ['Website', /^Start the web address with https:/], ['Amount', /digits only/], ['Terms', /Tick the box/]] as const) {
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
  expect(await page.locator('ol.answers dd').allTextContents()).toEqual(['+6561234567', 'https://example.org/a?b=1', '12.50', 'No', 'Bergen', '4 of 5 stars', 'Yes', '12 Example Road\n123456\nSingapore']);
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
    expect(((await r.json()) as { code: string }).code, name).toMatch(/^E_(VALIDATION|BAD_REQUEST)$/);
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
  await addQuestion(page, 'Phone', SCRIPT);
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
  await page.getByLabel('Phone number', { exact: true }).fill(OPERATOR);
  for (const label of [IMAGE, LINK]) await page.locator('.field', { has: page.locator('label', { hasText: label }) }).locator('input').first().fill(OPERATOR);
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
    await expect(mistake(page, 'Weight')).toHaveText('Choose which number you mean');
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

test('T-ADD-004: the Add question list with twenty rows passes axe and every row is 44 px high', async ({ page }) => {
  await createForm(page, unique('Lunch order'));
  await page.getByRole('button', { name: 'Add question' }).click();
  const group = page.getByRole('group', { name: 'Kinds of question' });
  await expect(group.locator('li')).toHaveCount(20);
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
  await addQuestion(page, 'Phone', 'Mobile');
  await openQuestion(page, 'Mobile');
  await openLimits(page);
  await expect(page.locator('.limits-section')).toContainText('At most 15 digits');
  await expectNoAxeViolations(page);
});

/** A form with a phone (start country Malaysia), an address that starts in Singapore and an address that starts in the United Kingdom. Gives the link to fill it and the editor. */
async function contactForm(page: Page): Promise<{ link: string; editor: string }> {
  await createForm(page, unique('Contact'));
  await addQuestion(page, 'Phone', 'Mobile');
  await openQuestion(page, 'Mobile');
  await openLimits(page);
  await expect(page.locator('.limits-section')).toContainText('At most 15 digits with the country code.');
  await expect(page.getByLabel('Start country')).toHaveValue('Singapore (+65)');
  await expectNoAxeViolations(page);
  await page.getByLabel('Start country').fill('Malay');
  await page.getByLabel('Start country').press('Enter');
  await expect(page.getByLabel('Start country')).toHaveValue('Malaysia (+60)');
  await expectNoAxeViolations(page);
  await backToList(page);
  await addQuestion(page, 'Address', 'Home');
  await openQuestion(page, 'Home');
  await openLimits(page);
  // The start country is the same field as the phone has, and there is no kind to choose.
  await expect(page.getByLabel('Start country')).toHaveValue('Singapore (+65)');
  await expect(page.getByRole('radio')).toHaveCount(0);
  await expectNoAxeViolations(page);
  await backToList(page);
  await addQuestion(page, 'Address', 'Abroad');
  await openQuestion(page, 'Abroad');
  await openLimits(page);
  await page.getByLabel('Start country').fill('United K');
  await page.getByLabel('Start country').press('Enter');
  await expect(page.getByLabel('Start country')).toHaveValue('United Kingdom (+44)');
  await expectNoAxeViolations(page);
  await backToList(page);
  await settled(page);
  const editor = page.url();
  return { link: await publish(page), editor };
}

const group = (page: Page, name: string) => page.getByRole('group', { name });

async function contactJourney(page: Page): Promise<void> {
  test.setTimeout(120_000);
  const { link, editor } = await contactForm(page);
  await page.goto(link);
  const mobile = group(page, 'Mobile');
  const home = group(page, 'Home');
  const abroad = group(page, 'Abroad');
  // The designer chose Malaysia. Fields and tokens.
  await expect(mobile.getByLabel('Country')).toHaveValue('Malaysia (+60)');
  await expect(mobile.getByLabel('Country')).toHaveAttribute('autocomplete', 'tel-country-code');
  await expect(mobile.getByLabel('Phone number')).toHaveAttribute('autocomplete', 'tel-national');
  await expect(mobile.getByLabel('Phone number')).toHaveAttribute('inputmode', 'tel');
  await expect(home.getByLabel('Country')).toHaveValue('Singapore (+65)');
  await expect(home.getByLabel('Country')).toHaveAttribute('autocomplete', 'country');
  await expect(home.getByLabel('Block or house number and street')).toHaveAttribute('autocomplete', 'address-line1');
  await expect(home.getByLabel('Unit number, optional')).toHaveAttribute('autocomplete', 'address-line2');
  await expect(home.getByLabel('Building name, optional')).not.toHaveAttribute('autocomplete', /address|postal/);
  await expect(home.getByLabel('Postal code')).toHaveAttribute('autocomplete', 'postal-code');
  await expect(home.getByLabel('Postal code')).toHaveAttribute('inputmode', 'numeric');
  await expect(abroad.getByLabel('Country')).toHaveValue('United Kingdom (+44)');
  await expect(abroad.getByLabel('Country')).toHaveAttribute('autocomplete', 'country');
  await expect(abroad.getByLabel('Address', { exact: true })).toHaveAttribute('autocomplete', 'street-address');
  await expect(abroad.getByText('as you would write it on an envelope')).toBeVisible();
  await expectNoAxeViolations(page);

  // The country field searches by name, short name and calling code.
  for (const [typed, row] of [['singa', 'Singapore (+65)'], ['GB', 'United Kingdom (+44)'], ['+44', 'United Kingdom (+44)']] as const) {
    await mobile.getByLabel('Country').fill(typed);
    await expect(page.getByRole('option', { name: row })).toBeVisible();
  }
  await expectNoAxeViolations(page);
  await mobile.getByLabel('Country').press('Escape');

  // A number with a country code sets the country and stays as typed.
  await mobile.getByLabel('Phone number').fill('+44 7400 123456');
  await expect(mobile.getByLabel('Country')).toHaveValue('United Kingdom (+44)');
  await expect(mobile.getByLabel('Phone number')).toHaveValue('+44 7400 123456');
  // A change of country keeps the text and checks it again.
  await mobile.getByLabel('Phone number').fill('8123 4567');
  await mobile.getByLabel('Country').fill('United States');
  await mobile.getByLabel('Country').press('Enter');
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(mobile.getByLabel('Phone number')).toHaveValue('8123 4567');
  await expect(mobile.locator('.error')).toHaveText('Enter a number like (201) 555-0123');
  await expect(mobile.locator('.error')).toHaveCSS('color', RED);
  // Each part of an address is marked under its own field, and only the parts that are missing.
  await home.getByLabel('Unit number, optional').fill('#03-45');
  await abroad.getByLabel('Address', { exact: true }).fill('1 Example Lane');
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(home.locator('.error')).toHaveText(['Please fill in this field', 'Please fill in this field']);
  await expect(home.getByLabel('Postal code')).toHaveAttribute('aria-invalid', 'true');
  await expect(home.getByLabel('Unit number, optional')).not.toHaveAttribute('aria-invalid', 'true');
  await expect(abroad.locator('.error')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Thank you' })).toHaveCount(0);
  await expectNoAxeViolations(page);

  await mobile.getByLabel('Country').fill('Malaysia');
  await mobile.getByLabel('Country').press('Enter');
  await mobile.getByLabel('Phone number').fill('012-345 6789');
  await home.getByLabel('Block or house number and street').fill('12 Example Road');
  await home.getByLabel('Postal code').fill('123 456');
  // Another country keeps the street and the postal code, and takes away the unit and the building. Singapore brings them back.
  await home.getByLabel('Country').fill('Malaysia');
  await home.getByLabel('Country').press('Enter');
  await expect(home.getByLabel('Address', { exact: true })).toHaveValue('12 Example Road');
  await expect(home.getByLabel('Postal code, optional')).toHaveValue('123 456');
  await expect(home.getByLabel('Unit number, optional')).toHaveCount(0);
  await home.getByLabel('Country').fill('Singapore');
  await home.getByLabel('Country').press('Enter');
  await expect(home.getByLabel('Unit number, optional')).toHaveValue('#03-45');
  await expect(home.getByLabel('Block or house number and street')).toHaveValue('12 Example Road');
  await abroad.getByLabel('Address', { exact: true }).fill('1 Example Lane\nSampleton');
  await abroad.getByLabel('Postal code, optional').fill('AB1 2CD');
  await expectNoAxeViolations(page);
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByRole('heading', { name: 'Thank you' })).toBeVisible();

  await page.goto(editor);
  await page.getByRole('link', { name: 'Responses' }).click();
  await expect(page.locator('ol.answers > li')).toHaveCount(1);
  expect(await page.locator('ol.answers dd').allTextContents()).toEqual(['+60123456789', '12 Example Road\n#03-45\n123456\nSingapore', '1 Example Lane\nSampleton\nAB1 2CD\nUnited Kingdom']);
  await expect(page.locator('ol.answers a')).toHaveCount(0);
  // The overview counts the answers and never lists a number or an address.
  const overview = page.locator('.overview');
  await expect(overview).toContainText('Mobile');
  await expect(overview).toContainText('1 answer');
  for (const secret of ['+6012', 'Example', '123456', 'AB1']) await expect(overview).not.toContainText(secret);
  await expectNoAxeViolations(page);
}

test('T-PHC-002 T-ADR-002: a phone with a country and addresses that follow their country are built, filled, refused when wrong and read back, with the server', async ({ page }) => {
  await contactJourney(page);
});

test.describe('on a device', () => {
  test.use({ baseURL: DEVICE_URL });

  test('T-PHC-002 T-ADR-002: a phone with a country and addresses that follow their country are built, filled, refused when wrong and read back, without a server', async ({ page }) => {
    await contactJourney(page);
  });
});

test('T-PHC-004: the history says the start country of a phone and of an address in words', async ({ page }) => {
  test.setTimeout(60_000);
  await createForm(page, unique('History form'));
  await addQuestion(page, 'Phone', 'Mobile');
  await addQuestion(page, 'Address', 'Home');
  // The entry after a publish shows what changed since, so the settings are changed after the publish.
  await settled(page);
  await publish(page);
  await openQuestion(page, 'Mobile');
  await openLimits(page);
  await page.getByLabel('Start country').fill('Malay');
  await page.getByLabel('Start country').press('Enter');
  await backToList(page);
  await openQuestion(page, 'Home');
  await openLimits(page);
  await page.getByLabel('Start country').fill('Malay');
  await page.getByLabel('Start country').press('Enter');
  await backToList(page);
  await settled(page);
  await page.getByRole('link', { name: 'History' }).click();
  await expect(page.getByText('Start country of "Mobile" changed from Singapore to Malaysia.')).toBeVisible();
  await expect(page.getByText('Start country of "Home" changed from Singapore to Malaysia.')).toBeVisible();
  await expect(page.getByText(/^Kind of /)).toHaveCount(0);
  await expectNoAxeViolations(page);
});

test('T-PHC-002 T-ADR-002: a phone and an address are filled with the keyboard only, and the parts stand one under the other at 320 px', async ({ page }) => {
  test.setTimeout(90_000);
  const { link } = await contactForm(page);
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto(link);
  // The country code and the number of a phone share one row. Every other field stands under the one before it, and nothing scrolls sideways.
  const boxes = await page.locator('fieldset input:not([type="radio"]), fieldset textarea').evaluateAll((els) => els.map((el) => el.getBoundingClientRect()).map((r) => ({ x: r.x, y: r.y, width: r.width })));
  expect(boxes.length).toBe(10);
  for (const [i, box] of boxes.entries()) {
    expect(box.x, `field ${i} left edge`).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width, `field ${i} right edge`).toBeLessThanOrEqual(320);
    const before = boxes[i - 1];
    if (before && i === 1) {
      expect(box.y, 'the number is beside the country code').toBe(before.y);
      expect(box.x).toBeGreaterThanOrEqual(before.x + before.width);
    } else if (before) expect(box.y, `field ${i} is under field ${i - 1}`).toBeGreaterThan(before.y);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await expectNoAxeViolations(page);

  // Keyboard only: Tab, type, arrows and Enter.
  const keys = page.keyboard;
  await group(page, 'Mobile').getByLabel('Country').focus();
  await keys.press('Control+A');
  await keys.type('singa');
  await keys.press('ArrowDown');
  await keys.press('Enter');
  await expect(group(page, 'Mobile').getByLabel('Country')).toHaveValue('Singapore (+65)');
  await keys.press('Tab');
  await expect(group(page, 'Mobile').getByLabel('Phone number')).toBeFocused();
  await keys.type('8123 4567');
  await keys.press('Tab');
  await expect(group(page, 'Home').getByLabel('Country')).toBeFocused();
  await keys.press('Tab');
  await expect(group(page, 'Home').getByLabel('Block or house number and street')).toBeFocused();
  await keys.type('12 Example Road');
  await keys.press('Tab');
  await keys.press('Tab');
  await keys.press('Tab');
  await expect(group(page, 'Home').getByLabel('Postal code')).toBeFocused();
  await keys.type('123456');
  await keys.press('Tab');
  await expect(group(page, 'Abroad').getByLabel('Country')).toBeFocused();
  await keys.press('Control+A');
  await keys.type('united k');
  await keys.press('ArrowDown');
  await keys.press('Enter');
  await keys.press('Tab');
  await keys.type('1 Example Lane');
  await keys.press('Tab');
  await keys.press('Tab');
  await expect(page.getByRole('button', { name: 'Send' })).toBeFocused();
  await keys.press('Enter');
  await expect(page.getByRole('heading', { name: 'Thank you' })).toBeVisible();
});

test('T-SEC-010: text that looks like code stays text in every part of an address and in a phone, on every screen', async ({ page }) => {
  test.setTimeout(90_000);
  const dialogs: string[] = [];
  page.on('dialog', (dialog) => {
    dialogs.push(dialog.message());
    void dialog.dismiss();
  });
  await createForm(page, unique('Hostile contact'));
  await addQuestion(page, 'Phone', SCRIPT);
  await addQuestion(page, 'Address', IMAGE);
  await settled(page);
  await nothingRan(page, 'editor');
  const editor = page.url();
  const link = await publish(page);
  await page.goto(link);
  await nothingRan(page, 'form page');
  // A phone with text that looks like code is refused, and the hostile label is only text.
  await page.getByLabel('Phone number', { exact: true }).fill(OPERATOR);
  const home = page.getByRole('group', { name: IMAGE });
  await home.getByLabel('Block or house number and street').fill(SCRIPT);
  await home.getByLabel('Unit number, optional').fill(OPERATOR);
  await home.getByLabel('Building name, optional').fill(LINK);
  await home.getByLabel('Postal code').fill(SCRIPT);
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.locator('.field .error').first()).toBeVisible();
  await nothingRan(page, 'form page with mistakes');
  // Hostile text within the most of every part is an answer, stored unchanged and shown only as text.
  await page.getByLabel('Phone number', { exact: true }).fill('');
  await home.getByLabel('Postal code').fill('123456');
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByRole('heading', { name: 'Thank you' })).toBeVisible();
  await page.goto(editor);
  await page.getByRole('link', { name: 'Responses' }).click();
  await expect(page.locator('ol.answers > li')).toHaveCount(1);
  expect(await page.locator('ol.answers dd').allTextContents()).toEqual([`${SCRIPT}\n${OPERATOR}\n${LINK}\n123456\nSingapore`]);
  await nothingRan(page, 'responses');
  await page.goto(editor);
  await page.getByRole('link', { name: 'History' }).click();
  await nothingRan(page, 'history');
  expect(dialogs, 'no dialog opened').toEqual([]);
});

test('T-SEC-011: the server refuses a wrong shape, a very long text and an unknown name in a phone and in every part of an address', async ({ page, request }) => {
  const { link } = await contactForm(page);
  const id = link.split('/').pop() ?? '';
  const refused = (status: number): boolean => status >= 400 && status < 500;
  const send = (values: unknown, n: number) => request.post(`/api/public/forms/${id}/answers`, { data: { id: `answer-${String(n).padStart(8, '0')}-${Math.random().toString(36).slice(2, 8)}`, version: 1, values } });
  const sgPart = { lines: '12 Example Road', postalCode: '123456' };
  const anyPart = { country: 'GB', lines: '1 Example Lane' };
  // The same route takes good answers, so a refusal below is about the shape and not about a wrong address.
  expect((await send({ mobile: '+60123456789', home: sgPart, abroad: anyPart }, 1)).status()).toBe(201);
  // The server takes 60 answers a minute from one address and the other tests send answers too, so each kind of mistake is sent once.
  // The core and server tests send every shape to every part.
  const cases: [string, unknown][] = [
    ['mobile', { $gt: '' }],
    ['mobile', `+6${'1'.repeat(5000)}`],
    ['home', ['a']],
    ['home', { ...sgPart, $where: 'sleep(1000)' }],
    ['home', { ...sgPart, lines: { $gt: '' } }],
    ['home', { ...sgPart, lines: 'x'.repeat(201) }],
    ['home', { ...sgPart, unit: 'x'.repeat(21) }],
    ['home', { ...sgPart, building: 'x'.repeat(101) }],
    ['home', { ...sgPart, postalCode: '1234567' }],
    ['home', { ...sgPart, country: 'SGP' }],
    ['abroad', { ...anyPart, lines: 'x'.repeat(501) }],
    ['abroad', { ...anyPart, postalCode: 'x'.repeat(21) }],
    ['abroad', { ...anyPart, country: 'GBR' }],
  ];
  let n = 1;
  for (const [name, value] of cases) {
    const r = await send({ mobile: '+60123456789', home: sgPart, abroad: anyPart, [name]: value }, ++n);
    expect(refused(r.status()), `${name} ${JSON.stringify(value).slice(0, 60)} gave ${r.status()}`).toBe(true);
    expect(((await r.json()) as { code: string }).code, name).toMatch(/^E_(VALIDATION|BAD_REQUEST)$/);
  }
});
