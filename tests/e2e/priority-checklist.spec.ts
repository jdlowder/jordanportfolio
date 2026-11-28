import { catalogAreaButton, workingExerciseLink } from '../fixtures/catalog';
import { scanAccessibility } from '../fixtures/accessibility';
import { expect, test, type Page } from '@playwright/test';

const route = '/lab/interactive/priority-checklist';
const storageKey = 'playground:priority-checklist';
const keyboard = 'Keyboard navigation';
const csv = 'CSV export';
const layout = 'Narrow layout';
const theme = 'Theme contrast';
const defaultOrder = [keyboard, csv, layout, theme];
const csvFirst = [csv, keyboard, layout, theme];

const list = (page: Page) => page.getByRole('list', { name: 'QA checks' });
const labels = (page: Page) => list(page).getByRole('strong');
const item = (page: Page, name: string) =>
  list(page)
    .getByRole('listitem')
    .filter({ has: page.getByText(name, { exact: true }) });
const handle = (page: Page, name: string) => item(page, name).getByTitle(`Drag ${name}`);
const move = (page: Page, direction: 'up' | 'down', name: string) =>
  list(page).getByRole('button', { name: `Move ${direction} — ${name}`, exact: true });
const status = (page: Page) => page.getByRole('status');
const reset = (page: Page) => page.getByRole('button', { name: 'Reset exercise' });
const savedOrder = (page: Page) => page.evaluate((key) => sessionStorage.getItem(key), storageKey);

test('PRIORITY-01 catalog opens the checklist with route focus and its fixed initial order', async ({
  page,
}) => {
  await page.goto('/lab');
  await catalogAreaButton(page, 'Interactive UI').click();
  await page.getByRole('link', { name: 'Try drag-and-drop and move controls' }).click();
  await expect(page).toHaveURL(route);
  await expect(page).toHaveTitle('Jordan Lowder — Priority checklist');
  await expect(page.getByRole('heading', { name: 'Priority checklist' })).toBeFocused();
  await expect(labels(page)).toHaveText(defaultOrder);
  expect(await savedOrder(page)).toBeNull();
});

test('PRIORITY-02 dragging down moves the source to the target position and focuses the moved check', async ({
  page,
}) => {
  await page.goto(route);
  await handle(page, keyboard).dragTo(item(page, layout).getByText(layout, { exact: true }));
  await expect(labels(page)).toHaveText([csv, layout, keyboard, theme]);
  await expect(status(page)).toHaveText('Keyboard navigation moved to position 3 of 4.');
  await expect(move(page, 'up', keyboard)).toBeFocused();
  expect(await savedOrder(page)).toBe('{"version":1,"order":["csv","layout","keyboard","theme"]}');
});

test('PRIORITY-03 dragging upward previews the move and commits only on drop', async ({ page }) => {
  await page.goto(route);
  await handle(page, csv).hover();
  await page.mouse.down();
  try {
    const target = item(page, keyboard).getByText(keyboard, { exact: true });
    await target.hover();
    await target.hover();
    await expect(status(page)).toHaveText('Dragging CSV export.');
    await expect(labels(page)).toHaveText(defaultOrder);
    expect(await savedOrder(page)).toBeNull();
  } finally {
    await page.mouse.up();
  }
  await expect(labels(page)).toHaveText(csvFirst);
  await expect(status(page)).toHaveText('CSV export moved to position 1 of 4.');
  await expect(move(page, 'up', csv)).toBeFocused();
});

test('PRIORITY-04 dropping outside the list leaves the saved order unchanged', async ({ page }) => {
  await page.goto(route);
  await move(page, 'up', csv).click();
  await expect(labels(page)).toHaveText(csvFirst);
  await handle(page, theme).hover();
  await page.mouse.down();
  try {
    const outside = page.getByRole('heading', { name: 'Priority checklist' });
    await outside.hover();
    await outside.hover();
    await expect(status(page)).toHaveText('Dragging Theme contrast.');
  } finally {
    await page.mouse.up();
  }
  await expect(status(page)).toHaveText('Drag canceled. Order unchanged.');
  await expect(labels(page)).toHaveText(csvFirst);
  expect(await savedOrder(page)).toBe('{"version":1,"order":["csv","keyboard","layout","theme"]}');
});

test('PRIORITY-05 keyboard move uses the same order as a drop and retains focus at the boundary @critical', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 760 });
  await page.goto(route);
  const up = move(page, 'up', csv);
  await up.focus();
  await page.keyboard.press('Enter');
  await expect(labels(page)).toHaveText(csvFirst);
  await expect(up).toBeDisabled();
  await expect(up).toBeFocused();
  await expect(status(page)).toHaveText('CSV export moved to position 1 of 4.');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.keyboard.press('Tab');
  await expect(move(page, 'down', csv)).toBeFocused();
});

test('PRIORITY-06 unavailable move controls never wrap the list or write a snapshot', async ({
  page,
}) => {
  await page.goto(route);
  const first = move(page, 'up', keyboard);
  const last = move(page, 'down', theme);
  await expect(first).toBeDisabled();
  await expect(last).toBeDisabled();
  await first.press('Enter');
  await last.press('Space');
  await expect(labels(page)).toHaveText(defaultOrder);
  await expect(status(page)).toBeEmpty();
  expect(await savedOrder(page)).toBeNull();
});

test.describe('tap alternative', () => {
  test.use({ hasTouch: true, viewport: { width: 375, height: 820 } });

  test('PRIORITY-07 a tap moves a check without dragging', async ({ page }) => {
    await page.goto(route);
    const down = move(page, 'down', keyboard);
    await down.tap();
    await expect(labels(page)).toHaveText(csvFirst);
    await expect(status(page)).toHaveText('Keyboard navigation moved to position 2 of 4.');
    await expect(down).toBeFocused();
  });
});

for (const lifecycle of ['reload', 'route return'] as const) {
  test(`PRIORITY-08 ${lifecycle} restores the exact committed order in the same tab`, async ({
    page,
  }) => {
    await page.goto(route);
    await move(page, 'up', csv).click();
    await expect(labels(page)).toHaveText(csvFirst);
    if (lifecycle === 'reload') await page.reload();
    else {
      await page.getByRole('link', { name: 'Back to the playground' }).click();
      await (await workingExerciseLink(page, 'Priority checklist')).click();
    }
    await expect(status(page)).toHaveText('Saved order restored.');
    await expect(labels(page)).toHaveText(csvFirst);
  });
}

test('PRIORITY-09 a fresh tab starts from the default order while the first tab keeps its changes', async ({
  context,
  page,
}) => {
  await page.goto(route);
  await move(page, 'up', csv).click();
  const otherTab = await context.newPage();
  try {
    await otherTab.goto(route);
    await expect(labels(otherTab)).toHaveText(defaultOrder);
    await expect(labels(page)).toHaveText(csvFirst);
  } finally {
    await otherTab.close();
  }
});

test('PRIORITY-10 reset returns the default order and focus while preserving other state', async ({
  page,
}) => {
  await page.goto(route);
  await page.getByRole('radio', { name: 'Dark', exact: true }).check();
  await page.evaluate(() =>
    sessionStorage.setItem('playground:autosave-note', 'keep this snapshot'),
  );
  await move(page, 'up', csv).click();
  await reset(page).press('Enter');
  await expect(labels(page)).toHaveText(defaultOrder);
  await expect(move(page, 'down', keyboard)).toBeFocused();
  await expect(status(page)).toHaveText('Default order restored.');
  expect(await savedOrder(page)).toBeNull();
  expect(await page.evaluate(() => sessionStorage.getItem('playground:autosave-note'))).toBe(
    'keep this snapshot',
  );
  await page.reload();
  await expect(labels(page)).toHaveText(defaultOrder);
  await expect(page.getByRole('radio', { name: 'Dark', exact: true })).toBeChecked();
});

for (const [label, snapshot] of [
  ['duplicate ID', '{"version":1,"order":["csv","csv","layout","theme"]}'],
  ['unknown ID', '{"version":1,"order":["keyboard","csv","layout","unknown"]}'],
  ['unsupported version', '{"version":2,"order":["csv","keyboard","layout","theme"]}'],
] as const) {
  test(`PRIORITY-11 ${label} restores only the complete default order`, async ({ page }) => {
    await page.goto(route);
    await page.evaluate(({ key, value }) => sessionStorage.setItem(key, value), {
      key: storageKey,
      value: snapshot,
    });
    await page.reload();
    await expect(labels(page)).toHaveText(defaultOrder);
    await expect(status(page)).toContainText('The saved order could not be read.');
    await move(page, 'up', csv).click();
    expect(await savedOrder(page)).toBe(
      '{"version":1,"order":["csv","keyboard","layout","theme"]}',
    );
  });
}

test('PRIORITY-12 a failed write keeps the board usable and the next move saves its current order @fault', async ({
  page,
}) => {
  await page.goto(route);
  await page.evaluate((key) => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (name, value) {
      if (this === sessionStorage && name === key) {
        Storage.prototype.setItem = original;
        throw new DOMException('Full', 'QuotaExceededError');
      }
      original.call(this, name, value);
    };
  }, storageKey);
  await move(page, 'up', csv).click();
  await expect(labels(page)).toHaveText(csvFirst);
  await expect(status(page)).toContainText('The order could not be saved in this tab.');
  expect(await savedOrder(page)).toBeNull();
  await move(page, 'down', keyboard).click();
  await expect(labels(page)).toHaveText([csv, layout, keyboard, theme]);
  expect(await savedOrder(page)).toBe('{"version":1,"order":["csv","layout","keyboard","theme"]}');
});

test('PRIORITY-13 a failed reset removal explains the saved order can return @fault', async ({
  page,
}) => {
  await page.goto(route);
  await move(page, 'up', csv).click();
  await page.evaluate((key) => {
    const original = Storage.prototype.removeItem;
    Storage.prototype.removeItem = function (name) {
      if (this === sessionStorage && name === key)
        throw new DOMException('Denied', 'SecurityError');
      original.call(this, name);
    };
  }, storageKey);
  await reset(page).click();
  await expect(labels(page)).toHaveText(defaultOrder);
  await expect(status(page)).toContainText('The saved order could not be cleared');
  await page.reload();
  await expect(labels(page)).toHaveText(csvFirst);
});

for (const appearance of ['light', 'dark'] as const) {
  for (const state of ['initial', 'reordered', 'restored'] as const) {
    test(`PRIORITY-AXE ${state} / ${appearance} @a11y`, async ({ page }) => {
      await page.setViewportSize({ width: appearance === 'light' ? 1440 : 375, height: 850 });
      await page.emulateMedia({ colorScheme: appearance });
      await page.goto(route);
      if (state !== 'initial') {
        await move(page, 'up', csv).click();
        await expect(labels(page)).toHaveText(csvFirst);
        if (state === 'restored') {
          await page.reload();
          await expect(status(page)).toHaveText('Saved order restored.');
        }
      }
      expect((await scanAccessibility(page, { bestPractice: true })).violations).toEqual([]);
    });
  }
}
