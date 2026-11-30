import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { scanAccessibility } from '../fixtures/accessibility';

const route = '/lab/tables/workshop-attendance';
const leapDay = `${route}?from=2028-02-29&through=2028-02-29`;
const csvHeader = '"from","through","track","sessions","attended","seats"\r\n';
const table = (page: Page) => page.getByRole('table', { name: 'Attendance by track' });
const track = (page: Page, name: string) =>
  table(page)
    .getByRole('row')
    .filter({ has: page.getByRole('rowheader', { name, exact: true }) });
const startDate = (page: Page) => page.getByLabel('Start date', { exact: true });
const endDate = (page: Page) => page.getByLabel('End date', { exact: true });
const apply = (page: Page) => page.getByRole('button', { name: 'Apply dates' });
const reset = (page: Page) => page.getByRole('button', { name: 'Reset dates' });
const download = (page: Page) => page.getByRole('link', { name: 'Download attendance CSV' });

test('the Tables catalog opens the default attendance report with exact grouped totals', async ({
  page,
}) => {
  await page.goto('/lab?area=tables');
  await page.getByRole('link', { name: 'Try the workshop attendance report' }).press('Enter');
  await expect(page).toHaveURL(route);
  await expect(page).toHaveTitle('Jordan Lowder — Workshop attendance');
  await expect(page.getByRole('heading', { name: 'Workshop attendance' })).toBeFocused();
  await expect(startDate(page)).toHaveAccessibleDescription(
    'Choose both dates from February 28 through March 3, 2028. Both endpoints count.',
  );
  await expect(table(page).getByRole('rowheader')).toHaveText([
    'Accessibility review',
    'Browser testing',
    'Data validation',
    'All tracks',
  ]);
  await expect(track(page, 'Accessibility review').getByRole('cell')).toHaveText(['2', '24', '32']);
  await expect(track(page, 'Browser testing').getByRole('cell')).toHaveText(['2', '20', '24']);
  await expect(track(page, 'Data validation').getByRole('cell')).toHaveText(['2', '6', '18']);
  await expect(track(page, 'All tracks').getByRole('cell')).toHaveText(['6', '50', '74']);
});

test('applied calendar dates include both ends and restore the same report through history @critical', async ({
  page,
}) => {
  await page.goto(leapDay);
  await expect(startDate(page)).toHaveValue('2028-02-29');
  await expect(endDate(page)).toHaveValue('2028-02-29');
  const historyStatus = page.getByRole('status');
  await expect(historyStatus).toBeEmpty();
  await expect(track(page, 'All tracks').getByRole('cell')).toHaveText(['2', '27', '32']);
  await startDate(page).fill('2028-02-28');
  await expect(track(page, 'All tracks').getByRole('cell')).toHaveText(['2', '27', '32']);
  await apply(page).press('Enter');
  await expect(page).toHaveURL(`${route}?through=2028-02-29`);
  await expect(page.getByRole('heading', { name: 'Report results' })).toBeFocused();
  await expect(track(page, 'All tracks').getByRole('cell')).toHaveText(['3', '35', '44']);
  await expect(historyStatus).toHaveText('3 sessions · 35 of 44 seats filled.');
  await download(page).focus();
  await page.goBack();
  await expect(page).toHaveURL(leapDay);
  await expect(startDate(page)).toHaveValue('2028-02-29');
  await expect(track(page, 'All tracks').getByRole('cell')).toHaveText(['2', '27', '32']);
  await expect(download(page)).toBeFocused();
  await expect(historyStatus).toHaveText(
    'Restored 2028-02-29 through 2028-02-29. 2 sessions · 27 of 32 seats filled.',
  );
  await page.reload();
  await expect(endDate(page)).toHaveValue('2028-02-29');
  await expect(track(page, 'All tracks').getByRole('cell')).toHaveText(['2', '27', '32']);
  await expect(historyStatus).toBeEmpty();
});

test('applying dates focuses results and announces even identical totals @critical', async ({
  page,
}) => {
  await page.goto(route);
  const heading = page.getByRole('heading', { name: 'Report results', exact: true });
  const status = page.getByRole('status');
  await expect(status).toBeEmpty();
  await startDate(page).fill('2028-02-29');
  await endDate(page).fill('2028-02-29');
  await apply(page).press('Enter');
  await expect(page).toHaveURL(leapDay);
  await expect(heading).toBeFocused();
  await expect(status).toHaveText('2 sessions · 27 of 32 seats filled.');
  await apply(page).press('Enter');
  await expect(heading).toBeFocused();
  await expect(status).toHaveText('Report results. 2 sessions · 27 of 32 seats filled.');
  await apply(page).press('Enter');
  await expect(heading).toBeFocused();
  await expect(status).toHaveText('2 sessions · 27 of 32 seats filled.');
  await startDate(page).fill('2028-03-02');
  await endDate(page).fill('2028-03-02');
  await apply(page).press('Enter');
  await expect(heading).toBeFocused();
  await expect(status).toHaveText('No sessions in this range.');
  await page.goBack();
  await expect(page).toHaveURL(leapDay);
  await page.goBack();
  await expect(page).toHaveURL(route);

  await startDate(page).fill('2028-03-01');
  await endDate(page).fill('2028-03-01');
  await apply(page).press('Enter');
  await expect(status).toHaveText('1 session · 6 of 10 seats filled.');
  await endDate(page).fill('2028-03-02');
  await apply(page).press('Enter');
  await expect(page).toHaveURL(`${route}?from=2028-03-01&through=2028-03-02`);
  await expect(heading).toBeFocused();
  await expect(status).toHaveText('Report results. 1 session · 6 of 10 seats filled.');
});

test('invalid date drafts keep the applied rows and reset restores the published date window', async ({
  page,
}) => {
  await page.goto(route);
  await startDate(page).fill('2028-03-03');
  await endDate(page).fill('2028-02-28');
  await apply(page).press('Enter');
  await expect(endDate(page)).toBeFocused();
  await expect(endDate(page)).toHaveAttribute('aria-invalid', 'true');
  await expect(endDate(page)).toHaveAccessibleDescription(
    /^Choose an end date on or after the start date\./,
  );
  await expect(startDate(page)).toHaveValue('2028-03-03');
  await expect(endDate(page)).toHaveValue('2028-02-28');
  await expect(page).toHaveURL(route);
  await expect(track(page, 'All tracks').getByRole('cell')).toHaveText(['6', '50', '74']);
  await reset(page).press('Enter');
  await expect(page.getByRole('heading', { name: 'Report results' })).toBeFocused();
  await expect(page.getByRole('status')).toHaveText('6 sessions · 50 of 74 seats filled.');
  await expect(startDate(page)).toHaveValue('2028-02-28');
  await expect(endDate(page)).toHaveValue('2028-03-03');
  await expect(endDate(page)).not.toHaveAttribute('aria-invalid');
});

test('an impossible calendar date in a direct URL restores the default without an extra history entry', async ({
  page,
}) => {
  await page.goto('/lab?area=tables');
  await page.goto(`${route}?from=2028-02-30&through=2028-03-01&unrelated=1`);
  await expect(page).toHaveURL(route);
  await expect(track(page, 'All tracks').getByRole('cell')).toHaveText(['6', '50', '74']);
  await page.goBack();
  await expect(page).toHaveURL('/lab?area=tables');
});

test('the CSV contains only the applied groups and total even while new dates are drafted @critical', async ({
  page,
}, testInfo) => {
  await page.goto(leapDay);
  await endDate(page).fill('2028-03-03');
  const pending = page.waitForEvent('download');
  await download(page).press('Enter');
  const file = await pending;
  expect(file.suggestedFilename()).toBe('synthetic-workshop-attendance.csv');
  const destination = testInfo.outputPath(file.suggestedFilename());
  await file.saveAs(destination);
  expect(await readFile(destination, 'utf8')).toBe(
    csvHeader +
      '"2028-02-29","2028-02-29","Accessibility review","1","15","20"\r\n' +
      '"2028-02-29","2028-02-29","Browser testing","1","12","12"\r\n' +
      '"2028-02-29","2028-02-29","All tracks","2","27","32"\r\n',
  );
});

test('a day with no sessions has an explicit empty result and a header-only CSV', async ({
  page,
}, testInfo) => {
  await page.goto(`${route}?from=2028-03-02&through=2028-03-02`);
  await expect(page.getByRole('status')).toBeEmpty();
  await expect(table(page)).toHaveCount(0);
  const pending = page.waitForEvent('download');
  await download(page).click();
  const file = await pending;
  const destination = testInfo.outputPath(file.suggestedFilename());
  await file.saveAs(destination);
  expect(await readFile(destination, 'utf8')).toBe(csvHeader);
  await reset(page).press('Enter');
  await expect(page).toHaveURL(route);
  await expect(startDate(page)).toHaveValue('2028-02-28');
  await expect(track(page, 'All tracks').getByRole('cell')).toHaveText(['6', '50', '74']);
});

test('the seat fill comparison follows applied groups and distinguishes zero from an empty report @critical', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 760 });
  await page.goto(leapDay);
  const disclosure = page.getByText('Compare seat fill by track', { exact: true });
  const list = page.getByRole('list', { name: 'Seat fill by track' });
  const items = list.getByRole('listitem');
  await expect(list).toBeHidden();
  await disclosure.press('Enter');
  await expect(disclosure).toBeFocused();
  await expect(items).toHaveText([
    /Accessibility review\s*15 of 20 seats filled · 75%/,
    /Browser testing\s*12 of 12 seats filled · 100%/,
  ]);
  const barFill = (countText: string) =>
    items
      .filter({ hasText: countText })
      .locator('[aria-hidden="true"]')
      .evaluate(
        (bar) => (bar.firstElementChild?.getBoundingClientRect().width ?? NaN) / bar.clientWidth,
      );
  expect(await barFill('15 of 20 seats filled')).toBeCloseTo(0.75, 2);
  expect(await barFill('12 of 12 seats filled')).toBeCloseTo(1, 2);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);

  await startDate(page).fill('2028-03-03');
  await endDate(page).fill('2028-03-03');
  await expect(list.getByText('15 of 20 seats filled · 75%')).toBeVisible();
  await apply(page).press('Enter');
  await expect(items).toHaveText([
    /Accessibility review\s*9 of 12 seats filled · 75%/,
    /Data validation\s*0 of 8 seats filled · 0%/,
  ]);
  expect(await barFill('0 of 8 seats filled')).toBe(0);
  await expect(track(page, 'Data validation').getByRole('cell')).toHaveText(['1', '0', '8']);

  await startDate(page).fill('2028-03-02');
  await endDate(page).fill('2028-03-02');
  await apply(page).press('Enter');
  await expect(list).toHaveCount(0);
  await expect(page.getByText('No tracks to compare for the applied dates.')).toBeVisible();
  await disclosure.focus();
  await page.goBack();
  await expect(disclosure).toBeFocused();
  await expect(list.getByText('0 of 8 seats filled · 0%')).toBeVisible();
});

test('the narrow dark report keeps overflow inside its named keyboard-scrollable table', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 760 });
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto(route);
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(table(page)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  const scroll = page.getByRole('region', { name: 'Attendance table scroll area' });
  expect(await scroll.evaluate((element) => element.scrollWidth > element.clientWidth)).toBe(true);
  await reset(page).focus();
  await page.keyboard.press('Tab');
  await expect(scroll).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect.poll(() => scroll.evaluate((element) => element.scrollLeft)).toBeGreaterThan(0);

  await page.setViewportSize({ width: 560, height: 760 });
  expect(await scroll.evaluate((element) => element.scrollWidth)).toBe(
    await scroll.evaluate((element) => element.clientWidth),
  );
});

test('the narrow dark attendance report passes the full-page accessibility scan @a11y', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 760 });
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto(route);
  // Keep the scan in its own page lifecycle because Firefox 159 has an ARIA reflection crash.
  await expect(
    page.getByText('6 sessions · 50 of 74 seats filled.', { exact: true }),
  ).toBeVisible();
  await page.getByText('Compare seat fill by track', { exact: true }).press('Enter');
  await expect(page.getByRole('list', { name: 'Seat fill by track' })).toBeVisible();
  expect((await scanAccessibility(page)).violations).toEqual([]);
});
