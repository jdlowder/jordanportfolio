import { catalogAreaButton } from '../fixtures/catalog';
import { scanAccessibility } from '../fixtures/accessibility';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

const path = '/lab/browser/regional-schedule';
const region = (page: Page) => page.getByRole('combobox', { name: 'Region' });
const useLocation = (page: Page) => page.getByRole('button', { name: 'Use my location' });
const reset = (page: Page) => page.getByRole('button', { name: 'Reset exercise' });

test('REGION-01 the catalog opens the default schedule and focuses its heading', async ({
  page,
}) => {
  await page.goto('/lab');
  await catalogAreaButton(page, 'Browser behavior').press('Enter');
  await page.getByRole('link', { name: 'Try regional times and location permissions' }).click();
  await expect(page).toHaveURL(path);
  await expect(page.getByRole('heading', { name: 'Regional schedule', exact: true })).toBeFocused();
  await expect(region(page)).toHaveValue('Phoenix');
  await expect(page.getByText(/Jul 15.*7:30 PM/)).toBeVisible();
});

test('REGION-02 a granted browser location selects London and converts both instants @critical', async ({
  page,
  context,
  baseURL,
}) => {
  await context.setGeolocation({ latitude: 51.51, longitude: -0.13 });
  await context.grantPermissions(['geolocation'], { origin: baseURL });
  await page.goto(path);
  await expect(region(page)).toHaveValue('Phoenix');
  await useLocation(page).press('Enter');
  await expect(page.getByRole('status')).toHaveText('Location matched London.');
  await expect(region(page)).toHaveValue('London');
  const schedule = page.getByRole('region', { name: 'London schedule' });
  await expect(
    schedule.getByRole('listitem').filter({ hasText: 'Test design clinic' }),
  ).toContainText(/Jul 16.*3:30 AM/);
  await expect(schedule.getByRole('listitem').filter({ hasText: 'Release review' })).toContainText(
    /Jul 16.*5:00 AM/,
  );
});

test('REGION-03 a document policy denial preserves the region and permits manual recovery', async ({
  page,
  context,
  baseURL,
}) => {
  await context.setGeolocation({ latitude: 33.45, longitude: -112.07 });
  await context.grantPermissions(['geolocation'], { origin: baseURL });
  await page.route(`**${path}`, async (route) => {
    const response = await route.fetch();
    await route.fulfill({
      response,
      headers: { ...response.headers(), 'permissions-policy': 'geolocation=()' },
    });
  });
  await page.goto(path);
  await region(page).selectOption('London');
  await useLocation(page).click();
  await expect(page.getByRole('status')).toHaveText(
    'Location access was denied. Choose a region manually.',
  );
  await expect(region(page)).toHaveValue('London');
  await region(page).selectOption('New York');
  await expect(page.getByRole('heading', { name: 'New York schedule' })).toBeVisible();
  await expect(page.getByRole('status')).toBeEmpty();
});

test('REGION-04 a real browser position outside the practice areas preserves the selection', async ({
  page,
  context,
  baseURL,
}) => {
  await context.setGeolocation({ latitude: 35.68, longitude: 139.69 });
  await context.grantPermissions(['geolocation'], { origin: baseURL });
  await page.goto(path);
  await region(page).selectOption('New York');
  await useLocation(page).click();
  await expect(page.getByRole('status')).toHaveText(
    'No practice region matches this location. Choose a region manually.',
  );
  await expect(region(page)).toHaveValue('New York');
});

for (const action of ['manual selection', 'reset', 'cancellation'] as const) {
  test(`REGION-05 ${action} invalidates a pending location response @fault`, async ({ page }) => {
    await page.addInitScript(() => {
      navigator.geolocation.getCurrentPosition = (success) => {
        // A test-only event delivers London after the visitor has moved on.
        window.addEventListener(
          'resolve-test-position',
          () =>
            success({
              coords: {
                latitude: 51.51,
                longitude: -0.13,
                accuracy: 1,
                altitude: null,
                altitudeAccuracy: null,
                heading: null,
                speed: null,
                toJSON: () => ({}),
              },
              timestamp: Date.now(),
              toJSON: () => ({}),
            }),
          { once: true },
        );
      };
    });
    await page.goto(path);
    await region(page).selectOption('New York');
    await useLocation(page).click();
    await expect(page.getByRole('status')).toHaveText('Checking your location…');
    const cancel = page.getByRole('button', { name: 'Cancel location lookup' });
    await expect(cancel).toBeFocused();
    if (action === 'reset') {
      await reset(page).press('Enter');
      await expect(region(page)).toBeFocused();
    } else if (action === 'cancellation') {
      await cancel.press('Enter');
      await expect(useLocation(page)).toBeFocused();
    } else {
      await region(page).selectOption('Phoenix');
    }
    await page.evaluate(async () => {
      window.dispatchEvent(new Event('resolve-test-position'));
      // Give any update caused by the callback a browser paint opportunity before checking.
      await new Promise<void>((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
      });
    });
    const retainedRegion = action === 'cancellation' ? 'New York' : 'Phoenix';
    await expect(region(page)).toHaveValue(retainedRegion);
    await expect(page.getByRole('heading', { name: `${retainedRegion} schedule` })).toBeVisible();
    await expect(page.getByRole('status')).toBeEmpty();
    await expect(useLocation(page)).toBeEnabled();
  });
}

test.describe('regional formatting', () => {
  test.use({ locale: 'en-GB', timezoneId: 'Asia/Tokyo' });

  test('REGION-06 the display follows browser locale and the chosen region’s time zone', async ({
    page,
  }) => {
    await page.goto(path);
    await region(page).selectOption('New York');
    const schedule = page.getByRole('region', { name: 'New York schedule' });
    await expect(
      schedule.getByRole('listitem').filter({ hasText: 'Test design clinic' }),
    ).toContainText(/15 Jul.*22:30/);
    await expect(
      schedule.getByRole('listitem').filter({ hasText: 'Release review' }),
    ).toContainText(/16 Jul.*\b0:00/);
  });
});

test('REGION-AXE the manual controls and schedule are usable at 320px in dark mode @a11y', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto(path);
  await region(page).selectOption('New York');
  const result = await scanAccessibility(page, { bestPractice: true });
  expect(result.violations).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
