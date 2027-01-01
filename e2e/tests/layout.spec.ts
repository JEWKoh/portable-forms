import { expect, test, type Page } from '@playwright/test';
import { backToList, addQuestion, createForm, expectNoAxeViolations, openQuestion, publish, unique } from './support';

/** The box of an element, or a failure that names it. */
async function boxOf(locator: ReturnType<Page['locator']>): Promise<{ x: number; y: number; width: number; height: number }> {
  const box = await locator.boundingBox();
  if (!box) throw new Error('The element has no box.');
  return box;
}

async function noSideScroll(page: Page): Promise<void> {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
}

test.describe('at exactly 720 px', () => {
  test.use({ viewport: { width: 720, height: 900 } });

  test('T-LAY-003: the list and the open question are side by side, nothing scrolls sideways and every button is at least 44 px', async ({ page }) => {
    await createForm(page, unique('Lunch order'));
    await addQuestion(page, 'Short text', 'Your name');
    await addQuestion(page, 'Multiple choice', 'Toppings', { options: ['Cheese', 'Ham'] });
    await noSideScroll(page);
    await openQuestion(page, 'Toppings');

    const panel = await boxOf(page.getByRole('region', { name: 'Question details' }));
    const list = await boxOf(page.getByRole('region', { name: 'Questions' }));
    expect(panel.x).toBeGreaterThanOrEqual(list.x + list.width - 1);
    expect(panel.x + panel.width).toBeLessThanOrEqual(720);
    await expect(page.getByRole('button', { name: 'Back to the list' })).toBeHidden();
    await noSideScroll(page);

    const small: string[] = [];
    for (const button of await page.locator('main button:visible, main a.button:visible').all()) {
      const box = await button.boundingBox();
      if (box && (box.width < 43.5 || box.height < 43.5)) small.push(`${(await button.textContent())?.trim() ?? ''} ${Math.round(box.width)}x${Math.round(box.height)}`);
    }
    expect(small).toEqual([]);
    await expectNoAxeViolations(page);

    // The closing date and limit settings fit too.
    await page.getByRole('button', { name: 'Closing and limit' }).click();
    await expect(page.getByLabel('Closing date and time')).toBeVisible();
    await noSideScroll(page);
    await expectNoAxeViolations(page);
  });

  test('T-LAY-003: the published screen with the link and the code fits in 720 px', async ({ page }) => {
    await createForm(page, unique('Lunch order'));
    await addQuestion(page, 'Short text', 'Your name');
    await publish(page);
    await expect(page.locator('section.share svg.qr')).toBeVisible();
    await noSideScroll(page);
    const code = await boxOf(page.locator('section.share svg.qr'));
    expect(code.x + code.width).toBeLessThanOrEqual(720);
  });
});

test.describe('at 719 px', () => {
  test.use({ viewport: { width: 719, height: 900 } });

  test('T-LAY-004: one pixel narrower, the open question covers the screen and Back is shown', async ({ page }) => {
    await createForm(page, unique('Lunch order'));
    await addQuestion(page, 'Short text', 'Your name');
    await openQuestion(page, 'Your name');
    const panel = await boxOf(page.getByRole('region', { name: 'Question details' }));
    expect(panel.x).toBe(0);
    expect(panel.width).toBeGreaterThan(700);
    await expect(page.getByRole('button', { name: 'Back to the list' })).toBeVisible();
    await noSideScroll(page);
  });
});

/** Presses Tab until the focus comes back to the page, and gives a line for every element whose focus ring is missing. */
async function missingRings(page: Page, limit = 60): Promise<string[]> {
  const missing: string[] = [];
  let seen = 0;
  for (let step = 0; step < limit; step++) {
    await page.keyboard.press('Tab');
    const ring = await page.evaluate(() => {
      const el = document.activeElement;
      if (!el || el === document.body) return undefined;
      const style = getComputedStyle(el);
      const tag = `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ''} "${(el.getAttribute('aria-label') ?? el.textContent ?? '').trim().slice(0, 30)}"`;
      return { tag, style: style.outlineStyle, width: parseFloat(style.outlineWidth), color: style.outlineColor };
    });
    if (!ring) break;
    seen += 1;
    if (ring.style === 'none' || ring.width < 2 || ring.color === 'rgba(0, 0, 0, 0)') missing.push(`${ring.tag}: ${ring.style} ${ring.width}px ${ring.color}`);
  }
  expect(seen).toBeGreaterThan(1);
  return missing;
}

test('T-FOC-003: every control the Tab key reaches shows a focus ring of at least 2 px, in the list, in the editor and on the fill page', async ({ page }) => {
  await page.goto('/#/');
  await expect(page.getByRole('heading', { level: 1, name: 'Your forms' })).toBeVisible();
  expect(await missingRings(page)).toEqual([]);

  await createForm(page, unique('Lunch order'));
  await addQuestion(page, 'Short text', 'Your name');
  await addQuestion(page, 'Multiple choice', 'Toppings', { options: ['Cheese', 'Ham'] });
  await openQuestion(page, 'Toppings');
  await page.getByLabel('Question', { exact: true }).focus();
  expect(await missingRings(page)).toEqual([]);

  await backToList(page);
  const link = await publish(page);
  await page.goto(link);
  await expect(page.getByLabel('Your name')).toBeVisible();
  expect(await missingRings(page)).toEqual([]);
});

test('T-LAY-005: short options stand side by side as far as the screen allows, long ones one below the other', async ({ page }) => {
  await createForm(page, unique('Columns'));
  await addQuestion(page, 'Single choice', 'Gender', { options: ['Male', 'Female', 'Unknown'] });
  await addQuestion(page, 'Multiple choice', 'Contact', { options: ['Yes', 'No, and I would like somebody to call me'] });
  const link = await publish(page);
  await page.goto(link);
  await expect(page.getByText('Gender')).toBeVisible();
  const columns = (question: string) =>
    page.locator('fieldset', { hasText: question }).locator('.choice').evaluateAll((all) => new Set(all.map((el) => Math.round(el.getBoundingClientRect().left))).size);
  for (const [width, short] of [[320, 2], [440, 3], [1280, 3]] as const) {
    await page.setViewportSize({ width, height: 800 });
    expect(await columns('Gender'), `${width} px`).toBe(short);
    expect(await columns('Contact'), `${width} px`).toBe(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  }
  await expectNoAxeViolations(page);
});
