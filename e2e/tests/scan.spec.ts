import { expect, test, type Page } from '@playwright/test';
import { DEVICE_URL } from '../urls';
import { expectNoAxeViolations } from './support';

const PAGE = `${DEVICE_URL}/scan-test.html`;

/** A PDF with one empty page and the given number of pages in its list. */
function pdf(pages: number): Buffer {
  const objects = ['<</Type/Catalog/Pages 2 0 R>>', `<</Type/Pages/Count ${pages}/Kids[${Array.from({ length: pages }, (_, i) => `${i + 3} 0 R`).join(' ')}]>>`, ...Array.from({ length: pages }, () => '<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]>>')];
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

async function choose(page: Page, name: string, mimeType: string, buffer: Buffer): Promise<void> {
  await page.getByLabel('Or choose a photo or a PDF').setInputFiles({ name, mimeType, buffer });
}

test.describe('the scan check', () => {
  test.skip(process.env['PF_SCAN'] !== '1', 'needs OpenCV.js: node scripts/fetch-opencv.mjs, then PF_SCAN=1. CI sets it');

  test('T-SCN-001: the built-in form is read on this device alone, three times in a row, and nothing leaves it', async ({ page }) => {
    test.setTimeout(240_000);
    const outside: string[] = [];
    const broken: string[] = [];
    page.on('request', (r) => {
      if (r.method() !== 'GET' || !(r.url().startsWith(DEVICE_URL) || /^(data|blob):/.test(r.url()))) outside.push(r.url());
    });
    page.on('pageerror', (e) => broken.push(String(e)));
    page.on('console', (m) => {
      if (/Content.Security/i.test(m.text())) broken.push(m.text());
    });
    await page.goto(PAGE);
    await expectNoAxeViolations(page);
    for (const run of [1, 2, 3]) {
      await page.getByRole('button', { name: 'Check with the built-in form' }).click();
      await expect(page.getByRole('status')).toHaveText(new RegExp(`^Done in .* Run ${run}\\.$`), { timeout: 70_000 });
      await expect(page.locator('#steps li').nth(1)).toContainText('4 circles, 3 squares, 2 lines');
      await expect(page.locator('#steps li').nth(2)).toContainText('first: Lunch order');
    }
    await expect(page.locator('iframe')).toHaveCount(0);
    await expectNoAxeViolations(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    expect(outside).toEqual([]);
    expect(broken).toEqual([]);
  });

  test('T-SCN-003: the frame of OpenCV reaches no network, no storage and not the page', async ({ page }) => {
    await page.goto(PAGE);
    await page.evaluate(() => {
      const frame = document.createElement('iframe');
      frame.setAttribute('sandbox', 'allow-scripts');
      frame.src = '/scan/frame.html';
      document.body.append(frame);
    });
    await expect.poll(() => page.frames().length).toBe(2);
    const frame = page.frames()[1];
    if (!frame) throw new Error('No frame.');
    await frame.waitForLoadState();
    const reached = await frame.evaluate(async () => {
      const tries: [string, () => unknown][] = [
        ['network', () => fetch('/index.html')],
        ['other network', () => fetch('https://example.org/')],
        ['storage', () => localStorage.length],
        ['cookies', () => document.cookie],
        ['page', () => parent.document.title],
      ];
      const open: string[] = [];
      for (const [name, act] of tries) {
        try {
          await act();
          open.push(name);
        } catch {
          // Closed, as it should be.
        }
      }
      return open;
    });
    expect(reached).toEqual([]);
  });

  test('T-SCN-004: a file that is too large, too long or not a picture is refused in words, and a photo and a PDF are opened', async ({ page }) => {
    test.setTimeout(120_000);
    await page.goto(PAGE);
    const status = page.getByRole('status');
    await choose(page, 'large.jpg', 'image/jpeg', Buffer.alloc(20 * 1024 * 1024 + 1));
    await expect(status).toHaveText('It did not work: The file is larger than 20 MB.');
    await choose(page, 'page.html', 'image/png', Buffer.from('<script>alert(1)</script>'));
    await expect(status).toHaveText('It did not work: This file is not a picture that can be opened.');
    await choose(page, 'long.pdf', 'application/pdf', pdf(11));
    await expect(status).toHaveText('It did not work: The PDF has 11 pages, at most 10 are read.');
    await choose(page, 'short.pdf', 'application/pdf', pdf(2));
    await expect(page.locator('#steps li').first()).toContainText('1555 by 2200 pixels');
    await expect(status).toHaveText(/^Done in .* Run 4\.$/, { timeout: 70_000 });
    // A photo is larger than what is read, so it is made smaller first.
    const photo = await page.evaluate(() => {
      const c = document.createElement('canvas');
      c.width = 3000;
      c.height = 4000;
      const x = c.getContext('2d');
      if (!x) throw new Error('No drawing area.');
      x.fillStyle = '#ffffff';
      x.fillRect(0, 0, 3000, 4000);
      x.fillStyle = '#111111';
      x.font = '90px Arial';
      x.fillText('Your name', 300, 600);
      return c.toDataURL('image/jpeg', 0.9).split(',')[1] ?? '';
    });
    await choose(page, 'photo.jpg', 'image/jpeg', Buffer.from(photo, 'base64'));
    await expect(status).toHaveText(/^Done in .* Run 5\.$/, { timeout: 70_000 });
    await expect(page.locator('#steps li').first()).toContainText('1650 by 2200 pixels');
    await expect(page.locator('#steps li').nth(2)).toContainText('first: Your name');
  });

  test('T-SCN-005: after the browser closed the page in the middle, the page says at which step', async ({ page }) => {
    await page.goto(PAGE);
    await page.evaluate(() => sessionStorage.setItem('pf-scan-check', 'Read the text'));
    await page.reload();
    await expect(page.locator('#before')).toContainText('The last check stopped during "Read the text".');
    await page.reload();
    await expect(page.locator('#before')).toBeHidden();
  });
});
