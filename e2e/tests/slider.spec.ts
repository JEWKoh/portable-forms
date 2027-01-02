import { expect, test, type Locator, type Page } from '@playwright/test';
import { addQuestion, backToList, createForm, expectNoAxeViolations, expectTargets44, kindButton, openQuestion, publish, unique } from './support';

const HALF = 14;

/** The x of a number on the line, and the middle of the line. */
async function spot(track: Locator, share: number): Promise<{ x: number; y: number }> {
  const box = await track.boundingBox();
  if (!box) throw new Error('The slider has no box.');
  return { x: box.x + HALF + (box.width - 2 * HALF) * share, y: box.y + box.height / 2 };
}

async function sliders(page: Page): Promise<void> {
  await createForm(page, unique('Sliders'));
  await addQuestion(page, 'Slider', 'Volume');
  await addQuestion(page, 'Range slider', 'Fee');
  await openQuestion(page, 'Fee');
  // The settings are open. Nobody has to look for them.
  await page.getByLabel('Smallest number').fill('10');
  await page.getByLabel('Largest number').fill('60');
  await page.getByLabel('Step', { exact: true }).fill('5');
  await expect(page.locator('.limits .error')).toHaveCount(0);
  await expectNoAxeViolations(page);
  await backToList(page);
  await page.goto(await publish(page));
  await expect(page.locator('.scale-range[data-empty]')).toHaveCount(3);
}

const low = (page: Page) => page.getByLabel('From', { exact: true });
const high = (page: Page) => page.getByLabel('To', { exact: true });
const fee = (page: Page) => page.locator('.field', { hasText: 'Fee' }).locator('.track');
const volume = (page: Page) => page.locator('.field', { hasText: 'Volume' }).locator('.track');

test('T-RSL-002: one line with two thumbs is pressed and dragged with the mouse, in the steps of the designer', async ({ page }) => {
  await sliders(page);
  await expect(fee(page)).toHaveCount(1);
  const to = async (from: number, ...shares: number[]): Promise<void> => {
    await fee(page).scrollIntoViewIfNeeded();
    const a = await spot(fee(page), from);
    await page.mouse.move(a.x, a.y);
    await page.mouse.down();
    for (const s of shares) {
      const b = await spot(fee(page), s);
      await page.mouse.move(b.x, b.y, { steps: 4 });
    }
    await page.mouse.up();
  };
  // The first movement gives a whole answer: the other thumb stays where it stands.
  await to(0, 0.21);
  await expect(low(page)).toHaveValue('20');
  await expect(high(page)).toHaveValue('60');
  await to(1, 0.6);
  await expect(high(page)).toHaveValue('40');
  // A thumb stops at the other one, and two thumbs on one number come apart to both sides.
  await to(0.2, 0.9);
  await expect(low(page)).toHaveValue('40');
  await to(0.6, 0.8);
  await expect(high(page)).toHaveValue('50');
  await to(0.8, 0.6);
  await expect(high(page)).toHaveValue('40');
  await to(0.6, 0.4);
  await expect(low(page)).toHaveValue('30');
  await expect(high(page)).toHaveValue('40');
  // The keys of the browser's slider still work, and Clear makes it empty again.
  await page.getByRole('slider', { name: 'Upper value slider' }).press('ArrowRight');
  await expect(high(page)).toHaveValue('45');
  await expectNoAxeViolations(page);
  await page.getByRole('button', { name: 'Clear the answer to "Fee"' }).click();
  await expect(low(page)).toHaveValue('');
  await expect(high(page)).toHaveValue('');
  await expect(page.locator('.scale-range[data-empty]')).toHaveCount(3);
});

test.describe('with a finger', () => {
  test.skip(({ browserName }) => browserName !== 'chromium', 'only Chromium can send real touch events to a page');
  test.use({ viewport: { width: 390, height: 664 }, hasTouch: true });

  test('T-SLD-002: a finger slides and taps, and a finger that scrolls the page sets nothing', async ({ page }) => {
    await sliders(page);
    const cdp = await page.context().newCDPSession(page);
    const finger = (type: 'touchStart' | 'touchMove' | 'touchEnd', at?: { x: number; y: number }) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: at ? [at] : [] });
    const box = page.getByLabel('Volume', { exact: true });
    // Scroll first, while nothing is answered.
    const start = await spot(volume(page), 0.5);
    await finger('touchStart', start);
    for (let i = 1; i <= 8; i += 1) await finger('touchMove', { x: start.x + i, y: start.y - i * 15 });
    await finger('touchEnd');
    await expect(box).toHaveValue('');
    await volume(page).scrollIntoViewIfNeeded();
    // The thumb is taken at its end and pulled.
    const zero = await spot(volume(page), 0);
    const seventy = await spot(volume(page), 0.7);
    await finger('touchStart', zero);
    for (let i = 1; i <= 10; i += 1) await finger('touchMove', { x: zero.x + ((seventy.x - zero.x) * i) / 10, y: zero.y });
    await expect(box).toHaveValue('70');
    await finger('touchEnd');
    await expect(box).toHaveValue('70');
    // A tap anywhere on the line moves the thumb there.
    const thirty = await spot(volume(page), 0.3);
    await finger('touchStart', thirty);
    await finger('touchEnd');
    await expect(box).toHaveValue('30');
  });
});

test('T-RSL-003: the numbers travel with the thumbs, long ones are short until they are typed into, and two never cover each other', async ({ page }) => {
  await createForm(page, unique('Travelling numbers'));
  await addQuestion(page, 'Range slider', 'Salary');
  await openQuestion(page, 'Salary');
  await page.getByLabel('Largest number').fill('2000000');
  await page.getByLabel('Step', { exact: true }).fill('1000');
  await backToList(page);
  await page.goto(await publish(page));
  await page.setViewportSize({ width: 320, height: 800 });
  const field = page.locator('.field', { hasText: 'Salary' });
  const middle = async (l: Locator): Promise<number> => {
    const b = await l.boundingBox();
    if (!b) throw new Error('No box.');
    return b.x + b.width / 2;
  };
  const height = (): Promise<number> => page.locator('form').evaluate((e) => Math.round(e.getBoundingClientRect().height));
  const empty = await height();
  await low(page).fill('500000');
  await high(page).fill('1500000');
  await page.locator('h1').click();
  await expect(field.locator('.bubble-short')).toHaveText(['500K', '1.5M']);
  await expect(high(page)).toHaveValue('1500000');
  expect(Math.abs((await middle(field.locator('.bubble').nth(0))) - (await spot(field.locator('.track'), 0.25)).x)).toBeLessThan(2);
  expect(Math.abs((await middle(field.locator('.bubble').nth(1))) - (await spot(field.locator('.track'), 0.75)).x)).toBeLessThan(2);
  // Both at each end and in the middle, also while one is open for typing: side by side and inside the line.
  for (const [a, b] of [['0', '0'], ['990000', '1000000'], ['2000000', '2000000']] as const) {
    await low(page).fill(a);
    await high(page).fill(b);
    const one = await field.locator('.bubble').nth(0).boundingBox();
    const two = await field.locator('.bubble').nth(1).boundingBox();
    const line = await field.locator('.track').boundingBox();
    if (!one || !two || !line) throw new Error('No box.');
    expect(one.x + one.width, `${a} and ${b}`).toBeLessThanOrEqual(two.x);
    expect(one.x).toBeGreaterThanOrEqual(line.x - 1);
    expect(two.x + two.width).toBeLessThanOrEqual(line.x + line.width + 1);
  }
  expect(await height()).toBe(empty);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await expectTargets44(page.getByRole('button', { name: /^Clear the answer/ }));
  await expectNoAxeViolations(page);
});

test('T-QST-023: nothing under a field moves when it is empty, left, wrong, typed into or cleared', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await createForm(page, unique('Steady'));
  await page.getByRole('button', { name: 'Add question' }).click();
  await kindButton(page, 'Single choice').click();
  const places = (): Promise<number[]> => page.evaluate(() => {
      const top = document.querySelector('.panel h2')?.getBoundingClientRect().top ?? 0;
      return [...document.querySelectorAll('.panel input, .panel button, .panel select')].map((e) => Math.round(e.getBoundingClientRect().top - top));
    });
  const before = await places();
  for (const name of ['Question', 'Option 1', 'Option 2']) {
    const field = page.getByLabel(name, { exact: true });
    await field.focus();
    await field.blur();
    await expect(field).toHaveAttribute('aria-invalid', 'true');
    expect(await places(), `${name} left empty`).toEqual(before);
    await field.pressSequentially('Abc');
    await expect(field).not.toHaveAttribute('aria-invalid', 'true');
    expect(await places(), `${name} typed`).toEqual(before);
    await field.fill('');
    expect(await places(), `${name} cleared`).toEqual(before);
    await field.fill('Abc');
  }
});

test.describe('not answered is not 0', () => {
  const open = async (page: Page): Promise<void> => {
    await page.goto(await publish(page));
    await page.setViewportSize({ width: 320, height: 800 });
  };
  const circle = async (page: Page, track: Locator, share: number): Promise<void> => {
    const at = await spot(track, share);
    await page.mouse.click(at.x, at.y);
  };

  test('T-SLD-004: an unanswered slider shows a dash and says how to answer 0, and one press or one key answers 0', async ({ page }) => {
    await createForm(page, unique('Zero'));
    await addQuestion(page, 'Slider', 'Coffees');
    const editor = page.url();
    await open(page);
    const field = page.locator('.field', { hasText: 'Coffees' });
    const track = field.locator('.track');
    const box = page.getByLabel('Coffees', { exact: true });
    const thumb = page.getByRole('slider', { name: 'Coffees slider' });
    const height = (): Promise<number> => page.locator('form').evaluate((e) => Math.round(e.getBoundingClientRect().height));
    await expect(field.locator('.bubble-short')).toHaveText('–');
    await expect(field.locator('.scale-tip')).toContainText('Tap the circle for 0');
    await expect(thumb).toHaveAttribute('aria-valuetext', 'Not answered');
    await expectNoAxeViolations(page);
    const empty = await height();

    await circle(page, track, 0);
    await expect(box).toHaveValue('0');
    await expect(field.locator('.bubble-short')).toHaveText('0');
    await expect(field.locator('.scale-tip')).toHaveCount(0);
    expect(await height()).toBe(empty);

    for (const key of ['Space', 'Home', 'ArrowLeft']) {
      await page.getByRole('button', { name: 'Clear the answer to "Coffees"' }).click();
      await expect(field.locator('.bubble-short')).toHaveText('–');
      await thumb.press(key);
      await expect(box, key).toHaveValue('0');
    }
    await page.getByRole('button', { name: 'Send' }).click();
    await expect(page.getByRole('heading', { name: 'Thank you' })).toBeVisible();
    await page.goto(editor);
    await page.getByRole('link', { name: 'Responses' }).click();
    await expect(page.locator('ol.answers dd')).toHaveText(['0']);
  });

  test('T-RSL-004: an unanswered range slider shows two dashes and says what a press gives, and one press or one key answers 0 to 100', async ({ page }) => {
    await createForm(page, unique('Zero range'));
    await addQuestion(page, 'Range slider', 'Price');
    await open(page);
    const field = page.locator('.field', { hasText: 'Price' });
    const clear = page.getByRole('button', { name: 'Clear the answer to "Price"' });
    const whole = async (why: string): Promise<void> => {
      await expect(low(page), why).toHaveValue('0');
      await expect(high(page), why).toHaveValue('100');
      await expect(field.locator('.bubble-short')).toHaveText(['0', '100']);
      await expect(field.locator('.scale-tip')).toHaveCount(0);
    };
    await expect(field.locator('.bubble-short')).toHaveText(['–', '–']);
    await expect(field.locator('.scale-tip')).toContainText('Tap a circle for 0 to 100');
    await expectNoAxeViolations(page);
    for (const share of [0, 1]) {
      await circle(page, field.locator('.track'), share);
      await whole(`a press at ${share}`);
      await clear.click();
    }
    for (const [name, key] of [['Lower value slider', 'Space'], ['Lower value slider', 'Home'], ['Upper value slider', 'End'], ['Upper value slider', 'ArrowRight']] as const) {
      await page.getByRole('slider', { name }).press(key);
      await whole(`${name} ${key}`);
      await clear.click();
    }
    // One of two is not an answer yet, and it says so.
    await low(page).fill('5');
    await expect(field.locator('.bubble-short')).toHaveText(['5', '–']);
    await expect(field.locator('.scale-tip')).toContainText('Tap the other circle');
  });

  test('T-SLD-005: both ends of a slider and of a range slider can be read by everybody, before and after an answer', async ({ page }) => {
    await createForm(page, unique('Ends'));
    await addQuestion(page, 'Slider', 'Coffees');
    await openQuestion(page, 'Coffees');
    await page.getByLabel('Smallest number').fill('-5');
    await page.getByLabel('Largest number').fill('40');
    await backToList(page);
    await addQuestion(page, 'Range slider', 'Salary');
    await openQuestion(page, 'Salary');
    await page.getByLabel('Largest number').fill('2000000');
    await page.getByLabel('Step', { exact: true }).fill('1000');
    await backToList(page);
    await open(page);
    const ends = async (): Promise<void> => {
      for (const [label, texts] of [['Coffees', ['-5', '40']], ['Salary', ['0', '2M']]] as const) {
        const field = page.locator('.field', { hasText: label });
        await expect(field.locator('.scale-end')).toHaveText([...texts]);
        const line = await field.locator('.track').boundingBox();
        const first = await field.locator('.scale-end').first().boundingBox();
        const last = await field.locator('.scale-end').last().boundingBox();
        if (!line || !first || !last) throw new Error('No box.');
        expect(first.x).toBeGreaterThanOrEqual(line.x);
        expect(last.x + last.width).toBeLessThanOrEqual(line.x + line.width + 1);
        expect(first.y).toBeGreaterThan(line.y + HALF);
      }
    };
    await ends();
    await page.getByLabel('Coffees', { exact: true }).fill('10');
    await low(page).fill('500000');
    await high(page).fill('1500000');
    await ends();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  });
});
