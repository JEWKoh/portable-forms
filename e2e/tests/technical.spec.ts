import { request } from 'node:http';
import { expect, test, type Page } from '@playwright/test';
import { SERVER_PORT } from '../urls';
import { addQuestion, createForm, openQuestion, publish, unique } from './support';

/** Sends a GET with a Host header of our choice. Playwright's own request tools set Host themselves, so node:http is used. */
function getWithHost(path: string, host: string): Promise<{ status: number; type: string; body: string }> {
  return new Promise((resolve, reject) => {
    const req = request({ host: '127.0.0.1', port: SERVER_PORT, path, headers: { host } }, (res) => {
      const chunks: Buffer[] = [];
      res.on('data', (chunk: Buffer) => chunks.push(chunk));
      res.on('end', () => resolve({ status: res.statusCode ?? 0, type: String(res.headers['content-type'] ?? ''), body: Buffer.concat(chunks).toString('utf8') }));
    });
    req.on('error', reject);
    req.end();
  });
}

test('T-TEC-03: a request with a foreign Host is refused with E_HOST_FORBIDDEN', async () => {
  const own = await getWithHost('/api/health', `127.0.0.1:${SERVER_PORT}`);
  expect(own.status).toBe(200);
  for (const host of ['evil.example', `evil.example:${SERVER_PORT}`]) {
    const foreign = await getWithHost('/api/health', host);
    expect(foreign.status).toBe(403);
    expect(foreign.type).toContain('application/problem+json');
    expect((JSON.parse(foreign.body) as { code: string }).code).toBe('E_HOST_FORBIDDEN');
  }
});

test('T-TEC-04: the CSP header is on the page and a whole journey causes no violation', async ({ page }) => {
  await page.addInitScript(`
    window.__pfViolations = [];
    document.addEventListener('securitypolicyviolation', (event) => {
      window.__pfViolations.push(event.violatedDirective + ' ' + event.blockedURI);
    });
  `);
  const consoleMessages: string[] = [];
  page.on('console', (message) => consoleMessages.push(message.text()));

  const response = await page.goto('/');
  const csp = response?.headers()['content-security-policy'] ?? '';
  expect(csp).toContain("default-src 'self'");
  expect(csp).toContain("script-src 'self'");
  expect(csp).not.toContain('unsafe-inline');
  expect(csp).not.toContain('unsafe-eval');

  await createForm(page, unique('Lunch order'));
  await addQuestion(page, 'Short text', 'Your name');
  const link = await publish(page);
  await page.goto(link);
  await expect(page.getByLabel('Your name')).toBeVisible();

  const violations = await page.evaluate(() => (window as unknown as { __pfViolations: string[] }).__pfViolations);
  expect(violations).toEqual([]);
  expect(consoleMessages.filter((text) => /content security policy|refused to/i.test(text))).toEqual([]);
});

/** The name a person would hear for the element that has the focus. */
async function focusedName(page: Page): Promise<string> {
  return page.evaluate(() => {
    const el = document.activeElement;
    if (!el) return '';
    const aria = el.getAttribute('aria-label');
    if (aria) return aria;
    const label = (el as HTMLInputElement).labels?.[0]?.textContent;
    return (label ?? el.textContent ?? '').trim();
  });
}

/** Moves the focus with Tab (or Shift+Tab) until the wanted name has it. Fails when it is never reached. */
async function tabTo(page: Page, name: string, backwards = false, prefix = false): Promise<void> {
  for (let step = 0; step < 60; step++) {
    await page.keyboard.press(backwards ? 'Shift+Tab' : 'Tab');
    const focused = await focusedName(page);
    if (prefix ? focused.startsWith(name) : focused === name) return;
  }
  throw new Error(`The focus never reached "${name}" with the keyboard.`);
}

test('T-TEC-05: the editor can be used with the keyboard only', async ({ page }) => {
  await page.goto('/#/');
  await expect(page.getByRole('heading', { level: 1, name: 'Your forms' })).toBeVisible();
  await tabTo(page, 'New form');
  await page.keyboard.press('Enter');
  await expect(page.getByLabel('Title of the new form')).toBeFocused();
  await page.keyboard.type(unique('Keyboard form'));
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { level: 1, name: 'Edit form' })).toBeVisible();

  await tabTo(page, 'Add question');
  await page.keyboard.press('Enter');
  await tabTo(page, 'Short text', false, true);
  await page.keyboard.press('Enter');
  // The new question opens with the focus in its label field.
  await expect(page.getByLabel('Question', { exact: true })).toBeFocused();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.type('Your name');
  await expect(page.locator('.row-label', { hasText: 'Your name' })).toBeVisible();
  await expect(page.getByText('All changes saved')).toBeVisible();

  // On a phone the open question covers the page, so the way out is the Back button.
  if (await page.getByRole('button', { name: 'Back to the list' }).isVisible()) {
    await tabTo(page, 'Back to the list', true);
    await page.keyboard.press('Enter');
  }
  await tabTo(page, 'Publish', true);
  await page.keyboard.press('Enter');
  await expect(page.getByLabel('Link to fill this form')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Publish changes' })).toBeVisible();
});

test.describe('with a question open on a phone', () => {
  /** Says where the focus is: inside the open question, on the page itself, or somewhere behind the question. */
  async function whereIsFocus(page: Page): Promise<string> {
    return page.evaluate(() => {
      const el = document.activeElement;
      if (!el || el === document.body || el === document.documentElement) return 'page';
      if (el.closest('section.panel')) return 'panel';
      return `behind: ${el.tagName.toLowerCase()} "${(el.getAttribute('aria-label') ?? el.textContent ?? '').trim().slice(0, 40)}"`;
    });
  }

  test('T-FOC-002: the Tab key, forwards and backwards, never reaches a control behind the open question', async ({ page }, testInfo) => {
    test.skip(!testInfo.project.name.endsWith('-phone'), 'the question covers the list on a phone only');
    await createForm(page, unique('Lunch order'));
    await addQuestion(page, 'Short text', 'Your name');
    await addQuestion(page, 'Single choice', 'Choose your lunch', { options: ['Soup', 'Salad'] });
    await openQuestion(page, 'Choose your lunch');
    await expect(page.getByRole('region', { name: 'Question details' })).toBeVisible();

    const seen = new Set<string>();
    for (const key of ['Tab', 'Shift+Tab']) {
      // More presses than the panel has controls, so the focus goes round the whole loop at least once.
      for (let step = 0; step < 45; step++) {
        await page.keyboard.press(key);
        const where = await whereIsFocus(page);
        seen.add(where);
        expect(where, `after ${step + 1} presses of ${key}`).toMatch(/^(panel|page)$/);
      }
    }
    expect(seen.has('panel')).toBe(true);

    // Back returns to the list, and the list can be reached again.
    await page.getByRole('button', { name: 'Back to the list' }).click();
    await page.locator('li[data-row] .row-open', { hasText: 'Your name' }).focus();
    await expect(page.locator('li[data-row] .row-open', { hasText: 'Your name' })).toBeFocused();
  });
});
