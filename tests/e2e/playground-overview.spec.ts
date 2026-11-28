import { expect, test } from '@playwright/test';
import { catalogAreaButton } from '../fixtures/catalog';

const areas = [
  ['Forms', 'Forms and validation', 'Use role and label locators to complete the form.'],
  [
    'Tables',
    'Tables and data',
    'Compare record IDs and totals with independent fixture expectations.',
  ],
  ['Interactive UI', 'Interactive components', null],
  ['Files', 'Uploads and downloads', null],
  ['Browser behavior', 'Browser contexts and pages', null],
  ['Async & network', 'Async and network behavior', null],
  ['Sessions & roles', 'Sessions and permissions', null],
  ['Visual & accessibility', 'Visual and accessibility checks', null],
] as const;

test('the narrow catalog opening shows the area picker before optional shortcuts @critical', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto('/lab');
  await expect(
    page.getByRole('heading', { name: 'Choose what you want to practice', exact: true }),
  ).toBeInViewport({ ratio: 1 });
  await expect(catalogAreaButton(page, 'Forms')).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole('link', { name: 'Open Resource CSV', exact: true })).toBeHidden();
  const index = page.getByText('All working exercises', { exact: true });
  await index.press('Enter');
  await expect(index).toBeFocused();
  const csv = page.getByRole('link', { name: 'Open Resource CSV', exact: true });
  await expect(csv).toBeVisible();
  await csv.press('Enter');
  await expect(page).toHaveURL('/lab/files/resource-csv');
  await expect(page.getByRole('heading', { name: 'Resource CSV', level: 1 })).toBeFocused();
});

for (const [label, heading, note] of areas) {
  test(`CATALOG ${label} selection replaces previous notes and retains keyboard focus`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 740 });
    await page.goto('/lab');
    const previous = label === 'Forms' ? 'Tables' : 'Forms';
    const previousButton = catalogAreaButton(page, previous);
    await previousButton.click();
    const disclosure = page.getByText('Testing ideas and reset behavior', { exact: true });
    await disclosure.click();
    const selected = catalogAreaButton(page, label);
    await selected.press('Enter');
    await expect(selected).toBeFocused();
    await expect(selected).toHaveAttribute('aria-pressed', 'true');
    await expect(previousButton).toHaveAttribute('aria-pressed', 'false');
    await expect(page.getByRole('heading', { name: heading, exact: true })).toBeVisible();
    await expect(
      page.getByRole('heading', { name: 'Starting over', exact: true }),
    ).not.toBeVisible();
    await expect(
      page.getByText(
        previous === 'Forms'
          ? 'Use role and label locators to complete the form.'
          : 'Compare record IDs and totals with independent fixture expectations.',
        { exact: true },
      ),
    ).toHaveCount(0);
    await disclosure.press('Enter');
    await expect(page.getByRole('heading', { name: 'Starting over', exact: true })).toBeVisible();
    if (note) await expect(page.getByText(note, { exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
  });
}

test('the network area exposes both visible label lines in its accessible name @critical', async ({
  page,
}) => {
  await page.goto('/lab');
  const network = catalogAreaButton(page, 'Async & network');
  await expect(network).toHaveAccessibleName('Async & network Loading, failures, retries, races');
});

test('a direct area link survives reload and returning from its exercise @critical', async ({
  page,
}) => {
  await page.goto('/lab?area=files');
  const files = catalogAreaButton(page, 'Files');
  await expect(files).toHaveAttribute('aria-pressed', 'true');
  await page.reload();
  await expect(files).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('link', { name: 'Try CSV import and preview' }).press('Enter');
  await expect(page).toHaveURL('/lab/files/resource-csv');
  await page.goBack();
  await expect(page).toHaveURL('/lab?area=files');
  await expect(files).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('heading', { name: 'Uploads and downloads' })).toBeVisible();
});

test('an exercise return focuses its related catalog area from a direct visit @critical', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto('/lab/files/resource-csv');
  await page.getByRole('link', { name: 'All playground exercises' }).press('Enter');
  await expect(page).toHaveURL('/lab?area=files#area-detail');
  const files = page.getByRole('region', { name: 'Uploads and downloads', exact: true });
  await expect(files).toBeFocused();
  await expect(files.getByRole('link', { name: 'Try CSV import and preview' })).toBeInViewport({
    ratio: 1,
  });
});

test('area history preserves the current focus on selection and keeps unrelated URL state', async ({
  page,
}) => {
  await page.goto('/lab?source=portfolio#catalog-heading');
  const tables = catalogAreaButton(page, 'Tables');
  const files = catalogAreaButton(page, 'Files');
  await tables.press('Enter');
  await expect(tables).toBeFocused();
  await expect(page).toHaveURL('/lab?source=portfolio&area=tables#catalog-heading');
  await files.press('Enter');
  await expect(files).toBeFocused();
  await expect(page).toHaveURL('/lab?source=portfolio&area=files#catalog-heading');
  await files.press('Enter');

  await page.goBack();
  await expect(tables).toHaveAttribute('aria-pressed', 'true');
  await expect(page).toHaveURL('/lab?source=portfolio&area=tables#catalog-heading');
  await page.goForward();
  await expect(files).toHaveAttribute('aria-pressed', 'true');
  await expect(page).toHaveURL('/lab?source=portfolio&area=files#catalog-heading');
  const forms = catalogAreaButton(page, 'Forms');
  await forms.press('Enter');
  await expect(forms).toBeFocused();
  await expect(page).toHaveURL('/lab?source=portfolio#catalog-heading');
});

test('unsupported and repeated area values fall back to Forms until another area is chosen', async ({
  page,
}) => {
  for (const query of ['area=unknown', 'area=files&area=tables']) {
    await page.goto(`/lab?${query}`);
    await expect(catalogAreaButton(page, 'Forms')).toHaveAttribute('aria-pressed', 'true');
    await expect(page).toHaveURL(`/lab?${query}`);
    await catalogAreaButton(page, 'Files').press('Enter');
    await expect(page).toHaveURL('/lab?area=files');
    await expect(page.getByRole('heading', { name: 'Uploads and downloads' })).toBeVisible();
  }
});

test('the production build excludes the local review exercise @critical', async ({ page }) => {
  await page.goto('/lab?area=network');
  await expect(page.getByRole('link', { name: 'Open local review records' })).toHaveCount(0);
  await page.goto('/lab/network/local-review-records');
  await expect(page).toHaveTitle('Jordan Lowder — Page not found');
  await expect(page.getByRole('link', { name: 'Back to the portfolio' })).toBeVisible();
});
