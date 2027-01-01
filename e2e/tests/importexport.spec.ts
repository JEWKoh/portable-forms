import { expect, test } from '@playwright/test';
import { exportThenOpen } from './journeys';
import { addQuestion, createForm, downloaded, expectNoAxeViolations, publish, unique } from './support';

const FILE = { name: 'form.json', mimeType: 'application/json' } as const;

test('T-IMP-006: a form saved as a file opens as a preview, is accepted, and saves to the same text again', async ({ page }) => {
  await exportThenOpen(page);
});

test('T-IMP-007: a wrong file is refused with a place and a reason, and nothing is stored', async ({ page }) => {
  const title = unique('Lunch order');
  await createForm(page, title);
  await addQuestion(page, 'Short text', 'Your name');
  await addQuestion(page, 'Single choice', 'Choose your lunch', { options: ['Soup', 'Salad'] });
  await expect(page.getByText('All changes saved')).toBeVisible();
  const saved = await downloaded(page, () => page.getByRole('button', { name: 'Save as file' }).click());
  const good = JSON.parse(saved.bytes.toString('utf8')) as { title: string; items: Record<string, { kind: string; label?: string }> };
  const never = unique('Never stored');
  const questionId = Object.keys(good.items).find((key) => good.items[key]?.kind === 'question') ?? '';
  expect(questionId).not.toBe('');

  await page.goto('/#/import');
  const chooser = page.getByLabel('Choose a file');
  const refused = page.getByRole('alert');

  await chooser.setInputFiles({ ...FILE, buffer: Buffer.from('this is not json') });
  await expect(refused).toContainText('This file cannot be used. Nothing was stored.');
  await expect(page.locator('ul.file-problems li')).toHaveText(['The whole file: The file is not valid JSON.']);
  await expectNoAxeViolations(page);

  // The place is the id of the question in the file, and the reason is a sentence of ours.
  const noLabel = structuredClone(good);
  noLabel.title = never;
  const broken = noLabel.items[questionId];
  if (broken) broken.label = '';
  await chooser.setInputFiles({ ...FILE, buffer: Buffer.from(JSON.stringify(noLabel)) });
  await expect(page.locator('ul.file-problems li').first()).toContainText(questionId);
  await expect(page.getByText('This is a preview. Nothing is stored yet.')).toHaveCount(0);

  const newer = { ...structuredClone(good), title: never, formatVersion: 99 };
  await chooser.setInputFiles({ ...FILE, buffer: Buffer.from(JSON.stringify(newer)) });
  await expect(refused).toContainText('This file was made by a newer version of Portable Forms.');
  await expect(page.locator('ul.file-problems')).toHaveCount(0);

  await chooser.setInputFiles({ ...FILE, buffer: Buffer.alloc(256 * 1024 + 1, 'a') });
  await expect(page.locator('ul.file-problems li')).toHaveText(['The whole file: The file is larger than 256 KiB.']);

  await page.goto('/#/');
  await expect(page.locator('ul.forms li', { hasText: title })).toHaveCount(1);
  await expect(page.locator('ul.forms li', { hasText: never })).toHaveCount(0);
});

test('T-IMP-008: markup in a file shows as text in the preview and runs nothing', async ({ page }) => {
  const title = unique('Lunch order');
  await createForm(page, title);
  await addQuestion(page, 'Short text', 'Your name');
  await expect(page.getByText('All changes saved')).toBeVisible();
  const saved = await downloaded(page, () => page.getByRole('button', { name: 'Save as file' }).click());
  const markup = '<img src=x onerror="window.__ran=1">';
  const doc = JSON.parse(saved.bytes.toString('utf8')) as { items: Record<string, { kind: string; label?: string }> };
  const question = Object.values(doc.items).find((item) => item.kind === 'question');
  if (question) question.label = markup;

  await page.goto('/#/import');
  await page.getByLabel('Choose a file').setInputFiles({ ...FILE, buffer: Buffer.from(JSON.stringify(doc)) });
  await expect(page.getByText('This is a preview. Nothing is stored yet.')).toBeVisible();
  await expect(page.getByText(markup)).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { __ran?: number }).__ran)).toBeUndefined();
  await expect(page.locator('img')).toHaveCount(0);
});

test('T-CSV-006: the answers download starts with a byte order mark, the three fixed columns, and guards a cell that looks like a formula', async ({ page }) => {
  const link = await (async () => {
    await createForm(page, unique('Event feedback'));
    await addQuestion(page, 'Short text', 'Your name');
    return publish(page);
  })();
  const editor = page.url();

  await page.goto(link);
  await page.getByLabel('Your name').fill('=1+1');
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByRole('heading', { name: 'Thank you' })).toBeVisible();
  await page.reload();
  await page.getByLabel('Your name').fill('Ann, the "second"');
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByRole('heading', { name: 'Thank you' })).toBeVisible();

  await page.goto(editor);
  await page.getByRole('link', { name: 'Responses' }).click();
  await expect(page.locator('ol.answers > li')).toHaveCount(2);
  const csv = await downloaded(page, () => page.getByRole('button', { name: 'Export CSV' }).click());
  expect(csv.name).toMatch(/^[A-Za-z0-9_-]+-responses\.csv$/);
  // The first three bytes are the mark that tells a spreadsheet the file is UTF-8.
  expect([...csv.bytes.subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
  const lines = csv.bytes.toString('utf8').replace(/^\uFEFF/, '').split('\r\n');
  expect(lines).toHaveLength(4);
  expect(lines[3]).toBe('');
  expect(lines[0]).toMatch(/^_id,_submitted_at,_version,[a-z0-9_]+$/);
  // Newest first. A comma and quotes are quoted, a formula gets a quote in front.
  expect(lines[1]).toMatch(/,1,"Ann, the ""second"""$/);
  expect(lines[2]).toMatch(/,1,'=1\+1$/);
});

test('T-QRC-002: a published form shows a code with a text alternative, and a draft or a closed form shows none', async ({ page }) => {
  await createForm(page, unique('Lunch order'));
  await addQuestion(page, 'Short text', 'Your name');
  await expect(page.locator('svg.qr')).toHaveCount(0);
  await publish(page);
  const code = page.locator('section.share svg.qr');
  await expect(code).toBeVisible();
  await expect(code).toHaveAttribute('role', 'img');
  await expect(code.locator('title')).toHaveText('QR code of the link to this form');
  const box = await code.boundingBox();
  expect(box?.width ?? 0).toBeGreaterThanOrEqual(100);
  expect(box?.height ?? 0).toBeGreaterThanOrEqual(100);
  await expectNoAxeViolations(page);

  await page.getByRole('button', { name: 'Close form' }).click();
  await expect(page.getByText('This form takes no more responses.')).toBeVisible();
  await expect(page.locator('svg.qr')).toHaveCount(0);
});
