import { catalogAreaButton } from '../fixtures/catalog';
import { scanAccessibility } from '../fixtures/accessibility';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

const path = '/lab/tables/session-capacity';
const clinic = 'Test design clinic';
const accessibility = 'Accessibility lab';
const release = 'Release review';
const select = (page: Page, name: string) => page.getByRole('checkbox', { name: `Select ${name}` });
const edit = (page: Page, name: string) =>
  page.getByRole('button', { name: `Edit seats for ${name}` });
const seats = (page: Page, name: string) =>
  page.getByRole('textbox', { name: `Seats for ${name}` });
const row = (page: Page, name: string) =>
  page.getByRole('row').filter({ has: page.getByRole('rowheader', { name, exact: true }) });
const selection = (page: Page) =>
  page.getByRole('status').filter({ hasText: 'Selected sessions:' });

test('CAPACITY-01 the table catalog opens the practice table with its initial rows', async ({
  page,
}) => {
  await page.goto('/lab');
  await catalogAreaButton(page, 'Tables').press('Enter');
  await page.getByRole('link', { name: 'Try row selection and capacity editing' }).click();
  await expect(page).toHaveURL(path);
  await expect(page.getByRole('heading', { name: 'Session capacity', exact: true })).toBeFocused();
  await expect(page.getByRole('rowheader')).toHaveText([clinic, accessibility, release]);
  await expect(selection(page)).toHaveText('Selected sessions: 0. Total seats: 0.');
});

test('CAPACITY-02 selection totals count exact rows and subtract deselected capacity', async ({
  page,
}) => {
  await page.goto(path);
  await select(page, clinic).check();
  await select(page, release).check();
  await expect(selection(page)).toHaveText('Selected sessions: 2. Total seats: 36.');
  await select(page, clinic).uncheck();
  await expect(selection(page)).toHaveText('Selected sessions: 1. Total seats: 24.');
  await expect(select(page, accessibility)).not.toBeChecked();
});

test('the native select-all control reflects mixed selection and toggles exact totals @critical', async ({
  page,
}) => {
  await page.goto(path);
  const all = page.getByRole('checkbox', { name: 'Select all sessions', exact: true });
  await expect(all).not.toBeChecked();
  await expect(all).toHaveJSProperty('indeterminate', false);
  await select(page, accessibility).check();
  await expect(all).toBeChecked({ indeterminate: true });
  await expect(selection(page)).toHaveText('Selected sessions: 1. Total seats: 18.');

  await all.press('Space');
  await expect(all).toBeFocused();
  await expect(all).toBeChecked();
  for (const name of [clinic, accessibility, release])
    await expect(select(page, name)).toBeChecked();
  await expect(selection(page)).toHaveText('Selected sessions: 3. Total seats: 54.');

  await select(page, release).uncheck();
  await expect(all).toBeChecked({ indeterminate: true });
  await expect(selection(page)).toHaveText('Selected sessions: 2. Total seats: 30.');
  await all.press('Space');
  await expect(selection(page)).toHaveText('Selected sessions: 3. Total seats: 54.');
  await page.keyboard.press('Space');
  await expect(all).toBeFocused();
  await expect(all).not.toBeChecked();
  await expect(all).toHaveJSProperty('indeterminate', false);
  for (const name of [clinic, accessibility, release])
    await expect(select(page, name)).not.toBeChecked();
  await expect(selection(page)).toHaveText('Selected sessions: 0. Total seats: 0.');
});

test('CAPACITY-03 keyboard save replaces only the edited capacity and updates the committed total @critical', async ({
  page,
}) => {
  await page.goto(path);
  await select(page, clinic).check();
  await select(page, accessibility).check();
  await edit(page, clinic).press('Enter');
  const field = seats(page, clinic);
  await expect(field).toBeFocused();
  await expect(field).toHaveValue('12');
  await expect(edit(page, accessibility)).toBeDisabled();
  await field.fill('15');
  await expect(selection(page)).toHaveText('Selected sessions: 2. Total seats: 30.');
  await field.press('Enter');
  await expect(edit(page, clinic)).toBeFocused();
  await expect(selection(page)).toHaveText('Selected sessions: 2. Total seats: 33.');
  await expect(row(page, clinic).getByText('15', { exact: true })).toBeVisible();
  await expect(row(page, accessibility).getByText('18', { exact: true })).toBeVisible();
  await expect(row(page, release).getByText('24', { exact: true })).toBeVisible();
});

test('CAPACITY-04 invalid numeric input preserves the draft and total until a valid save', async ({
  page,
}) => {
  await page.goto(path);
  await select(page, clinic).check();
  await edit(page, clinic).click();
  const field = seats(page, clinic);
  for (const invalid of ['0', '61', '1.5', '2e1', '59    1']) {
    await field.fill(invalid);
    await page.getByRole('button', { name: 'Save capacity' }).click();
    await expect(field).toBeFocused();
    await expect(field).toHaveValue(invalid);
    await expect(field).toHaveAccessibleDescription('Enter a whole number from 1 to 60.');
    await expect(selection(page)).toHaveText('Selected sessions: 1. Total seats: 12.');
  }
  await field.fill('60');
  await field.press('Enter');
  await expect(selection(page)).toHaveText('Selected sessions: 1. Total seats: 60.');
  await expect(page.getByRole('alert')).toHaveCount(0);
});

for (const method of ['Escape', 'Cancel edit'] as const) {
  test(`CAPACITY-05 ${method} discards the draft and restores the edit control`, async ({
    page,
  }) => {
    await page.goto(path);
    await edit(page, clinic).click();
    const field = seats(page, clinic);
    await field.fill('45');
    if (method === 'Escape') await field.press('Escape');
    else await page.getByRole('button', { name: method }).click();
    await expect(edit(page, clinic)).toBeFocused();
    await expect(row(page, clinic).getByText('12', { exact: true })).toBeVisible();
    await expect(page.getByText('Test design clinic edit canceled.')).toBeVisible();
  });
}

test('CAPACITY-06 reset clears a saved edit, a new draft and selections while preserving appearance', async ({
  page,
}) => {
  await page.goto(path);
  await page.getByRole('radio', { name: 'Dark', exact: true }).check();
  await select(page, clinic).check();
  await edit(page, clinic).click();
  await seats(page, clinic).fill('25');
  await seats(page, clinic).press('Enter');
  await edit(page, release).click();
  await seats(page, release).fill('17');
  const reset = page.getByRole('button', { name: 'Reset exercise' });
  await reset.press('Enter');
  await expect(reset).toBeFocused();
  await expect(row(page, clinic).getByText('12', { exact: true })).toBeVisible();
  await expect(row(page, release).getByText('24', { exact: true })).toBeVisible();
  await expect(selection(page)).toHaveText('Selected sessions: 0. Total seats: 0.');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
});

test('CAPACITY-AXE an invalid inline editor remains accessible in a narrow dark layout @a11y', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 750 });
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto(path);
  await edit(page, clinic).press('Enter');
  await seats(page, clinic).fill('61');
  await seats(page, clinic).press('Enter');
  await expect(page.getByRole('alert')).toBeVisible();
  const results = await scanAccessibility(page, { bestPractice: true });
  expect(results.violations).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
