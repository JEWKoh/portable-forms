import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { DEVICE_URL, SERVER_URL } from '../urls';
import { expectNoAxeViolations } from './support';

const FORMS = new URL('../forms/', import.meta.url);
const NAMES: Record<string, string> = { 'short text': 'Short text', 'message box': 'Message box', 'single choice': 'Single choice', 'multiple choice': 'Multiple choice', 'star rating': 'Star rating', 'I agree': 'I agree', date: 'Date', time: 'Time', email: 'Email', phone: 'Phone', number: 'Number' };

interface Expected {
  page: number;
  label: string;
  input: string;
  options?: string[];
}

const expected = JSON.parse(readFileSync(new URL('expected-fields.json', FORMS), 'utf8')) as Record<string, Expected[]>;
const plain = (label: string): string => label.replace(/\*|\(required\)/gi, '').replace(/[^a-z0-9]+/gi, ' ').trim().toLowerCase();

/** A PDF with empty pages, or with one page that holds `drawing` in Helvetica, a font that the file does not bring along. */
function pdf(pages: number, drawing?: string): Buffer {
  const page = drawing === undefined ? '<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]>>' : '<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Contents 4 0 R/Resources<</Font<</F 5 0 R>>>>>>';
  const more = drawing === undefined ? [] : [`<</Length ${drawing.length}>>stream\n${drawing}\nendstream `, '<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>'];
  const objects = ['<</Type/Catalog/Pages 2 0 R>>', `<</Type/Pages/Count ${pages}/Kids[${Array.from({ length: pages }, (_, i) => `${i + 3} 0 R`).join(' ')}]>>`, ...Array.from({ length: pages }, () => page), ...more];
  let text = '%PDF-1.4\n';
  const at = objects.map((o, i) => {
    const start = text.length;
    text += `${i + 1} 0 obj${o}endobj\n`;
    return start;
  });
  const table = text.length;
  text += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${at.map((n) => `${String(n).padStart(10, '0')} 00000 n \n`).join('')}trailer<</Size ${objects.length + 1}/Root 1 0 R>>\nstartxref\n${table}\n%%EOF`;
  return Buffer.from(text, 'latin1');
}

const input = (page: Page) => page.getByLabel('Photos or PDF');

async function read(page: Page, url: string, file: string): Promise<void> {
  await page.goto(`${url}/scan.html`);
  await input(page).setInputFiles(new URL(file, FORMS).pathname);
}

async function reviewed(page: Page): Promise<void> {
  await expect(page.getByRole('heading', { name: 'Check the questions' })).toBeVisible({ timeout: 90_000 });
}

/** What the review shows in its list: number, text and kind of each question, in the order of the paper. */
async function found(page: Page): Promise<{ label: string; kind: string }[]> {
  const rows = await page.locator('.scan-list button').evaluateAll((all) => all.map((b) => ({ n: parseInt(b.querySelector('.row-num')?.textContent ?? '0', 10), label: b.querySelector('.row-label')?.textContent ?? '', kind: b.querySelector('.row-tag')?.textContent ?? '' })));
  return rows.sort((a, b) => a.n - b.n);
}

/** How many questions have the right text and the right kind, each counted once. */
function right(got: { label: string; kind: string }[], want: Expected[]): number {
  const left = [...got];
  return want.filter((w) => {
    const at = left.findIndex((g) => plain(g.label) === plain(w.label) && (g.kind === NAMES[w.input] || (g.kind === 'Address' && w.input === 'short text')));
    if (at >= 0) left.splice(at, 1);
    return at >= 0;
  }).length;
}

test.describe('a new form from a scan', () => {
  test.skip(process.env['PF_SCAN'] !== '1', 'needs OpenCV.js: node scripts/fetch-opencv.mjs, then PF_SCAN=1. CI sets it');

  test('T-SCN-001: from the list of forms to a form in the editor, and nothing leaves the device', async ({ page }) => {
    test.setTimeout(150_000);
    const outside: string[] = [];
    const broken: string[] = [];
    page.on('request', (r) => {
      if (r.method() !== 'GET' || !(r.url().startsWith(DEVICE_URL) || /^(data|blob):/.test(r.url()))) outside.push(r.url());
    });
    page.on('pageerror', (e) => broken.push(String(e)));
    page.on('console', (m) => {
      if (/Content.Security/i.test(m.text())) broken.push(m.text());
    });
    await page.goto(DEVICE_URL);
    await page.getByRole('link', { name: 'From a scan' }).click();
    await expect(page.getByRole('heading', { name: 'New form from a scan' })).toBeVisible();
    await expectNoAxeViolations(page);
    await input(page).setInputFiles(new URL('2-class-registration-sections.pdf', FORMS).pathname);
    await reviewed(page);
    await expect(page.getByText('16 questions. 8 still need a check. 8 of 16 are required.')).toBeVisible();
    await expectNoAxeViolations(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    // Eight questions have a star. Each is looked at, with the keyboard alone.
    for (let left = 8; left > 0; left--) {
      await page.getByRole('button', { name: 'Looks right' }).focus();
      await page.keyboard.press('Enter');
      await expect(page.getByText(left === 1 ? 'No check is open' : `${left - 1} still need`)).toBeVisible();
    }
    await page.getByRole('button', { name: 'Open in the editor' }).click();
    await expect(page).toHaveURL(new RegExp(`^${DEVICE_URL}/#/forms/`));
    await expect(page.getByLabel('Title', { exact: false }).first()).toHaveValue('Class registration');
    await expect(page.getByText('A. PARTICIPANT')).toBeVisible();
    await expect(page.getByText('Mobile number')).toBeVisible();
    expect(outside).toEqual([]);
    expect(broken).toEqual([]);
    expect(await page.evaluate(() => sessionStorage.length)).toBe(0);
  });

  // The fewest questions that must have the right text and kind, and the most that may be too many. The real numbers are in the design file of Part 4.
  for (const [file, key, least, mostExtra] of [
    ['1-visit-feedback-no-sections.pdf', '1-visit-feedback-no-sections', 15, 0],
    ['3-volunteer-application-long.pdf', '3-volunteer-application-long', 75, 0],
    ['4-equipment-loan-three-stages.pdf', '4-equipment-loan-three-stages', 40, 0],
    ['5-class-registration-image.png', '2-class-registration-sections', 15, 1],
    ['6-visit-feedback-photo-good.jpg', '1-visit-feedback-no-sections', 14, 1],
    ['8-room-booking-other-style.pdf', '8-room-booking-other-style', 16, 0],
    ['9-visitor-pass-all-in-cells.pdf', '9-visitor-pass-all-in-cells', 15, 0],
  ] as const) {
    test(`T-SCN-007: ${file} gives at least ${least} right questions`, async ({ page }) => {
      test.setTimeout(150_000);
      await read(page, DEVICE_URL, file);
      await reviewed(page);
      const got = await found(page);
      const want = (expected[key] ?? []).filter((e) => e.input !== 'signature');
      const good = right(got, want);
      test.info().annotations.push({ type: 'measured', description: `${file}: ${good} of ${want.length} right, ${got.length} found` });
      expect(good, JSON.stringify(got.map((g) => `${g.label} [${g.kind}]`))).toBeGreaterThanOrEqual(least);
      expect(got.length - want.length).toBeLessThanOrEqual(mostExtra);
    });
  }

  test('T-SCN-008: a poor photo is named before the words are read, and another can be taken', async ({ page }) => {
    test.setTimeout(150_000);
    await read(page, DEVICE_URL, '7-volunteer-page-2-photo-poor.jpg');
    await expect(page.getByRole('heading', { name: 'This picture is hard to read' })).toBeVisible({ timeout: 90_000 });
    await expect(page.getByText('The picture is blurred, so words can be read wrongly.')).toBeVisible();
    await expect(page.getByText('The picture is dark, so lines and boxes can be missed.')).toBeVisible();
    await expectNoAxeViolations(page);
    await page.getByRole('button', { name: 'Take another picture' }).click();
    await expect(input(page)).toBeVisible();
  });

  test('T-SCN-009: the paper answers to a press: a box opens its question, and an empty place adds one', async ({ page }) => {
    test.setTimeout(150_000);
    await read(page, DEVICE_URL, '8-room-booking-other-style.pdf');
    await reviewed(page);
    const paper = page.getByRole('img', { name: /^Page 1 of the paper/ });
    await expect.poll(() => paper.evaluate((c: HTMLCanvasElement) => c.width)).toBeGreaterThan(1000);
    const press = async (x: number, y: number): Promise<void> => {
      await paper.scrollIntoViewIfNeeded();
      const box = await paper.boundingBox();
      if (!box) throw new Error('The paper is not there.');
      await paper.click({ position: { x: box.width * x, y: box.height * y } });
    };
    await press(0.2, 0.3);
    await expect(page.getByLabel('Question', { exact: true })).toHaveValue('Number of people');
    await press(0.5, 0.9);
    await expect(page.getByText('A question was added.')).toBeVisible();
    await expect(page.getByLabel('Question', { exact: true })).toHaveValue('');
    await page.getByRole('button', { name: 'Undo' }).click();
    await expect(page.getByText('16 questions.')).toBeVisible();
  });

  test('T-SCN-003: the frame of OpenCV reaches no network, no storage and not the page', async ({ page }) => {
    await page.goto(`${DEVICE_URL}/scan.html`);
    await page.evaluate(() => {
      const frame = document.createElement('iframe');
      frame.setAttribute('sandbox', 'allow-scripts');
      frame.src = 'scan/frame.html';
      document.body.append(frame);
    });
    await expect.poll(() => page.frames().some((f) => f.url().endsWith('/scan/frame.html'))).toBe(true);
    const frame = page.frames().find((f) => f.url().endsWith('/scan/frame.html'));
    if (!frame) throw new Error('The frame is not there.');
    await frame.waitForFunction(() => 'cv' in window, undefined, { timeout: 60_000 });
    const tried = await frame.evaluate(async () => {
      const attempt = async (work: () => unknown): Promise<string> => {
        try {
          await work();
          return 'allowed';
        } catch {
          return 'refused';
        }
      };
      return {
        network: await attempt(() => fetch('https://example.com/')),
        ownSite: await attempt(() => fetch('opencv.js')),
        storage: await attempt(() => localStorage.setItem('a', 'b')),
        cookie: await attempt(() => document.cookie),
        page: await attempt(() => parent.document.title),
      };
    });
    expect(tried).toEqual({ network: 'refused', ownSite: 'refused', storage: 'refused', cookie: 'refused', page: 'refused' });
  });

  test('T-SCN-004: a wrong, too large or too long file is refused in words', async ({ page }) => {
    await page.goto(`${DEVICE_URL}/scan.html`);
    const problem = page.getByRole('alert');
    for (const [name, mimeType, buffer, words] of [
      ['large.jpg', 'image/jpeg', Buffer.alloc(20 * 1024 * 1024 + 1), 'The file is larger than 20 MB.'],
      ['notes.png', 'image/png', Buffer.from('not a picture'), 'This file is not a picture that can be opened.'],
      ['broken.pdf', 'application/pdf', Buffer.from('%PDF-1.4 and nothing more'), 'This PDF cannot be opened.'],
      ['long.pdf', 'application/pdf', pdf(11), 'There are more than 10 pages, at most 10 are read.'],
    ] as const) {
      await input(page).setInputFiles({ name, mimeType, buffer });
      await expect(problem).toHaveText(words, { timeout: 30_000 });
    }
  });

  test('T-SCN-019: a PDF that leaves out its font still shows its words, in the font of the device', async ({ page }) => {
    test.setTimeout(120_000);
    const broken: string[] = [];
    page.on('console', (m) => {
      if (/Content.Security/i.test(m.text())) broken.push(m.text());
    });
    await page.goto(`${DEVICE_URL}/scan.html`);
    // Three words only, so they are read from the picture and not taken from the file.
    await input(page).setInputFiles({ name: 'plain.pdf', mimeType: 'application/pdf', buffer: pdf(1, 'BT /F 12 Tf 60 700 Td (Your name) Tj ET BT /F 12 Tf 60 640 Td (Phone) Tj ET 1 w 130 698 m 500 698 l S 110 638 m 500 638 l S') });
    await reviewed(page);
    expect(await found(page)).toMatchObject([{ label: 'Your name', kind: 'Short text' }, { label: 'Phone', kind: 'Phone' }]);
    expect(broken).toEqual([]);
  });

  test('T-SCN-018: with the server the scan works too, and the form is stored there', async ({ page }) => {
    test.setTimeout(150_000);
    await read(page, SERVER_URL, '9-visitor-pass-all-in-cells.pdf');
    await reviewed(page);
    await page.getByRole('button', { name: 'Open in the editor' }).click();
    await expect(page).toHaveURL(new RegExp(`^${SERVER_URL}/#/forms/`));
    await expect(page.getByText('Person to meet')).toBeVisible();
  });
});
