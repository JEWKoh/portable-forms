import { expect, test, type Page } from '@playwright/test';
import { addQuestion, createForm, expectNoAxeViolations, rowLabels, settled, unique } from './support';

/** A form with the questions A, B and C in that order. */
async function threeQuestions(page: Page): Promise<void> {
  await createForm(page, unique('Lunch order'));
  for (const label of ['A', 'B', 'C']) await addQuestion(page, 'Short text', label);
  await expect(rowLabels(page)).toHaveText(['A', 'B', 'C']);
  await settled(page);
}

/** The row of one question, found by its exact label. */
const rowOf = (page: Page, label: string) => page.locator('li[data-row]').filter({ has: page.locator('.row-label', { hasText: new RegExp(`^${label}$`) }) });

const moveButton = (page: Page, label: string) => page.getByRole('button', { name: `Move "${label}" to another place`, exact: true });

test('T-MOV-007: a question is picked up and placed with the keyboard, and Escape puts it down again', async ({ page }) => {
  await threeQuestions(page);
  const places = page.locator('button.place-button');

  // Escape: nothing moves and the focus returns to the Move button.
  await moveButton(page, 'A').focus();
  await page.keyboard.press('Enter');
  await expect(places.first()).toBeFocused();
  await expect(page.locator('#move-status')).toContainText('Picked up A.');
  await expect(page.locator('section.list-side')).toHaveClass(/shrunk/);
  await expectNoAxeViolations(page);
  await page.keyboard.press('Escape');
  await expect(places).toHaveCount(0);
  await expect(moveButton(page, 'A')).toBeFocused();
  await expect(rowLabels(page)).toHaveText(['A', 'B', 'C']);

  // The arrow keys walk over the lit places and Enter places. The first lit place is after B, the next after C.
  await page.keyboard.press('Enter');
  await expect(places.first()).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(places.nth(1)).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(rowLabels(page)).toHaveText(['B', 'C', 'A']);
  await expect(page.locator('#move-status')).toContainText('Moved A to position 3 of the form.');
  await expect(rowOf(page, 'A').locator('button.row-open')).toBeFocused();

  // The move is one step, and Undo takes it back.
  await page.getByRole('button', { name: 'Undo the move' }).click();
  await expect(rowLabels(page)).toHaveText(['A', 'B', 'C']);
  await settled(page);
});

test('T-MOV-008: a question is dragged with the mouse to the last place, and Undo takes it back', async ({ page }) => {
  await threeQuestions(page);
  const handle = rowOf(page, 'A').locator('.row-drag');
  const from = await handle.boundingBox();
  if (!from) throw new Error('The drag handle has no box.');
  const x = from.x + from.width / 2;
  const y = from.y + from.height / 2;

  await page.mouse.move(x, y);
  await page.mouse.down();
  // A movement of more than 4 px starts the drag: the list shrinks and the places light up.
  await page.mouse.move(x, y + 12, { steps: 3 });
  await expect(page.locator('section.list-side')).toHaveClass(/shrunk/);
  const last = page.locator('button.place-button').last();
  await last.scrollIntoViewIfNeeded();
  const to = await last.boundingBox();
  if (!to) throw new Error('The last place has no box.');
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 8 });
  await page.mouse.up();

  await expect(rowLabels(page)).toHaveText(['B', 'C', 'A']);
  await expect(page.locator('section.list-side')).not.toHaveClass(/shrunk/);
  await page.getByRole('button', { name: 'Undo the move' }).click();
  await expect(rowLabels(page)).toHaveText(['A', 'B', 'C']);
});

test('T-MOV-009: a drop outside every lit place, and Escape during a drag, change nothing', async ({ page }) => {
  await threeQuestions(page);
  const handle = rowOf(page, 'B').locator('.row-drag');
  const from = await handle.boundingBox();
  if (!from) throw new Error('The drag handle has no box.');
  const x = from.x + from.width / 2;
  const y = from.y + from.height / 2;

  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y + 12, { steps: 3 });
  await expect(page.locator('section.list-side')).toHaveClass(/shrunk/);
  // The heading of the page is not a place.
  const heading = await page.getByRole('heading', { level: 1 }).boundingBox();
  if (!heading) throw new Error('The heading has no box.');
  await page.mouse.move(heading.x + 4, heading.y + heading.height / 2, { steps: 5 });
  await page.mouse.up();
  await expect(page.locator('section.list-side')).not.toHaveClass(/shrunk/);
  await expect(rowLabels(page)).toHaveText(['A', 'B', 'C']);
  await expect(page.getByRole('button', { name: 'Undo the move' })).toHaveCount(0);

  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y + 12, { steps: 3 });
  await expect(page.locator('section.list-side')).toHaveClass(/shrunk/);
  await page.keyboard.press('Escape');
  await page.mouse.up();
  await expect(page.locator('button.place-button')).toHaveCount(0);
  await expect(rowLabels(page)).toHaveText(['A', 'B', 'C']);
});

test('T-MOV-010: Down on the last question of a section leaves the section, and Up brings it back', async ({ page }) => {
  await threeQuestions(page);
  await page.getByRole('button', { name: 'Add section' }).click();
  await page.getByLabel('Section title').fill('Extras');
  await page.getByRole('button', { name: 'Edit section "Extras"' }).click();
  await moveButton(page, 'B').click();
  await page.getByRole('button', { name: 'Place here: "B", position 1 of Extras' }).click();
  const section = page.locator('li[data-section]', { hasText: 'Extras' });
  await expect(section.locator('li[data-row] .row-label')).toHaveText(['B']);

  await page.getByRole('button', { name: 'Move "B" down', exact: true }).click();
  await expect(section.locator('li[data-row]')).toHaveCount(0);
  await expect(rowLabels(page)).toHaveText(['A', 'C', 'B']);
  await page.getByRole('button', { name: 'Move "B" up', exact: true }).click();
  await expect(section.locator('li[data-row] .row-label')).toHaveText(['B']);
  await settled(page);
});

test.describe('with a finger', () => {
  test.skip(({ browserName }) => browserName !== 'chromium', 'only Chromium can send real touch events to a page');
  test.use({ viewport: { width: 390, height: 664 }, hasTouch: true });

  test('T-MOV-011: a question is pulled at once to the end of a form that is longer than the screen', async ({ page }) => {
    await createForm(page, unique('Long form'));
    const names = Array.from({ length: 12 }, (_, i) => `Q${i + 1}`);
    for (const name of names) await addQuestion(page, 'Short text', name);
    await settled(page);
    const handle = page.locator('li[data-row] .row-drag').first();
    await handle.evaluate((el) => el.scrollIntoView({ block: 'center' }));
    const box = await handle.boundingBox();
    if (!box) throw new Error('The drag handle has no box.');
    expect(box.width).toBeGreaterThanOrEqual(44);
    const cdp = await page.context().newCDPSession(page);
    const finger = (type: 'touchStart' | 'touchMove' | 'touchEnd', x = 0, y = 0) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
    const x = box.x + 20;
    const y = box.y + 20;
    // The touch is refused, so that an iPhone does not select text instead.
    await page.evaluate(() => document.addEventListener('touchstart', (e) => document.body.setAttribute('data-refused', String(e.defaultPrevented))));
    await finger('touchStart', x, y);
    await expect(page.locator('body')).toHaveAttribute('data-refused', 'true');
    for (let i = 1; i <= 10; i += 1) await finger('touchMove', x + i * 4, y + ((620 - y) * i) / 10);
    await expect(page.locator('.drag-tag')).toHaveText('Q1');
    // Near the lower edge the page scrolls by itself until the last place is on the screen.
    const last = page.locator('button.place-button').last();
    await expect.poll(async () => (await last.boundingBox())?.y ?? 9999, { timeout: 10_000 }).toBeLessThan(640);
    const to = await last.boundingBox();
    if (!to) throw new Error('The last place has no box.');
    await finger('touchMove', x + 60, to.y + to.height / 2);
    await expect(last).toHaveClass(/aimed/);
    await finger('touchEnd');
    await expect(rowLabels(page)).toHaveText([...names.slice(1), 'Q1']);
    await expect(page.locator('.drag-tag')).toHaveCount(0);
  });
});
