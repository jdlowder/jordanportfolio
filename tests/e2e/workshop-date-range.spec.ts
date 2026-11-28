import { catalogAreaButton } from '../fixtures/catalog';
import { scanAccessibility } from '../fixtures/accessibility';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

const path = '/lab/interactive/workshop-date-range';
const arrival = (page: Page) => page.getByLabel('Arrival date', { exact: true });
const departure = (page: Page) => page.getByLabel('Departure date', { exact: true });
const confirm = (page: Page) => page.getByRole('button', { name: 'Confirm dates' });
const range = (page: Page) => page.getByRole('region', { name: 'Last confirmed range' });

test('DATE-01 the catalog opens the native date exercise and focuses its heading', async ({
  page,
}) => {
  await page.goto('/lab');
  await catalogAreaButton(page, 'Interactive UI').press('Enter');
  await page.getByRole('link', { name: 'Try native date range controls' }).click();
  await expect(page).toHaveURL(path);
  await expect(
    page.getByRole('heading', { name: 'Workshop date range', exact: true }),
  ).toBeFocused();
  await expect(arrival(page)).toHaveAttribute('type', 'date');
  await expect(departure(page)).toHaveAttribute('type', 'date');
  await expect(arrival(page)).toHaveValue('');
  await expect(departure(page)).toHaveValue('');
  await expect(arrival(page)).toHaveAttribute('aria-required', 'true');
  await expect(departure(page)).toHaveAttribute('aria-required', 'true');
  await expect(arrival(page).and(page.locator(':invalid'))).toHaveCount(0);
  await expect(departure(page).and(page.locator(':invalid'))).toHaveCount(0);
});

test.describe('date-only calculations outside UTC', () => {
  test.use({ timezoneId: 'America/Los_Angeles' });
  test('DATE-02 confirms the exact dates and three nights across Leap Day @critical', async ({
    page,
  }) => {
    await page.goto(path);
    await arrival(page).fill('2028-02-28');
    await expect(departure(page)).toHaveAttribute('min', '2028-02-29');
    await expect(departure(page)).toHaveAttribute('max', '2028-03-04');
    await departure(page).fill('2028-03-02');
    await confirm(page).press('Enter');
    await expect(range(page).getByRole('status')).toHaveText(
      '3 nights confirmed. Arrival Feb 28, 2028. Departure Mar 2, 2028.',
    );
    await expect(range(page).getByRole('definition')).toHaveText(['Feb 28, 2028', 'Mar 2, 2028']);
    await expect(range(page).getByText('Feb 28, 2028', { exact: true })).toHaveAttribute(
      'datetime',
      '2028-02-28',
    );
    await expect(range(page).getByText('Mar 2, 2028', { exact: true })).toHaveAttribute(
      'datetime',
      '2028-03-02',
    );
  });
});

test('DATE-03 an empty or out-of-window arrival is explained before checking departure', async ({
  page,
}) => {
  await page.goto(path);
  for (const value of ['', '2028-02-24', '2028-03-05']) {
    await arrival(page).fill(value);
    await confirm(page).press('Enter');
    await expect(arrival(page)).toBeFocused();
    await expect(arrival(page)).toHaveAccessibleDescription(
      'Choose an arrival date from February 25 through March 4, 2028.',
    );
    await expect(arrival(page)).toHaveValue(value);
    await expect(range(page).getByRole('status')).toHaveText('No dates confirmed yet.');
  }
});

test('DATE-04 changing arrival updates bounds without replacing the last confirmation', async ({
  page,
}) => {
  await page.goto(path);
  await arrival(page).fill('2028-02-28');
  await departure(page).fill('2028-03-02');
  await confirm(page).click();
  await expect(range(page).getByRole('status')).toContainText('3 nights confirmed.');

  await arrival(page).fill('2028-02-25');
  await expect(departure(page)).toHaveAttribute('min', '2028-02-26');
  await expect(departure(page)).toHaveAttribute('max', '2028-03-01');
  await expect(departure(page)).toHaveValue('2028-03-02');
  await confirm(page).press('Enter');
  await expect(departure(page)).toBeFocused();
  await expect(departure(page)).toHaveAccessibleDescription(
    'Choose a departure date from Feb 26, 2028 through Mar 1, 2028.',
  );
  await expect(range(page).getByRole('definition')).toHaveText(['Feb 28, 2028', 'Mar 2, 2028']);

  await departure(page).fill('2028-03-01');
  await confirm(page).press('Enter');
  await expect(departure(page)).toHaveAttribute('aria-invalid', 'false');
  await expect(range(page).getByRole('status')).toContainText('5 nights confirmed.');
  await expect(range(page).getByRole('definition')).toHaveText(['Feb 25, 2028', 'Mar 1, 2028']);
});

test('DATE-05 the last arrival accepts only a one-night stay and reset clears the result', async ({
  page,
}) => {
  await page.goto(path);
  await arrival(page).fill('2028-03-04');
  await expect(departure(page)).toHaveAttribute('min', '2028-03-05');
  await expect(departure(page)).toHaveAttribute('max', '2028-03-05');
  await departure(page).fill('2028-03-04');
  await confirm(page).click();
  await expect(departure(page)).toBeFocused();
  await expect(range(page).getByRole('status')).toHaveText('No dates confirmed yet.');
  await departure(page).fill('2028-03-05');
  await confirm(page).click();
  await expect(range(page).getByRole('status')).toContainText('1 night confirmed.');
  await page.getByRole('button', { name: 'Reset exercise' }).press('Enter');
  await expect(arrival(page)).toBeFocused();
  await expect(arrival(page)).toHaveValue('');
  await expect(departure(page)).toHaveValue('');
  await expect(departure(page)).toHaveAttribute('min', '2028-02-26');
  await expect(departure(page)).toHaveAttribute('max', '2028-03-05');
  await expect(range(page).getByRole('status')).toHaveText('No dates confirmed yet.');
});

test('DATE-06 reset clears the invalid state before returning focus @critical', async ({
  page,
}) => {
  await page.goto(path);
  const field = arrival(page);
  await field.fill('2028-02-24');
  await confirm(page).press('Enter');
  await expect(field).toHaveAttribute('aria-invalid', 'true');
  const reset = page.getByRole('button', { name: 'Reset exercise' });
  await reset.focus();
  await field.evaluate((element) => {
    if (!(element instanceof HTMLInputElement)) throw new Error('Arrival must be a native input.');
    element.addEventListener(
      'focus',
      () => {
        element.dataset.resetFocus = `${element.value}|${element.getAttribute('aria-invalid')}|${element.getAttribute('aria-describedby')}`;
      },
      { once: true },
    );
  });
  await reset.press('Enter');
  await expect(field).toBeFocused();
  await expect(field).toHaveAttribute('data-reset-focus', '|false|arrival-hint');
});

test('DATE-07 submitting from Arrival exposes the correction when focus stays put', async ({
  page,
}) => {
  await page.goto(path);
  await arrival(page).press('Enter');
  await expect(arrival(page)).toBeFocused();
  await expect(arrival(page)).toHaveAttribute('aria-invalid', 'true');
  await expect(page.getByRole('alert')).toHaveText(
    'Choose an arrival date from February 25 through March 4, 2028.',
  );
});

test('DATE-AXE a departure error is accessible in dark mode at 320px @a11y', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 750 });
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto(path);
  await arrival(page).fill('2028-02-29');
  await confirm(page).press('Enter');
  await expect(departure(page)).toHaveAccessibleDescription(
    'Choose a departure date from Mar 1, 2028 through Mar 5, 2028.',
  );
  const result = await scanAccessibility(page, { bestPractice: true });
  expect(result.violations).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
