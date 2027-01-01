import { AxeBuilder } from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';

export type Kind = 'Short text' | 'Message box' | 'Email' | 'Choose one' | 'Choose several';

/** A title that no other test uses, so tests share one server without meeting each other's forms. */
export function unique(name: string): string {
  return `${name} ${Math.random().toString(36).slice(2, 8)}`;
}

/** Fails with the rule and the place of every accessibility problem axe finds on the page as it is now. */
export async function expectNoAxeViolations(page: Page): Promise<void> {
  const results = await new AxeBuilder({ page }).analyze();
  const found = results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`);
  expect(found).toEqual([]);
}

/** Creates a form from the forms list and waits for the editor. */
export async function createForm(page: Page, title: string): Promise<void> {
  await page.goto('/#/');
  await page.getByRole('button', { name: 'New form' }).click();
  await page.getByLabel('Title of the new form').fill(title);
  await page.getByRole('button', { name: 'Create form' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Edit form' })).toBeVisible();
  await expect(page.getByLabel('Form title')).toHaveValue(title);
}

/** On a phone the open question covers the list, so it goes back to the list. On a wide screen there is no Back button. */
export async function backToList(page: Page): Promise<void> {
  const back = page.getByRole('button', { name: 'Back to the list' });
  if (await back.isVisible()) await back.click();
}

export interface QuestionOptions {
  required?: boolean;
  /** Labels for the first options of a choice question. */
  options?: string[];
}

/** Adds a question at the end, gives it a label, and leaves the list showing. */
export async function addQuestion(page: Page, kind: Kind, label: string, options: QuestionOptions = {}): Promise<void> {
  await page.getByRole('button', { name: 'Add question' }).click();
  await page.getByRole('button', { name: kind, exact: true }).click();
  await page.getByLabel('Question', { exact: true }).fill(label);
  if (options.required) await page.getByLabel('Answer is required').check();
  const labels = options.options ?? [];
  for (const [index, text] of labels.entries()) {
    await page.getByLabel(`Option ${index + 1}`, { exact: true }).fill(text);
  }
  await backToList(page);
  await expect(page.locator('.row-label', { hasText: label })).toBeVisible();
}

/** Opens a question by its row. */
export async function openQuestion(page: Page, label: string): Promise<void> {
  await page.locator('li[data-row] .row-open', { hasText: label }).click();
  await expect(page.getByLabel('Question', { exact: true })).toHaveValue(label);
}

/** Makes a question depend on an earlier question. The choices are the labels of the options that must be set. */
export async function showOnlyWhen(page: Page, label: string, earlier: string, rule: 'is one of' | 'is none of' | 'is given', choices: string[] = []): Promise<void> {
  await openQuestion(page, label);
  await page.getByLabel('Show this question').selectOption('when');
  await page.getByLabel('Earlier question').selectOption({ label: earlier });
  await page.getByLabel('Rule').selectOption({ label: rule });
  if (rule !== 'is given') {
    // First the wanted choices are set, then the others are cleared, so the list is never empty in between.
    for (const choice of choices) await page.getByRole('group', { name: 'Choices' }).getByLabel(choice, { exact: true }).check();
    const group = page.getByRole('group', { name: 'Choices' });
    for (const box of await group.getByRole('checkbox').all()) {
      const name = (await box.evaluate((el) => el.closest('label')?.textContent ?? '')).trim();
      if (!choices.includes(name)) await box.uncheck();
    }
  }
  await backToList(page);
}

/** Presses Publish and waits for the link of the published form. Gives the link. */
export async function publish(page: Page): Promise<string> {
  await expect(page.getByText('All changes saved')).toBeVisible();
  await page.getByRole('button', { name: 'Publish', exact: true }).click();
  const link = page.getByLabel('Link to fill this form');
  await expect(link).toBeVisible();
  return link.inputValue();
}

/** Builds and publishes a form from the forms list. Gives the fill link. */
export async function publishedForm(page: Page, title: string, build: (page: Page) => Promise<void>): Promise<string> {
  await createForm(page, title);
  await build(page);
  return publish(page);
}
