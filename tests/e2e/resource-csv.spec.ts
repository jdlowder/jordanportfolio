import { catalogAreaButton } from '../fixtures/catalog';
import { copyFile, readFile, utimes } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { scanAccessibility } from '../fixtures/accessibility';
import { expect, test } from '@playwright/test';
import type { Page, TestInfo } from '@playwright/test';

const csvRoute = '/lab/files/resource-csv';
const library = '/lab/tables/resource-library';
const header = 'id,title,category,minutes\n';
const quotedHeader = '"id","title","category","minutes"\r\n';
const validFile = fileURLToPath(new URL('../fixtures/files/resources-valid.csv', import.meta.url));
const input = (page: Page) => page.getByLabel('Choose resource CSV');
const dropZone = (page: Page) => page.getByRole('group', { name: 'Drop one CSV here' });
const preview = (page: Page) =>
  page.getByRole('table', { name: 'Synthetic imported resources · file order' });
const upload = (page: Page, text: string, name = 'practice.csv') =>
  input(page).setInputFiles({ name, mimeType: 'text/csv', buffer: Buffer.from(text) });

// Own the download event and artifact lifecycle; expectations stay in the scenario.
async function saveDownload(page: Page, label: string, testInfo: TestInfo) {
  const pending = page.waitForEvent('download');
  await page.getByRole('link', { name: label, exact: true }).click();
  const download = await pending;
  const destination = testInfo.outputPath(download.suggestedFilename());
  await download.saveAs(destination);
  return { download, destination, text: await readFile(destination, 'utf8') };
}

test('FILE-01 library export uses applied search and sort while ignoring draft filters @critical', async ({
  page,
}, testInfo) => {
  await page.goto(`${library}?q=browser&sort=minutes-desc`);
  // The unapplied category must not change the four matching Browser records.
  await page.getByLabel('Category', { exact: true }).selectOption('API');
  const file = await saveDownload(page, 'Export matching resources', testInfo);
  expect(file.download.suggestedFilename()).toBe('practice-resources.csv');
  expect(await file.download.failure()).toBeNull();
  expect(file.text).toBe(
    quotedHeader +
      '"R-012","Browser permissions","Browser","60"\r\n' +
      '"R-009","Browser downloads","Browser","45"\r\n' +
      '"R-006","Browser storage","Browser","30"\r\n' +
      '"R-003","Browser navigation","Browser","20"\r\n',
  );
  await expect(page).toHaveURL(`${library}?q=browser&sort=minutes-desc`);
});

test('FILE-02 an export from page two includes earlier pages with deterministic ties', async ({
  page,
}, testInfo) => {
  await page.goto(`${library}?sort=minutes-asc&page=2`);
  await expect(page.getByRole('rowheader')).toHaveText(['R-006', 'R-008', 'R-002', 'R-004']);
  const file = await saveDownload(page, 'Export matching resources', testInfo);
  expect(file.text).toBe(
    quotedHeader +
      [
        '"R-003","Browser navigation","Browser","20"',
        '"R-005","Keyboard navigation","Accessibility","20"',
        '"R-007","API error recovery","API","20"',
        '"R-001","API response checks","API","30"',
        '"R-006","Browser storage","Browser","30"',
        '"R-008","Accessible tables","Accessibility","30"',
        '"R-002","Accessible forms","Accessibility","45"',
        '"R-004","API authentication","API","45"',
        '"R-009","Browser downloads","Browser","45"',
        '"R-011","Focus management","Accessibility","45"',
        '"R-010","Contract validation","API","60"',
        '"R-012","Browser permissions","Browser","60"',
      ].join('\r\n') +
      '\r\n',
  );
});

test('FILE-03 no matches exports a header-only file that imports as an empty preview', async ({
  page,
}, testInfo) => {
  await page.goto(`${library}?q=absent`);
  const file = await saveDownload(page, 'Export matching resources', testInfo);
  expect(file.text).toBe(quotedHeader);
  await page.goto(csvRoute);
  await input(page).setInputFiles(file.destination);
  await expect(page.getByRole('status').filter({ hasText: 'Preview only' })).toHaveText(
    '0 records · 0 minutes total · Preview only',
  );
  await expect(page.getByText('The file contains a header and no resource records.')).toBeVisible();
  await expect(preview(page)).toHaveCount(0);
});

test('FILE-04 sample download contains the documented two records and imports without changes', async ({
  page,
}, testInfo) => {
  await page.goto(csvRoute);
  const file = await saveDownload(page, 'Download sample CSV', testInfo);
  expect(file.download.suggestedFilename()).toBe('resource-sample.csv');
  expect(file.text).toBe(
    quotedHeader +
      '"R-101","Keyboard, focus and forms","Accessibility","25"\r\n"R-102","API ""error"" checks","API","40"\r\n',
  );
  await input(page).setInputFiles(file.destination);
  await expect(preview(page).getByRole('rowheader')).toHaveText(['R-101', 'R-102']);
  await expect(preview(page).getByRole('cell')).toHaveText([
    'Keyboard, focus and forms',
    'Accessibility',
    '25',
    'API "error" checks',
    'API',
    '40',
  ]);
  await expect(page.getByRole('status').filter({ hasText: 'Preview only' })).toHaveText(
    '2 records · 65 minutes total · Preview only',
  );
});

test('FILE-05 native file chooser parses a real fixture with commas quotes newlines and Unicode @critical', async ({
  page,
}, testInfo) => {
  const chooserFile = testInfo.outputPath('resources-valid.csv');
  await copyFile(validFile, chooserFile);
  // Windows WebKit can reject an unchanged file with a whole-second ZIP timestamp.
  const modifiedAt = new Date('2026-11-28T07:00:00.123Z');
  await utimes(chooserFile, modifiedAt, modifiedAt);
  await page.goto(csvRoute);
  const pending = page.waitForEvent('filechooser');
  await input(page).click();
  const chooser = await pending;
  expect(chooser.isMultiple()).toBe(false);
  await chooser.setFiles(chooserFile);
  await expect(preview(page).getByRole('rowheader')).toHaveText(['R-201', 'R-202', 'R-203']);
  await expect(preview(page).getByRole('cell')).toHaveText([
    'Keyboard, focus',
    'Accessibility',
    '25',
    'API "retry"',
    'API',
    '40',
    'Line one\nLine two — café',
    'Browser',
    '15',
  ]);
  await expect(page.getByRole('status').filter({ hasText: 'Preview only' })).toHaveText(
    '3 records · 80 minutes total · Preview only',
  );
});

test('FILE-06 preview export preserves file order and exact escaped title content', async ({
  page,
}, testInfo) => {
  await page.goto(csvRoute);
  await input(page).setInputFiles(validFile);
  const file = await saveDownload(page, 'Download preview CSV', testInfo);
  expect(file.download.suggestedFilename()).toBe('preview-resources.csv');
  expect(file.text).toBe(
    quotedHeader +
      '"R-201","Keyboard, focus","Accessibility","25"\r\n"R-202","API ""retry""","API","40"\r\n"R-203","Line one\nLine two — café","Browser","15"\r\n',
  );
});

test('FILE-07 UTF-8 BOM CRLF and missing final newline preserve significant title spaces', async ({
  page,
}) => {
  await page.goto(csvRoute);
  await upload(page, '\uFEFFid,title,category,minutes\r\nR-301,"  café  ",API,240', 'UPPER.CSV');
  await expect(preview(page).getByRole('rowheader')).toHaveText(['R-301']);
  await expect(preview(page).getByRole('cell').first()).toHaveJSProperty('textContent', '  café  ');
  await expect(page.getByRole('status').filter({ hasText: 'Preview only' })).toHaveText(
    '1 record · 240 minutes total · Preview only',
  );
});

const rejected = [
  {
    name: 'missing header',
    text: 'R-101,Title,API,1',
    error: 'Use the header id,title,category,minutes in that order.',
  },
  {
    name: 'reordered columns',
    text: 'title,id,category,minutes\nTitle,R-101,API,1',
    error: 'Use the header id,title,category,minutes in that order.',
  },
  {
    name: 'extra column',
    text: header + 'R-101,Title,API,1,extra',
    error: 'CSV record 2: expected exactly 4 columns.',
  },
  {
    name: 'missing column',
    text: header + 'R-101,Title,API',
    error: 'CSV record 2: expected exactly 4 columns.',
  },
  {
    name: 'blank record',
    text: header + 'R-101,Title,API,1\n\n',
    error: 'CSV record 3: expected exactly 4 columns.',
  },
  {
    name: 'unclosed quoted field',
    text: header + 'R-101,"Title,API,1',
    error: 'CSV record 2: close the quoted cell.',
  },
  {
    name: 'quote in unquoted field',
    text: header + 'R-101,Ti"tle,API,1',
    error: 'CSV record 2: quotes must surround the entire cell.',
  },
  {
    name: 'text after closing quote',
    text: header + 'R-101,"Title"x,API,1',
    error: 'CSV record 2: unexpected text after a closing quote.',
  },
  {
    name: 'bare CR separator',
    text: header + 'R-101,Title,API,1\r',
    error: 'CSV record 2: use LF or CRLF record separators.',
  },
  {
    name: 'invalid ID',
    text: header + 'R-1,Title,API,1',
    error: 'Data record 1: ID must use R- followed by three digits.',
  },
  {
    name: 'duplicate ID after valid record',
    text: header + 'R-101,First,API,1\nR-101,Second,Browser,2',
    error: 'Data record 2: ID must be unique.',
  },
  {
    name: 'empty title',
    text: header + 'R-101,   ,API,1',
    error: 'Data record 1: title must contain 1–100 characters.',
  },
  {
    name: 'title exceeds 100 characters',
    text: header + `R-101,${'a'.repeat(101)},API,1`,
    error: 'Data record 1: title must contain 1–100 characters.',
  },
  {
    name: 'unsupported title control',
    text: header + 'R-101,Ti\u0000tle,API,1',
    error: 'Data record 1: title contains an unsupported control character.',
  },
  {
    name: 'unknown category',
    text: header + 'R-101,Title,Other,1',
    error: 'Data record 1: category must be API, Accessibility or Browser.',
  },
  ...['0', '241', '1.5', '1e2', '01', ' 1', '-1'].map((minutes) => ({
    name: `invalid minutes ${JSON.stringify(minutes)}`,
    text: header + `R-101,Title,API,${minutes}`,
    error:
      'Data record 1: minutes must be a whole number from 1–240, without spaces or leading zeros.',
  })),
];
for (const scenario of rejected) {
  test(`FILE-08 atomic rejection: ${scenario.name}`, async ({ page }) => {
    await page.goto(csvRoute);
    await upload(page, scenario.text);
    await expect(page.getByRole('alert')).toHaveText(
      `practice.csv: ${scenario.error} No records were imported. Choose a corrected file.`,
    );
    await expect(input(page)).toHaveAttribute('aria-invalid', 'true');
    await expect(input(page)).toHaveAccessibleDescription(/No records were imported/);
    await expect(preview(page)).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Download preview CSV' })).toHaveCount(0);
  });
}

test('FILE-09 exactly 100 records and a 100-character title are accepted with known total', async ({
  page,
}) => {
  await page.goto(csvRoute);
  await upload(
    page,
    header +
      Array.from(
        { length: 100 },
        (_, i) => `R-${100 + i},${i === 0 ? 'a'.repeat(100) : 'Item ' + i},API,1`,
      ).join('\n'),
  );
  await expect(preview(page).getByRole('rowheader')).toHaveCount(100);
  await expect(preview(page).getByRole('rowheader').first()).toHaveText('R-100');
  await expect(preview(page).getByRole('rowheader').last()).toHaveText('R-199');
  await expect(preview(page).getByRole('cell').first()).toHaveText('a'.repeat(100));
  await expect(page.getByRole('status').filter({ hasText: 'Preview only' })).toHaveText(
    '100 records · 100 minutes total · Preview only',
  );
});

test('FILE-10 record 101 rejects the complete dataset', async ({ page }) => {
  await page.goto(csvRoute);
  await upload(
    page,
    header + Array.from({ length: 101 }, (_, i) => `R-${100 + i},Item ${i},API,1`).join('\n'),
  );
  await expect(page.getByRole('alert')).toContainText('Use at most 100 data records.');
  await expect(preview(page)).toHaveCount(0);
});

test('FILE-11 byte cap rejects 51201 bytes before parsing but allows 51200 through to validation', async ({
  page,
}) => {
  await page.goto(csvRoute);
  await upload(page, 'x'.repeat(51201));
  await expect(page.getByRole('alert')).toContainText(
    'File is too large. Maximum size is 50 KiB (51,200 bytes).',
  );
  await upload(page, 'x'.repeat(51200));
  await expect(page.getByRole('alert')).toContainText('CSV record 1: expected exactly 4 columns.');
  await expect(preview(page)).toHaveCount(0);
});

test('FILE-12 invalid UTF-8 is rejected rather than silently replacing characters', async ({
  page,
}) => {
  await page.goto(csvRoute);
  await input(page).setInputFiles({
    name: 'broken.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from([0xc3, 0x28]),
  });
  await expect(page.getByRole('alert')).toContainText('File must contain valid UTF-8 text.');
  await expect(preview(page)).toHaveCount(0);
});

test('FILE-13 extension is checked but operating-system MIME labels do not reject valid CSV', async ({
  page,
}) => {
  await page.goto(csvRoute);
  await upload(page, header + 'R-101,Title,API,1', 'wrong.txt');
  await expect(page.getByRole('alert')).toContainText('Choose a file with a .csv extension.');
  await input(page).setInputFiles({
    name: 'valid.csv',
    mimeType: 'application/octet-stream',
    buffer: Buffer.from(header + 'R-101,Title,API,1'),
  });
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(preview(page).getByRole('rowheader')).toHaveText(['R-101']);
});

test('FILE-14 invalid replacement removes the old preview and corrected replacement starts fresh', async ({
  page,
}) => {
  await page.goto(csvRoute);
  await input(page).setInputFiles(validFile);
  await expect(preview(page).getByRole('rowheader')).toHaveCount(3);
  await upload(page, header + 'R-101,Broken,API,0');
  await expect(page.getByRole('alert')).toContainText('minutes must be a whole number');
  await expect(preview(page)).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Download preview CSV' })).toHaveCount(0);
  await upload(page, header + 'R-401,Replacement,Browser,9');
  await expect(preview(page).getByRole('rowheader')).toHaveText(['R-401']);
  await expect(page.getByRole('status').filter({ hasText: 'Preview only' })).toHaveText(
    '1 record · 9 minutes total · Preview only',
  );
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('FILE-15 reset reuses the live status, clears the file, and restores chooser focus @critical', async ({
  page,
}) => {
  const contents = await readFile(validFile, 'utf8');
  await page.goto(csvRoute);
  const status = page.getByRole('status');
  await expect(status).toBeEmpty();
  const initialStatus = await status.elementHandle();
  await upload(page, contents, 'resources-valid.csv');
  await expect(preview(page)).toBeVisible();
  await expect(status).toHaveText('3 records · 80 minutes total · Preview only');
  expect(await status.evaluate((region, initial) => region === initial, initialStatus)).toBe(true);
  await page.getByRole('button', { name: 'Reset file' }).click();
  await expect(input(page)).toBeFocused();
  await expect(input(page)).toHaveValue('');
  await expect(preview(page)).toHaveCount(0);
  await expect(status).toHaveText('File selection and preview cleared.');
  expect(await status.evaluate((region, initial) => region === initial, initialStatus)).toBe(true);
  await upload(page, contents, 'resources-valid.csv');
  await expect(preview(page).getByRole('rowheader')).toHaveText(['R-201', 'R-202', 'R-203']);
  await expect(status).toHaveText('3 records · 80 minutes total · Preview only');
  await initialStatus.dispose();
});

test('FILE-16 reset clears rejected state without changing theme or another tab preview', async ({
  page,
}) => {
  await page.goto(csvRoute);
  await page.getByRole('radio', { name: 'Dark', exact: true }).check();
  const other = await page.context().newPage();
  try {
    await other.goto(csvRoute);
    await input(other).setInputFiles(validFile);
    await expect(preview(other)).toBeVisible();
    await upload(page, 'invalid');
    await expect(page.getByRole('alert')).toBeVisible();
    await page.getByRole('button', { name: 'Reset file' }).click();
    await expect(page.getByRole('alert')).toHaveCount(0);
    await expect(page.getByRole('radio', { name: 'Dark', exact: true })).toBeChecked();
    await expect(preview(other).getByRole('rowheader')).toHaveText(['R-201', 'R-202', 'R-203']);
  } finally {
    await other.close();
  }
});

for (const exit of ['reload', 'route exit'] as const) {
  test(`FILE-17 ${exit} discards selected file and preview`, async ({ page }) => {
    await page.goto(csvRoute);
    await input(page).setInputFiles(validFile);
    await expect(preview(page)).toBeVisible();
    if (exit === 'reload') await page.reload();
    else {
      await page.getByRole('link', { name: 'All playground exercises' }).click();
      await expect(page).toHaveURL('/lab?area=files#area-detail');
      await expect(
        page.getByRole('heading', { name: 'Playwright Playground', exact: true }),
      ).toBeVisible();
      await page.goBack();
    }
    await expect(input(page)).toHaveValue('');
    await expect(preview(page)).toHaveCount(0);
    await expect(
      page.getByText('No file preview yet. Choose or drop a CSV to begin.'),
    ).toBeVisible();
  });
}

test('FILE-18 titles render as inert text and export prefixes formula-like cells without stripping apostrophes', async ({
  page,
}, testInfo) => {
  await page.goto(csvRoute);
  await upload(
    page,
    header +
      [
        'R-101,=1+1,API,1',
        'R-102,  +2,API,1',
        'R-103,-2,API,1',
        'R-104,@SUM(A1),API,1',
        'R-105,"\tTitle",API,1',
        'R-106,＝2,API,1',
        "R-107,'=literal,API,1",
        'R-108,<b>literal</b>,API,1',
      ].join('\n'),
  );
  await expect(preview(page).getByRole('cell', { name: '<b>literal</b>', exact: true })).toHaveText(
    '<b>literal</b>',
  );
  const file = await saveDownload(page, 'Download preview CSV', testInfo);
  expect(file.text).toBe(
    quotedHeader +
      [
        '"R-101","\'=1+1","API","1"',
        '"R-102","\'  +2","API","1"',
        '"R-103","\'-2","API","1"',
        '"R-104","\'@SUM(A1)","API","1"',
        '"R-105","\'\tTitle","API","1"',
        '"R-106","\'＝2","API","1"',
        '"R-107","\'=literal","API","1"',
        '"R-108","<b>literal</b>","API","1"',
      ].join('\r\n') +
      '\r\n',
  );
  await input(page).setInputFiles(file.destination);
  await expect(
    preview(page).getByRole('row', { name: /R-101/ }).getByRole('cell').first(),
  ).toHaveText("'=1+1");
});

test('FILE-21 a maximum-length formula title round-trips with one stable protection prefix', async ({
  page,
}, testInfo) => {
  await page.goto(csvRoute);
  const title = '=' + 'a'.repeat(99);
  await upload(page, header + `R-101,${title},API,1`);
  const first = await saveDownload(page, 'Download preview CSV', testInfo);
  expect(first.text).toBe(quotedHeader + `"R-101","'${title}","API","1"\r\n`);
  await input(page).setInputFiles(first.destination);
  await expect(preview(page).getByRole('cell').first()).toHaveText(`'${title}`);
  await expect(page.getByRole('alert')).toHaveCount(0);
  const second = await saveDownload(page, 'Download preview CSV', testInfo);
  expect(second.text).toBe(first.text);
});

test('FILE-19 catalog launches the file exercise with route title and heading focus', async ({
  page,
}) => {
  await page.goto('/lab');
  await catalogAreaButton(page, 'Files').click();
  await page.getByRole('link', { name: 'Try CSV import and preview' }).click();
  await expect(page).toHaveURL(csvRoute);
  await expect(page).toHaveTitle('Jordan Lowder — Resource CSV');
  await expect(page.getByRole('heading', { name: 'Resource CSV', exact: true })).toBeFocused();
});

test('FILE-20 keyboard file selection and reset work at 320px without page overflow', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto(csvRoute);
  const pending = page.waitForEvent('filechooser');
  await input(page).press('Enter');
  await (await pending).setFiles(validFile);
  await expect(preview(page).getByRole('rowheader')).toHaveText(['R-201', 'R-202', 'R-203']);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
  await input(page).press('Tab');
  await expect(page.getByRole('button', { name: 'Reset file' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(input(page)).toBeFocused();
  await expect(input(page)).toHaveValue('');
  await expect(preview(page)).toHaveCount(0);
});

test('FILE-22 dropping a CSV replaces the chooser selection and preview together @critical', async ({
  page,
}) => {
  await page.goto(csvRoute);
  await upload(page, header + 'R-099,Old preview,API,7\n', 'previous.csv');
  await expect(preview(page).getByRole('rowheader')).toHaveText(['R-099']);

  await dropZone(page).drop({ files: validFile });

  await expect(page).toHaveURL(csvRoute);
  await expect(input(page)).toHaveValue(/resources-valid\.csv$/);
  await expect(preview(page).getByRole('rowheader')).toHaveText(['R-201', 'R-202', 'R-203']);
  await expect(page.getByRole('status').filter({ hasText: 'Preview only' })).toHaveText(
    '3 records · 80 minutes total · Preview only',
  );
});

test('FILE-23 a multiple-file drop rejects the whole batch and leaves the chooser usable', async ({
  page,
}) => {
  await page.goto(csvRoute);
  await input(page).setInputFiles(validFile);
  await expect(preview(page)).toBeVisible();

  await dropZone(page).drop({
    files: [
      {
        name: 'first.csv',
        mimeType: 'text/csv',
        buffer: Buffer.from(header + 'R-301,First,API,5\n'),
      },
      {
        name: 'second.csv',
        mimeType: 'text/csv',
        buffer: Buffer.from(header + 'R-302,Second,API,10\n'),
      },
    ],
  });
  await expect(page.getByRole('alert')).toContainText('Drop exactly one CSV file.');
  await expect(input(page)).toHaveValue('');
  await expect(input(page)).toHaveAttribute('aria-invalid', 'true');
  await expect(preview(page)).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Download preview CSV' })).toHaveCount(0);

  await input(page).setInputFiles(validFile);
  await expect(preview(page).getByRole('rowheader')).toHaveText(['R-201', 'R-202', 'R-203']);
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('FILE-24 dropping a text link keeps the current preview and URL', async ({ page }) => {
  await page.goto(csvRoute);
  await input(page).setInputFiles(validFile);
  await expect(preview(page)).toBeVisible();

  const link = new URL(library, page.url()).href;
  await dropZone(page).drop({ data: { 'text/uri-list': link, 'text/plain': link } });

  await expect(page).toHaveURL(csvRoute);
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(preview(page).getByRole('rowheader')).toHaveText(['R-201', 'R-202', 'R-203']);
  await expect(page.getByRole('link', { name: 'Download preview CSV' })).toBeVisible();
});

test('FILE-25 library export releases old download URLs on filter and route changes @critical', async ({
  page,
}, testInfo) => {
  await page.goto(`${library}?category=API`);
  const exportLink = page.getByRole('link', { name: 'Export matching resources' });

  async function exportAddress() {
    await expect(exportLink).toHaveAttribute('href', /^blob:/);
    const href = await exportLink.getAttribute('href');
    if (!href?.startsWith('blob:')) throw new Error('Expected a browser Blob URL.');
    return href;
  }

  function readBlob(url: string) {
    return page.evaluate(
      (href) =>
        fetch(href).then(
          (response) => response.text(),
          () => null,
        ),
      url,
    );
  }

  const initialAddress = await exportAddress();
  const initialBytes =
    quotedHeader +
    '"R-001","API response checks","API","30"\r\n' +
    '"R-004","API authentication","API","45"\r\n' +
    '"R-007","API error recovery","API","20"\r\n' +
    '"R-010","Contract validation","API","60"\r\n';
  expect(await readBlob(initialAddress)).toBe(initialBytes);
  const download = await saveDownload(page, 'Export matching resources', testInfo);
  expect(download.text).toBe(initialBytes);

  await page.getByLabel('Category', { exact: true }).selectOption('Accessibility');
  await expect(exportLink).toHaveAttribute('href', initialAddress);
  await page.getByRole('button', { name: 'Apply filters' }).press('Enter');
  await expect(page).toHaveURL(`${library}?category=Accessibility`);
  await expect(exportLink).not.toHaveAttribute('href', initialAddress);
  const replacementAddress = await exportAddress();
  expect(await readBlob(replacementAddress)).toBe(
    quotedHeader +
      '"R-002","Accessible forms","Accessibility","45"\r\n' +
      '"R-005","Keyboard navigation","Accessibility","20"\r\n' +
      '"R-008","Accessible tables","Accessibility","30"\r\n' +
      '"R-011","Focus management","Accessibility","45"\r\n',
  );
  expect(await readBlob(initialAddress)).toBeNull();

  const visitedAt = await page.evaluate(() => performance.timeOrigin);
  await page.getByRole('link', { name: 'Preview a CSV file' }).press('Enter');
  await expect(page).toHaveURL(csvRoute);
  await expect(input(page)).toBeVisible();
  expect(await page.evaluate(() => performance.timeOrigin)).toBe(visitedAt);
  await expect.poll(() => readBlob(replacementAddress)).toBeNull();
  expect(await readFile(download.destination, 'utf8')).toBe(initialBytes);
});

for (const state of ['initial', 'ready', 'empty', 'rejected'] as const) {
  for (const theme of ['Light', 'Dark'] as const) {
    test(`FILE-AXE ${state} / ${theme} / ${theme === 'Dark' ? 375 : 1440}px @a11y`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: theme === 'Dark' ? 375 : 1440, height: 900 });
      await page.goto(csvRoute);
      await page.getByRole('radio', { name: theme, exact: true }).check();
      if (state === 'ready') {
        await input(page).setInputFiles(validFile);
        await expect(preview(page)).toBeVisible();
      }
      if (state === 'empty') {
        await upload(page, header);
        await expect(
          page.getByText('The file contains a header and no resource records.'),
        ).toBeVisible();
      }
      if (state === 'rejected') {
        await upload(page, 'invalid');
        await expect(page.getByRole('alert')).toBeVisible();
      }
      expect((await scanAccessibility(page, { bestPractice: true })).violations).toEqual([]);
    });
  }
}
