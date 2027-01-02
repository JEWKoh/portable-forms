import { expect, test } from '@playwright/test';
import { addQuestion, backToList, createForm, expectNoAxeViolations, expectTargets44, kindButton, openLimits, openQuestion, publish, settled, unique } from './support';

const WORDS = [
  ['Short text', 'One line, such as a name'],
  ['Message box', 'Several lines of text'],
  ['Email', 'Checks that it looks like an email address'],
  ['Single choice', 'People pick one answer'],
  ['Multiple choice', 'People pick one or more answers'],
  ['Phone', 'With country code'],
  ['Web address', 'Only links that start with http or https'],
  ['Number', 'A number, with an optional unit and limits'],
  ['Yes or no', 'Two buttons, Yes and No'],
  ['Dropdown', 'A list with a search box, for many options'],
  ['Star rating', 'People give a number of stars'],
  ['I agree', 'A box to tick, such as for the terms'],
  ['Address', 'With country'],
] as const;

test('T-ADD-003: the Add question list shows twenty rows with picture, name and help, passes axe, and each row is 44 px high', async ({ page }) => {
  await createForm(page, unique('Lunch order'));
  await page.getByRole('button', { name: 'Add question' }).click();
  const group = page.getByRole('group', { name: 'Kinds of question' });
  await expect(group).toBeVisible();
  await expect(group.locator('li')).toHaveCount(20);
  for (const [name, help] of WORDS) {
    // The help line must match exactly: 'With country' is also the start of 'With country code'.
    const row = group.locator('li').filter({ has: page.getByText(help, { exact: true }) });
    await expect(row.getByRole('button', { name: `${name} ${help}`, exact: true })).toBeVisible();
    await expect(row.locator('.kind-name')).toHaveText(name);
    await expect(row.locator('.kind-help')).toHaveText(help);
    await expect(row.locator('svg[aria-hidden="true"]')).toBeVisible();
  }
  await expectTargets44(group.getByRole('button'));
  await expectNoAxeViolations(page);
});

test('T-ADD-004: a row is chosen with the keyboard, and a tap on its help line adds the question', async ({ page }) => {
  await createForm(page, unique('Lunch order'));
  await page.getByRole('button', { name: 'Add question' }).click();
  await kindButton(page, 'Email').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('section.panel .tag')).toHaveText('Email');
  await expect(page.getByLabel('Question', { exact: true })).toBeFocused();
  // The new question has no text, so Back stays (F-QST-09). The draft is saved, and a reload shows the list.
  await settled(page);
  await page.reload();

  await page.getByRole('button', { name: 'Add question' }).click();
  await page.locator('.kind-help', { hasText: 'People pick one answer' }).click();
  await expect(page.locator('section.panel .tag')).toHaveText('Single choice');
});

test('T-LIM-005: the Limits section is closed at first, says the number that holds, refuses a limit nobody could meet, and passes axe', async ({ page }) => {
  await createForm(page, unique('Lunch order'));
  await addQuestion(page, 'Short text', 'Nickname');
  await openQuestion(page, 'Nickname');
  const toggle = page.getByRole('button', { name: 'Limits', exact: true });
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await expect(page.getByLabel('Fewest characters')).toBeHidden();
  await expectNoAxeViolations(page);
  await openLimits(page);
  await expect(page.getByText('Without a number, answers may have up to 500 characters.')).toBeVisible();
  await expectTargets44(page.getByRole('button', { name: /^Limits/ }));
  await expectNoAxeViolations(page);

  await page.getByLabel('Most characters').fill('600');
  await expect(page.getByText('The most cannot be above 500.')).toBeVisible();
  await expectNoAxeViolations(page);
  await page.getByLabel('Most characters').fill('');
  await page.getByLabel('Fewest characters').fill('10');
  await page.getByLabel('Most characters').fill('5');
  await expect(page.getByText('The fewest cannot be above the most.')).toBeVisible();
  await page.getByLabel('Most characters').fill('0');
  await expect(page.getByText('The most must be at least 1.')).toBeVisible();
});

test('T-LIM-008: limits set in the editor show on the fill page before typing, count while typing, never cut text and say by how much', async ({ page }) => {
  await createForm(page, unique('Lunch order'));
  await addQuestion(page, 'Short text', 'Nickname');
  await openQuestion(page, 'Nickname');
  await openLimits(page);
  await page.getByLabel('Fewest characters').fill('3');
  await page.getByLabel('Most characters').fill('10');
  await expect(page.getByRole('button', { name: 'Limits (set)' })).toBeVisible();
  await backToList(page);
  const link = await publish(page);

  await page.goto(link);
  const field = page.getByLabel('Nickname');
  await expect(page.getByText('Between 3 and 10 characters')).toBeVisible();
  await expectNoAxeViolations(page);

  await field.fill('ab');
  await expect(page.getByText('2 of 10 characters')).toBeVisible();
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByText('Your answer is 1 character too short')).toBeVisible();
  await expectNoAxeViolations(page);

  await field.fill('abcdefghijkl');
  await expect(field).toHaveValue('abcdefghijkl');
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByText('Your answer is 2 characters too long')).toBeVisible();
  await expect(field).toHaveValue('abcdefghijkl');
  await expectNoAxeViolations(page);

  // Three emoji are three characters, as they are on the server.
  await field.fill('😀😀😀');
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByRole('heading', { name: 'Thank you' })).toBeVisible();
});

test('T-LIM-006: a change to single choice says the limits on choices go, and the question is then single choice without limits', async ({ page }) => {
  await createForm(page, unique('Lunch order'));
  await addQuestion(page, 'Multiple choice', 'Toppings', { options: ['Cheese', 'Ham', 'Olives'] });
  await openQuestion(page, 'Toppings');
  await openLimits(page);
  await page.getByLabel('Fewest choices').fill('1');
  await page.getByLabel('Most choices').fill('2');
  await page.locator('#change-type').click();
  const dialog = page.getByRole('dialog', { name: 'Change type' });
  await dialog.getByLabel('New type').selectOption({ label: 'Single choice' });
  await expect(dialog).toContainText('Going from "Multiple choice" to "Single choice" removes the limits on the number of choices.');
  await expectNoAxeViolations(page);
  await dialog.getByRole('button', { name: 'Change type' }).click();
  await expect(page.locator('section.panel .tag')).toHaveText('Single choice');
  await expect(page.getByRole('button', { name: /^Limits/ })).toHaveCount(0);
});
