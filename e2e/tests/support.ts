import { AxeBuilder } from '@axe-core/playwright';
import { expect, type Locator, type Page } from '@playwright/test';

export type Kind = 'Short text' | 'Message box' | 'Email' | 'Single choice' | 'Multiple choice' | 'Phone' | 'Web address' | 'Number' | 'Yes or no' | 'Dropdown' | 'Star rating' | 'I agree' | 'Slider' | 'Range slider' | 'Date' | 'Date range' | 'Time' | 'Date and time' | 'Ranking' | 'Address';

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

/** The row of a kind in the Add question menu. Its name is the kind name followed by its help line. */
export function kindButton(page: Page, kind: Kind): Locator {
  // The name is matched whole, because "Date" starts "Date range" and "Date and time" too.
  return page.locator('button.kind-row').filter({ has: page.locator('.kind-name').getByText(kind, { exact: true }) });
}

/** Adds a question at the end, gives it a label, and leaves the list showing. */
export async function addQuestion(page: Page, kind: Kind, label: string, options: QuestionOptions = {}): Promise<void> {
  await page.getByRole('button', { name: 'Add question' }).click();
  await kindButton(page, kind).click();
  await page.getByLabel('Question', { exact: true }).fill(label);
  if (options.required) await page.getByLabel('Answer is required').check();
  const labels = options.options ?? [];
  for (const [index, text] of labels.entries()) {
    // A new choice question starts with two options.
    if (index >= 2) await page.getByRole('button', { name: 'Add option' }).click();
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

/** Opens the Limits section of the open question. It is closed at first, and stays open once opened. */
export async function openLimits(page: Page): Promise<void> {
  const toggle = page.getByRole('button', { name: /^Limits( \(set\))?$/ });
  await expect(toggle).toBeVisible();
  if ((await toggle.getAttribute('aria-expanded')) !== 'true') await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
}

/** Fails with the name and size of every element of the locator that is smaller than 44 px in height or width. */
export async function expectTargets44(locator: Locator): Promise<void> {
  const small: string[] = [];
  for (const el of await locator.all()) {
    const box = await el.boundingBox();
    if (box && (box.width < 43.5 || box.height < 43.5)) small.push(`${((await el.textContent()) ?? '').trim().slice(0, 30)} ${Math.round(box.width)}x${Math.round(box.height)}`);
  }
  expect(small).toEqual([]);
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

/** Waits until the editor shows that every change is stored. Safe right after an edit, because an edit shows "Unsaved changes" in the same step. */
export async function settled(page: Page): Promise<void> {
  await expect(page.getByText('All changes saved')).toBeVisible();
}

/** The labels of the question rows, in reading order. Use with `toHaveText([...])` so the check waits. */
export function rowLabels(page: Page): Locator {
  return page.locator('li[data-row] .row-label');
}

/** Clicks the trigger, waits for the download it starts and gives the file name and the bytes. */
export async function downloaded(page: Page, trigger: () => Promise<void>): Promise<{ name: string; bytes: Buffer }> {
  const [download] = await Promise.all([page.waitForEvent('download'), trigger()]);
  const chunks: Buffer[] = [];
  for await (const chunk of await download.createReadStream()) chunks.push(Buffer.from(chunk as Buffer));
  return { name: download.suggestedFilename(), bytes: Buffer.concat(chunks) };
}

/** Counts securitypolicyviolation events and console messages about the policy. Call before the first goto. */
export async function watchPolicy(page: Page): Promise<() => Promise<string[]>> {
  await page.addInitScript(`
    window.__pfViolations = [];
    document.addEventListener('securitypolicyviolation', (event) => {
      window.__pfViolations.push(event.violatedDirective + ' ' + event.blockedURI);
    });
  `);
  const messages: string[] = [];
  page.on('console', (message) => messages.push(message.text()));
  return async () => [
    ...(await page.evaluate(() => (window as unknown as { __pfViolations: string[] }).__pfViolations)),
    ...messages.filter((text) => /content security policy|refused to/i.test(text)),
  ];
}
