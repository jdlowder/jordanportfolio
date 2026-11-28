import { catalogAreaButton } from '../fixtures/catalog';
import { scanAccessibility } from '../fixtures/accessibility';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

const path = '/lab/tables/inventory-window';
const inventory = (page: Page) => page.getByRole('region', { name: 'Inventory records' });
const rows = (page: Page) =>
  inventory(page).getByRole('list', { name: 'Equipment kits' }).getByRole('listitem');
const itemNumber = (page: Page) => page.getByRole('textbox', { name: 'Item number' });

test('WINDOW-01 the table catalog opens a windowed inventory with exact initial records', async ({
  page,
}) => {
  await page.goto('/lab');
  await catalogAreaButton(page, 'Tables').press('Enter');
  await page.getByRole('link', { name: 'Try a virtualized inventory' }).click();
  await expect(page).toHaveURL(path);
  await expect(page.getByRole('heading', { name: 'Inventory window', exact: true })).toBeFocused();
  await expect(page.getByText('Showing items 1–6 of 240.')).toBeVisible();
  await expect(rows(page)).toHaveText([
    'KIT-001 Audio kit',
    'KIT-002 Display kit',
    'KIT-003 Network kit',
    'KIT-004 Audio kit',
    'KIT-005 Display kit',
    'KIT-006 Network kit',
    'KIT-007 Audio kit',
  ]);
});

test('WINDOW-02 keyboard scrolling mounts the final records and unloads the first window', async ({
  page,
}) => {
  await page.goto(path);
  await inventory(page).press('End');
  await expect(page.getByText('Showing items 235–240 of 240.')).toBeVisible();
  await expect(rows(page)).toHaveCount(7);
  await expect(rows(page).first()).toHaveText('KIT-234 Network kit');
  await expect(rows(page).last()).toHaveText('KIT-240 Network kit');
  await expect(rows(page).last()).toHaveAttribute('aria-posinset', '240');
  await expect(rows(page).last()).toHaveAttribute('aria-setsize', '240');
  await expect(page.getByText('KIT-001', { exact: true })).toHaveCount(0);
  await expect(inventory(page)).toBeFocused();
});

test('WINDOW-03 jump mounts the exact middle window and does not render distant records @critical', async ({
  page,
}) => {
  await page.goto(path);
  await itemNumber(page).fill('120');
  await itemNumber(page).press('Enter');
  await expect(page.getByText('Showing items 120–125 of 240.')).toBeVisible();
  await expect(rows(page)).toHaveText([
    'KIT-119 Display kit',
    'KIT-120 Network kit',
    'KIT-121 Audio kit',
    'KIT-122 Display kit',
    'KIT-123 Network kit',
    'KIT-124 Audio kit',
    'KIT-125 Display kit',
    'KIT-126 Network kit',
  ]);
  await expect(page.getByText('KIT-240', { exact: true })).toHaveCount(0);
});

test('WINDOW-04 an invalid jump preserves the current window and explains correction', async ({
  page,
}) => {
  await page.goto(path);
  await itemNumber(page).fill('120');
  await itemNumber(page).press('Enter');
  await itemNumber(page).fill('241');
  await page.getByRole('button', { name: 'Jump to item' }).click();
  await expect(itemNumber(page)).toBeFocused();
  await expect(itemNumber(page)).toHaveValue('241');
  await expect(itemNumber(page)).toHaveAccessibleDescription('Enter an item number from 1 to 240.');
  await expect(page.getByText('Showing items 120–125 of 240.')).toBeVisible();
});

test('WINDOW-07 an immediate jump after resizing preserves fractional window boundaries @critical', async ({
  page,
}) => {
  await page.goto(path);
  await itemNumber(page).fill('120');
  await page.getByRole('form', { name: 'Jump to an inventory item' }).evaluate((form) => {
    document.documentElement.style.fontSize = '17.1px';
    if (form instanceof HTMLFormElement) form.requestSubmit();
  });
  await expect(page.getByText('Showing items 120–125 of 240.')).toBeVisible();
  await expect(rows(page).filter({ hasText: 'KIT-120' })).toBeInViewport({ ratio: 0.95 });
  await inventory(page).press('End');
  await expect(page.getByText('Showing items 235–240 of 240.')).toBeVisible();
  await expect(rows(page).last()).toHaveText('KIT-240 Network kit');
});

test('WINDOW-08 enlarged and spaced text stays inside virtual rows at a narrow width @critical', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto(path);
  await page.addStyleTag({
    content: `
      html { font-size: 32px; }
      .inventory-records li {
        line-height: 1.8;
        letter-spacing: 0.12em;
        word-spacing: 0.16em;
      }
    `,
  });
  await itemNumber(page).fill('120');
  await itemNumber(page).press('Enter');
  await expect(page.getByText('Showing items 120–125 of 240.')).toBeVisible();
  const target = rows(page).filter({ hasText: 'KIT-120' });
  await expect(target).toHaveText('KIT-120 Network kit');
  await expect(target).toHaveCSS('font-size', '32px');
  await expect
    .poll(() =>
      target.evaluate((row) => {
        const bounds = row.getBoundingClientRect();
        const [id, name] = Array.from(row.children, (child) => child.getBoundingClientRect());
        return (
          id !== undefined &&
          name !== undefined &&
          name.top > id.bottom &&
          [id, name].every(
            ({ top, right, bottom, left }) =>
              top >= bounds.top &&
              right <= bounds.right &&
              bottom <= bounds.bottom &&
              left >= bounds.left,
          )
        );
      }),
    )
    .toBe(true);
  await inventory(page).press('End');
  await expect(page.getByText('Showing items 235–240 of 240.')).toBeVisible();
  await expect(rows(page).last()).toHaveText('KIT-240 Network kit');
});

test('WINDOW-09 live resizing keeps the same visible records in scrolling mode @critical', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1000, height: 740 });
  await page.goto(path);
  await itemNumber(page).fill('120');
  await itemNumber(page).press('Enter');
  const summary = page.getByText('Showing items 120–125 of 240.');
  await expect(summary).toBeVisible();
  const target = rows(page).filter({ hasText: 'KIT-120' });
  const measureHeight = () => target.evaluate((row) => row.getBoundingClientRect().height);
  const originalHeight = await measureHeight();

  await page.setViewportSize({ width: 320, height: 740 });
  const largeText = await page.addStyleTag({ content: 'html { font-size: 32px; }' });
  await expect.poll(measureHeight).toBeGreaterThan(originalHeight);
  await expect(summary).toBeVisible();
  await expect(rows(page).nth(1)).toHaveText('KIT-120 Network kit');

  await page.setViewportSize({ width: 1000, height: 740 });
  await largeText.evaluate((style) => {
    style.parentNode?.removeChild(style);
  });
  await expect.poll(measureHeight).toBe(originalHeight);
  await expect(summary).toBeVisible();
  await inventory(page).press('Home');
  await expect(page.getByText('Showing items 1–6 of 240.')).toBeVisible();
});

test('WINDOW-05 paged view moves between disjoint batches and retains the same fixtures', async ({
  page,
}) => {
  await page.goto(path);
  const paged = page.getByRole('button', { name: 'Paged view' });
  await paged.press('Enter');
  await expect(paged).toHaveAttribute('aria-pressed', 'true');
  const previous = page.getByRole('button', { name: 'Previous page' });
  const next = page.getByRole('button', { name: 'Next page' });
  await expect(previous).toBeDisabled();
  await next.press('Enter');
  await expect(rows(page)).toHaveText([
    'KIT-007 Audio kit',
    'KIT-008 Display kit',
    'KIT-009 Network kit',
    'KIT-010 Audio kit',
    'KIT-011 Display kit',
    'KIT-012 Network kit',
  ]);
  await expect(page.getByRole('status')).toHaveText('Showing items 7–12 of 240.');
  await itemNumber(page).fill('240');
  await itemNumber(page).press('Enter');
  await expect(next).toBeDisabled();
  await expect(rows(page)).toHaveCount(6);
  await expect(rows(page).first()).toHaveText('KIT-235 Audio kit');
  await expect(rows(page).last()).toHaveText('KIT-240 Network kit');
  await previous.press('Enter');
  await expect(next).toBeEnabled();
  await expect(rows(page).last()).toHaveText('KIT-234 Network kit');
  await next.press('Enter');
  await expect(next).toBeFocused();
  await expect(next).toBeDisabled();
  await next.press('Enter');
  await expect(rows(page).last()).toHaveText('KIT-240 Network kit');
});

test('WINDOW-06 reset restores the first scrolling window after paged navigation', async ({
  page,
}) => {
  await page.goto(path);
  const paged = page.getByRole('button', { name: 'Paged view' });
  await paged.click();
  await itemNumber(page).fill('240');
  await itemNumber(page).press('Enter');
  const reset = page.getByRole('button', { name: 'Reset exercise' });
  await reset.press('Enter');
  await expect(reset).toBeFocused();
  await expect(paged).toHaveAttribute('aria-pressed', 'false');
  await expect(itemNumber(page)).toHaveValue('');
  await expect(page.getByText('Showing items 1–6 of 240.')).toBeVisible();
  await expect(rows(page).first()).toHaveText('KIT-001 Audio kit');
});

test('WINDOW-AXE controls and current records fit a narrow viewport in dark mode @a11y', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 750 });
  await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' });
  await page.goto(path);
  const result = await scanAccessibility(page, { bestPractice: true });
  expect(result.violations).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
