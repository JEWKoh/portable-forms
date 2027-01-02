import { expect, test } from '@playwright/test';
import { addQuestion, createForm, expectNoAxeViolations, publish, unique } from './support';

test('T-LOK-001: a phone is one row, and the open country search takes the whole row until a country is chosen', async ({ page }) => {
  await createForm(page, unique('Phone row'));
  await addQuestion(page, 'Phone', 'Mobile');
  await page.goto(await publish(page));
  const country = page.getByRole('combobox', { name: 'Country' });
  const number = page.getByLabel('Phone number');
  const width = async (): Promise<number> => (await country.boundingBox())?.width ?? 0;
  const row = (await page.locator('.phone-row').boundingBox())?.width ?? 0;
  expect(await width()).toBeLessThan(row / 2);
  await expect(page.locator('.dropdown-short')).toHaveText('+65');
  await country.click();
  expect(await width()).toBeCloseTo(row, 0);
  await country.fill('malaysia');
  await expectNoAxeViolations(page);
  await page.getByRole('option', { name: 'Malaysia (+60)' }).click();
  expect(await width()).toBeLessThan(row / 2);
  await number.click();
  await expect(number).toBeFocused();
  await expect(page.locator('.dropdown-short')).toHaveText('+60');
});

test('T-LOK-002: the calendar lies over the page, moves nothing, and closes on a press outside it', async ({ page }) => {
  await createForm(page, unique('Calendar over'));
  await addQuestion(page, 'Date', 'Birthday');
  await addQuestion(page, 'Short text', 'Name');
  await page.goto(await publish(page));
  const top = async (): Promise<number | undefined> => (await page.getByLabel('Name').boundingBox())?.y;
  const before = await top();
  await page.getByRole('button', { name: /Open the calendar/ }).click();
  const calendar = page.getByRole('group', { name: 'Calendar' });
  await expect(calendar).toBeVisible();
  expect(await top()).toBe(before);
  await calendar.getByRole('button', { name: 'Next month' }).click();
  await expect(calendar).toBeVisible();
  await page.locator('h1').click();
  await expect(calendar).toHaveCount(0);
});

test('T-LOK-003: a mistake is one line of 5 to 12 words, on the right under its field, on a phone of 390 px', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await createForm(page, unique('Short mistakes'));
  for (const [kind, label] of [['Email', 'Email'], ['Web address', 'Website'], ['Number', 'Weight'], ['Date', 'Birthday'], ['Date range', 'Holiday'], ['Phone', 'Mobile']] as const) await addQuestion(page, kind, label);
  await page.goto(await publish(page));
  for (const label of ['Email', 'Website', 'Weight', 'Birthday', 'Start', 'Phone number']) await page.getByLabel(label, { exact: true }).fill('x');
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.locator('.field .error')).toHaveCount(6);
  for (const mistake of await page.locator('.field .error').all()) {
    const text = (await mistake.textContent()) ?? '';
    const words = text.split(' ').length;
    expect(words, text).toBeGreaterThanOrEqual(5);
    expect(words, text).toBeLessThanOrEqual(12);
    expect((await mistake.boundingBox())?.height, text).toBeLessThan(30);
    await expect(mistake).toHaveCSS('text-align', 'right');
  }
  await expectNoAxeViolations(page);
});

test('T-LOK-004: long options stand one under the other with 8 px between the cards', async ({ page }) => {
  await createForm(page, unique('Long options'));
  await addQuestion(page, 'Single choice', 'How did you hear about us?', { options: ['From a friend or somebody in the family', 'I saw it online', 'I walked past and came in'] });
  await page.goto(await publish(page));
  const cards = await page.locator('.choice').evaluateAll((all) => all.map((el) => el.getBoundingClientRect()).map((r) => ({ top: r.top, bottom: r.bottom })));
  expect(cards).toHaveLength(3);
  for (const [i, card] of cards.entries()) if (i > 0) expect(card.top - (cards[i - 1]?.bottom ?? 0)).toBeCloseTo(8, 0);
});
