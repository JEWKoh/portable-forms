import { expect, test, type Page } from '@playwright/test';
import { DEVICE_URL } from '../urls';
import { addQuestion, backToList, createForm, expectNoAxeViolations, expectTargets44, openLimits, openQuestion, publish, settled, unique } from './support';

/** The red of a mistake (--bad in styles.css). */
const RED = 'rgb(163, 35, 26)';

const SVG = '"><svg onload=window.__ran=1>';
const HOSTILE = ['<script>window.__ran=1</script>', '<img src=x onerror="window.__ran=1">', "javascript:window.__ran=1//'", '{"$gt":""}', "Robert'); DROP TABLE pf_answers;--"] as const;
const [SCRIPT, IMAGE, LINK, OPERATOR, SQL] = HOSTILE;

test.use({ timezoneId: 'Asia/Singapore' });

async function nothingRan(page: Page, where: string): Promise<void> {
  expect(await page.evaluate(() => (window as unknown as { __ran?: number }).__ran), where).toBeUndefined();
  expect(await page.evaluate(() => document.querySelectorAll('img[src="x"], [onerror], [onload], a[href^="javascript:"], a[href^="data:"], body script').length), where).toBe(0);
}

/** A form with one question of each of the other inputs. Gives the link to fill it and the address of the editor. */
async function moreForm(page: Page): Promise<{ link: string; editor: string }> {
  await createForm(page, unique('More inputs'));
  await addQuestion(page, 'Slider', 'Volume');
  await openQuestion(page, 'Volume');
  await openLimits(page);
  await page.getByLabel('Largest number').fill('10');
  await page.getByLabel('Step', { exact: true }).fill('2');
  await expect(page.locator('.limits .error')).toHaveCount(0);
  await expectNoAxeViolations(page);
  await backToList(page);
  await addQuestion(page, 'Range slider', 'Budget');
  await openQuestion(page, 'Budget');
  await openLimits(page);
  await page.getByLabel('Step', { exact: true }).fill('5');
  await backToList(page);
  await addQuestion(page, 'Date', 'Birthday');
  await openQuestion(page, 'Birthday');
  await openLimits(page);
  await page.getByLabel('Earliest day', { exact: true }).fill('2020-01-01');
  await page.getByLabel('Latest day', { exact: true }).fill('2030-12-31');
  await page.getByLabel('Latest day', { exact: true }).fill('2019-01-01');
  await expect(page.getByText('The earliest cannot be after the latest.')).toBeVisible();
  await expectNoAxeViolations(page);
  await page.getByLabel('Latest day', { exact: true }).fill('2030-12-31');
  await backToList(page);
  await addQuestion(page, 'Date range', 'Holiday');
  await addQuestion(page, 'Time', 'Alarm');
  await openQuestion(page, 'Alarm');
  await openLimits(page);
  await page.getByLabel('Earliest time').fill('06:00');
  await page.getByLabel('Latest time').fill('22:00');
  await backToList(page);
  await addQuestion(page, 'Date and time', 'Meeting');
  await addQuestion(page, 'Ranking', 'Drinks', { options: ['Tea', 'Coffee', 'Water'] });
  await openQuestion(page, 'Drinks');
  await expectNoAxeViolations(page);
  await backToList(page);
  await settled(page);
  const editor = page.url();
  return { link: await publish(page), editor };
}

const field = (page: Page, label: string) => page.locator('.field', { has: page.getByText(label, { exact: true }) });
const mistake = (page: Page, label: string) => field(page, label).locator('.error');
const order = (page: Page) => page.locator('ol.ranking > li .rank-text');

async function journey(page: Page): Promise<void> {
  test.setTimeout(120_000);
  const { link, editor } = await moreForm(page);
  await page.goto(link);

  // The slider and the range slider start empty. Not answered never looks like an answer.
  await expect(page.getByLabel('Volume', { exact: true })).toHaveValue('');
  await expect(page.getByRole('slider', { name: 'Volume slider' })).toHaveAttribute('data-empty', 'true');
  await expect(page.getByLabel('Lower value', { exact: true })).toHaveValue('');
  await expect(page.getByLabel('Upper value', { exact: true })).toHaveValue('');
  await expect(field(page, 'Volume').locator('.hint')).toHaveText('Between 0 and 10, in steps of 2');
  await expect(page.locator('ol.ranking')).toHaveClass(/unranked/);
  await expectNoAxeViolations(page);

  // Wrong values stand in red under their field, and nothing is sent.
  await page.getByLabel('Volume', { exact: true }).fill('5');
  await page.getByLabel('Lower value', { exact: true }).fill('40');
  await page.getByLabel('Upper value', { exact: true }).fill('10');
  await page.getByLabel('Birthday', { exact: true }).fill('2023-02-29');
  await page.getByLabel('Start', { exact: true }).fill('2024-03-05');
  await page.getByLabel('End', { exact: true }).fill('2024-03-01');
  await page.getByLabel('Alarm', { exact: true }).fill('23:30');
  await page.getByLabel('Day', { exact: true }).fill('2024-02-29');
  await page.getByRole('button', { name: 'Send' }).click();
  for (const [label, words] of [
    ['Volume', /step of 2/],
    ['Budget', /lower value cannot be above/i],
    ['Birthday', /real day as YYYY-MM-DD/],
    ['Holiday', /end cannot be before the start/i],
    ['Alarm', /between 06:00 and 22:00/i],
    ['Meeting', /day and a time with its time zone/],
  ] as const) {
    await expect(mistake(page, label)).toHaveText(words);
    await expect(mistake(page, label)).toHaveCSS('color', RED);
  }
  await expect(page.getByRole('heading', { name: 'Thank you' })).toHaveCount(0);
  await expectNoAxeViolations(page);

  // The slider: a number typed moves it, and the keys of the slider set a value too.
  await page.getByLabel('Volume', { exact: true }).fill('6');
  await expect(page.getByRole('slider', { name: 'Volume slider' })).toHaveValue('6');
  await expect(page.getByRole('slider', { name: 'Volume slider' })).not.toHaveAttribute('data-empty', 'true');
  const lower = page.getByRole('slider', { name: 'Lower value slider' });
  await page.getByLabel('Lower value', { exact: true }).fill('');
  await page.getByLabel('Upper value', { exact: true }).fill('40');
  await lower.focus();
  await lower.press('ArrowRight');
  await lower.press('ArrowRight');
  await expect(page.getByLabel('Lower value', { exact: true })).toHaveValue('10');

  // The date: typed, or picked from the calendar, and it is one answer. The keyboard works in the calendar.
  await page.getByLabel('Birthday', { exact: true }).fill('2024-02-10');
  const openBirthday = page.getByRole('button', { name: 'Open the calendar for "Birthday"' });
  await openBirthday.click();
  const calendar = page.getByRole('group', { name: 'Calendar' });
  await expect(calendar.locator('.calendar-title')).toHaveText('February 2024');
  await expect(calendar.getByRole('button', { name: '10 February 2024' })).toBeFocused();
  await expectNoAxeViolations(page);
  await expectTargets44(calendar.locator('button'));
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowRight');
  await expect(calendar.getByRole('button', { name: '25 February 2024' })).toBeFocused();
  await page.keyboard.press('PageDown');
  await expect(calendar.locator('.calendar-title')).toHaveText('March 2024');
  await page.keyboard.press('Escape');
  await expect(calendar).toHaveCount(0);
  await expect(openBirthday).toBeFocused();
  await openBirthday.click();
  await calendar.getByRole('button', { name: '10 February 2024' }).click();
  await page.getByLabel('Birthday', { exact: true }).fill('2024-02-29');
  await openBirthday.click();
  await expect(calendar.getByRole('button', { name: '29 February 2024' })).toHaveAttribute('aria-pressed', 'true');
  await calendar.getByRole('button', { name: '28 February 2024' }).click();
  await expect(page.getByLabel('Birthday', { exact: true })).toHaveValue('2024-02-28');
  await page.getByLabel('Birthday', { exact: true }).fill('2024-02-29');

  await page.getByLabel('Start', { exact: true }).fill('2024-03-01');
  await page.getByLabel('End', { exact: true }).fill('2024-03-05');
  await page.getByLabel('Alarm', { exact: true }).fill('09:30');
  await page.getByLabel('Day', { exact: true }).fill('2024-02-29');
  await page.getByLabel('Time', { exact: true }).fill('10:30');
  await expect(page.locator('.zone')).toHaveText('Time zone: UTC+08:00');

  // The ranking: buttons, the keyboard and dragging give the same kind of answer.
  await expectTargets44(page.locator('.rank-buttons button:not([disabled])'));
  await page.getByRole('button', { name: 'Move "Water" up' }).click();
  await expect(page.getByRole('button', { name: 'Move "Water" up' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(order(page)).toHaveText(['Water', 'Tea', 'Coffee']);
  await expect(page.locator('.rank-live')).toHaveText('Water is now number 1 of 3.');
  await page.locator('ol.ranking > li', { hasText: 'Coffee' }).dragTo(page.locator('ol.ranking > li', { hasText: 'Water' }));
  await expect(order(page)).toHaveText(['Coffee', 'Water', 'Tea']);
  await expect(page.locator('ol.ranking')).not.toHaveClass(/unranked/);
  await expectNoAxeViolations(page);

  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByRole('heading', { name: 'Thank you' })).toBeVisible();

  await page.goto(editor);
  await page.getByRole('link', { name: 'Responses' }).click();
  await expect(page.locator('ol.answers > li')).toHaveCount(1);
  expect(await page.locator('ol.answers dd').allTextContents()).toEqual(['6', '10 to 40', '2024-02-29', '2024-03-01 to 2024-03-05', '09:30', '2024-02-29 10:30 +08:00', 'Coffee, Water, Tea']);
  // The overview is above the list, one item per question.
  const overview = page.locator('section.overview');
  await expect(overview.getByRole('heading', { level: 2, name: 'Overview' })).toBeVisible();
  await expect(overview.locator('.overview-item h3')).toHaveText(['Volume', 'Budget', 'Birthday', 'Holiday', 'Alarm', 'Meeting', 'Drinks']);
  await expect(overview.locator('.overview-item', { has: page.getByRole('heading', { name: 'Volume' }) })).toContainText('Smallest 6, Largest 6, Mean 6');
  await expect(overview.locator('.overview-item', { has: page.getByRole('heading', { name: 'Birthday' }) })).toContainText('1 answer');
  await expectNoAxeViolations(page);
}

test('T-SLD-001 T-RSL-001 T-DAT-001 T-DRA-001 T-TIM-001 T-DTM-001 T-RNK-001 T-OVW-001: each of the other inputs is built, filled, refused when wrong and read back, with the server', async ({ page }) => {
  await journey(page);
});

test.describe('on a device', () => {
  test.use({ baseURL: DEVICE_URL });

  test('T-SLD-001 T-RSL-001 T-DAT-001 T-DRA-001 T-TIM-001 T-DTM-001 T-RNK-001 T-OVW-001: each of the other inputs is built, filled, refused when wrong and read back, without a server', async ({ page }) => {
    await journey(page);
  });
});

test('T-RNK-001: a ranking can be set with the keyboard alone, and untouched it is no answer', async ({ page }) => {
  await createForm(page, unique('Ranking form'));
  await addQuestion(page, 'Ranking', 'Drinks', { options: ['Tea', 'Coffee', 'Water'] });
  await settled(page);
  const link = await publish(page);
  await page.goto(link);
  await expect(page.getByText('Not ranked yet')).toBeVisible();
  await page.getByRole('button', { name: 'Move "Tea" down' }).focus();
  await page.keyboard.press('Space');
  await page.keyboard.press('Space');
  await expect(order(page)).toHaveText(['Coffee', 'Water', 'Tea']);
  await expect(page.getByRole('button', { name: 'Move "Tea" up' })).toBeFocused();
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByRole('heading', { name: 'Thank you' })).toBeVisible();
});

test('T-DAT-001: the calendar and the typed date can both be used with the keyboard alone', async ({ page }) => {
  await createForm(page, unique('Date form'));
  await addQuestion(page, 'Date', 'Day of the visit');
  await settled(page);
  const link = await publish(page);
  await page.goto(link);
  await page.getByLabel('Day of the visit', { exact: true }).pressSequentially('2024-02-29');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Open the calendar for "Day of the visit"' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: '29 February 2024' })).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('Enter');
  await expect(page.getByLabel('Day of the visit', { exact: true })).toHaveValue('2024-02-28');
  await expect(page.getByRole('group', { name: 'Calendar' })).toHaveCount(0);
});

test('T-SEC-011: the server refuses a wrong shape for each of the other inputs', async ({ page, request }) => {
  const { link } = await moreForm(page);
  const id = link.split('/').pop() ?? '';
  const refused = (status: number): boolean => status >= 400 && status < 500;
  const send = (values: unknown, n: number) => request.post(`/api/public/forms/${id}/answers`, { data: { id: `answer-${String(n).padStart(8, '0')}-${Math.random().toString(36).slice(2, 8)}`, version: 1, values } });
  expect((await send({ volume: '4' }, 1)).status()).toBe(201);
  // The server takes 60 answers a minute from one address, and the other tests send answers too. So one wrong shape for each input.
  let n = 1;
  for (const [name, value] of [
    ['volume', { $gt: '' }],
    ['budget', '10'],
    ['birthday', ['2024-02-29']],
    ['holiday', [{ $ne: null }, '2024-03-01']],
    ['alarm', 5],
    ['meeting', null],
    ['drinks', { __proto__: 'x' }],
  ] as const) {
    const r = await send({ [name]: value }, ++n);
    expect(refused(r.status()), `${name} ${JSON.stringify(value)} gave ${r.status()}`).toBe(true);
    expect(((await r.json()) as { code: string }).code, name).toMatch(/^E_(VALIDATION|BAD_REQUEST)$/);
  }
});

test('T-SEC-010: text that looks like code stays text in every other input and on every screen', async ({ page }) => {
  test.setTimeout(90_000);
  const dialogs: string[] = [];
  page.on('dialog', (dialog) => {
    dialogs.push(dialog.message());
    void dialog.dismiss();
  });
  await createForm(page, unique('Hostile more inputs'));
  await addQuestion(page, 'Slider', SCRIPT);
  await addQuestion(page, 'Date', IMAGE);
  await openQuestion(page, IMAGE);
  await openLimits(page);
  await page.getByLabel('Earliest day', { exact: true }).fill(LINK);
  await expect(page.locator('.limits .error')).toHaveText('The earliest must be a real day like 2024-02-29.');
  await nothingRan(page, 'editor limits');
  // A refused limit keeps the question open (F-QST-09). The refused number is not saved, so a reload shows the list.
  await settled(page);
  await page.reload();
  await addQuestion(page, 'Time', OPERATOR);
  await addQuestion(page, 'Date and time', SVG);
  await addQuestion(page, 'Ranking', SQL, { options: [SCRIPT, IMAGE] });
  await settled(page);
  await nothingRan(page, 'editor');
  const editor = page.url();
  const link = await publish(page);
  await page.goto(link);
  await nothingRan(page, 'form page');
  await expect(page.locator('ol.ranking .rank-text')).toHaveText([SCRIPT, IMAGE]);
  // Text that looks like code is refused by the rule of each input, and is never run.
  await page.getByLabel(SCRIPT, { exact: true }).fill(OPERATOR);
  await page.getByLabel(IMAGE, { exact: true }).fill(LINK);
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.locator('.field .error').first()).toBeVisible();
  await nothingRan(page, 'form page with mistakes');
  // A ranking with hostile options is sent and shown as text in the list and in the overview.
  await page.getByLabel(SCRIPT, { exact: true }).fill('');
  await page.getByLabel(IMAGE, { exact: true }).fill('');
  await page.getByRole('button', { name: `Move "${SCRIPT}" down` }).click();
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByRole('heading', { name: 'Thank you' })).toBeVisible();
  await nothingRan(page, 'thank you');
  await page.goto(editor);
  await page.getByRole('link', { name: 'Responses' }).click();
  await expect(page.locator('ol.answers dd')).toHaveText([`${IMAGE}, ${SCRIPT}`]);
  await expect(page.locator('section.overview')).toContainText(SQL);
  await nothingRan(page, 'responses');
  await page.goto(editor);
  await page.getByRole('link', { name: 'History' }).click();
  await nothingRan(page, 'history');
  expect(dialogs, 'no dialog opened').toEqual([]);
});

test('T-ADD-004: the seven new rows have a picture, a name and a line, and the Limits of each pass axe', async ({ page }) => {
  await createForm(page, unique('Rows form'));
  await page.getByRole('button', { name: 'Add question' }).click();
  const group = page.getByRole('group', { name: 'Kinds of question' });
  for (const name of ['Slider', 'Range slider', 'Date', 'Date range', 'Time', 'Date and time', 'Ranking']) {
    const row = group.locator('button.kind-row', { has: page.locator('.kind-name', { hasText: new RegExp(`^${name}$`) }) });
    await expect(row.locator('svg[aria-hidden="true"]')).toBeVisible();
    await expect(row.locator('.kind-help')).not.toBeEmpty();
  }
  await expectNoAxeViolations(page);
  await page.getByRole('button', { name: 'Add question' }).click();
  await expect(group).toHaveCount(0);
  await addQuestion(page, 'Date and time', 'Start of the meeting');
  await openQuestion(page, 'Start of the meeting');
  await openLimits(page);
  await page.getByLabel('Earliest moment').fill('2024-01-01T09:00');
  await expect(page.locator('.limits .error')).toHaveText('The earliest must be a moment like 2024-02-29T10:30+08:00.');
  await expectNoAxeViolations(page);
});

test('T-TYP-007: a slider that becomes a number says that the step goes, and a date can become date and time', async ({ page }) => {
  await createForm(page, unique('Type form'));
  await addQuestion(page, 'Slider', 'Volume');
  await openQuestion(page, 'Volume');
  await openLimits(page);
  await page.getByLabel('Step', { exact: true }).fill('5');
  await page.getByRole('button', { name: 'Change type' }).click();
  const dialog = page.getByRole('dialog', { name: 'Change type' });
  await dialog.getByLabel('New type').selectOption({ label: 'Number' });
  await expect(dialog).toContainText('Going from "Slider" to "Number" removes the step (5).');
  await expectNoAxeViolations(page);
  await dialog.getByRole('button', { name: 'Change type' }).click();
  await expect(page.locator('section.panel .tag')).toHaveText('Number');
  await backToList(page);
  await addQuestion(page, 'Date', 'Day');
  await openQuestion(page, 'Day');
  await page.getByRole('button', { name: 'Change type' }).click();
  await expect(page.getByRole('dialog', { name: 'Change type' }).getByLabel('New type')).toHaveText('Date and time');
});
