import { catalogAreaButton } from '../fixtures/catalog';
import { scanAccessibility } from '../fixtures/accessibility';
import { expect, test, type Page } from '@playwright/test';

const path = '/lab/interactive/review-queue';
const keyboard = 'Keyboard navigation';
const exportResults = 'Export results';
const recovery = 'Request recovery';
const cards = [keyboard, exportResults, recovery];
const openMenu = (page: Page, title: string) =>
  page.getByRole('button', { name: `Actions for ${title}`, exact: true });
const menu = (page: Page, title: string) =>
  page.getByRole('menu', { name: `Actions for ${title}`, exact: true });
const reset = (page: Page) => page.getByRole('button', { name: 'Reset exercise' });
const status = (page: Page, title: string) =>
  page.getByRole('article', { name: title, exact: true }).getByText(/^Status:/);

async function expectStatuses(page: Page, values: string[]) {
  for (const [index, title] of cards.entries()) {
    await expect(status(page, title)).toHaveText(`Status: ${values[index]}`);
  }
}

test('the interactive catalog opens the queue with its original statuses', async ({ page }) => {
  await page.goto('/lab');
  await catalogAreaButton(page, 'Interactive UI').click();
  await page.getByRole('link', { name: 'Try record action menus' }).click();
  await expect(page).toHaveURL(path);
  await expect(page.getByRole('heading', { name: 'Review queue', level: 1 })).toBeFocused();
  await expectStatuses(page, ['Queued', 'Follow-up needed', 'Queued']);
});

test('menu keys wrap, jump to endpoints and move by initial letter', async ({ page }) => {
  await page.goto(path);
  await openMenu(page, keyboard).press('ArrowUp');
  const actions = menu(page, keyboard);
  const reviewed = actions.getByRole('menuitem', { name: 'Mark reviewed' });
  const flagged = actions.getByRole('menuitem', { name: 'Flag for follow-up' });
  const queued = actions.getByRole('menuitem', { name: 'Return to queue' });
  await expect(queued).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(reviewed).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await expect(queued).toBeFocused();
  await page.keyboard.press('Home');
  await expect(reviewed).toBeFocused();
  await page.keyboard.press('End');
  await expect(queued).toBeFocused();
  await page.keyboard.press('f');
  await expect(flagged).toBeFocused();
});

test('keyboard activation updates only the owning card and restores trigger focus @critical', async ({
  page,
}) => {
  await page.goto(path);
  const trigger = openMenu(page, exportResults);
  await trigger.press('Enter');
  await expect(trigger).toHaveAttribute('aria-expanded', 'true');
  await expect(menu(page, exportResults).getByRole('menuitem')).toHaveText([
    'Mark reviewed',
    'Flag for follow-up',
    'Return to queue',
  ]);
  await expect(
    menu(page, exportResults).getByRole('menuitem', { name: 'Mark reviewed' }),
  ).toBeFocused();
  const triggerStateAtFocus = await trigger.evaluateHandle((button) => {
    const states: Array<string | null> = [];
    button.addEventListener('focus', () => states.push(button.getAttribute('aria-expanded')));
    return states;
  });
  await page.keyboard.press('Space');
  await expectStatuses(page, ['Queued', 'Reviewed', 'Queued']);
  await expect(page.getByRole('status')).toHaveText('Export results: Reviewed.');
  await expect(menu(page, exportResults)).toHaveCount(0);
  await expect(trigger).toHaveAttribute('aria-expanded', 'false');
  await expect(trigger).toBeFocused();

  await trigger.press('Enter');
  await page.keyboard.press('Space');
  await expect(page.getByRole('status')).toHaveText('Export results: Reviewed. Status unchanged.');
  await expect(trigger).toBeFocused();

  await trigger.press('Enter');
  await page.keyboard.press('Space');
  await expect(page.getByRole('status')).toHaveText('Export results: Reviewed.');
  await expectStatuses(page, ['Queued', 'Reviewed', 'Queued']);
  await expect(trigger).toBeFocused();
  expect(await triggerStateAtFocus.jsonValue()).toEqual(['false', 'false', 'false']);
  await triggerStateAtFocus.dispose();
});

test('Escape dismisses the menu without applying the focused command', async ({ page }) => {
  await page.goto(path);
  const trigger = openMenu(page, keyboard);
  await trigger.press('Space');
  await page.keyboard.press('ArrowDown');
  await expect(
    menu(page, keyboard).getByRole('menuitem', { name: 'Flag for follow-up' }),
  ).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(menu(page, keyboard)).toHaveCount(0);
  await expect(trigger).toBeFocused();
  await expect(status(page, keyboard)).toHaveText('Status: Queued');
});

test('a focus move during menu dismissal takes precedence over returning to the trigger', async ({
  page,
}) => {
  await page.clock.install({ time: new Date('2026-01-01T08:00:00Z') });
  await page.clock.pauseAt(new Date('2026-01-01T09:00:00Z'));
  await page.goto(path);
  const trigger = openMenu(page, keyboard);
  await trigger.press('ArrowDown');
  await expect(menu(page, keyboard).getByRole('menuitem', { name: 'Mark reviewed' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(menu(page, keyboard)).toHaveCount(0);
  await reset(page).focus();
  await page.clock.runFor(40);
  await expect(reset(page)).toBeFocused();
  await expect(status(page, keyboard)).toHaveText('Status: Queued');
});

test('Tab still starts from the owning trigger while Escape focus restoration is pending @critical', async ({
  page,
}) => {
  await page.clock.install({ time: new Date('2026-01-01T08:00:00Z') });
  await page.clock.pauseAt(new Date('2026-01-01T09:00:00Z'));
  await page.goto(path);
  const trigger = openMenu(page, exportResults);
  for (const [key, destination] of [
    ['Tab', recovery],
    ['Shift+Tab', keyboard],
  ] as const) {
    await trigger.press('ArrowDown');
    await expect(
      menu(page, exportResults).getByRole('menuitem', { name: 'Mark reviewed' }),
    ).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(menu(page, exportResults)).toHaveCount(0);
    await page.keyboard.press(key);
    await expect(openMenu(page, destination)).toBeFocused();
    await page.clock.runFor(40);
    await expect(openMenu(page, destination)).toBeFocused();
  }
});

test('Tab and Shift+Tab dismiss and continue in trigger order @critical', async ({ page }) => {
  await page.goto(path);
  const middle = openMenu(page, exportResults);
  await middle.press('ArrowDown');
  await expect(
    menu(page, exportResults).getByRole('menuitem', { name: 'Mark reviewed' }),
  ).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(menu(page, exportResults)).toHaveCount(0);
  await expect(openMenu(page, recovery)).toBeFocused();

  await middle.press('ArrowDown');
  await expect(
    menu(page, exportResults).getByRole('menuitem', { name: 'Mark reviewed' }),
  ).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(menu(page, exportResults)).toHaveCount(0);
  await expect(openMenu(page, keyboard)).toBeFocused();
});

test('pointer dismissal leaves another record’s menu and action in control', async ({ page }) => {
  await page.goto(path);
  await openMenu(page, keyboard).click();
  await menu(page, keyboard).waitFor();
  await openMenu(page, recovery).click();
  await expect(menu(page, keyboard)).toHaveCount(0);
  await menu(page, recovery).getByRole('menuitem', { name: 'Flag for follow-up' }).click();
  await expectStatuses(page, ['Queued', 'Follow-up needed', 'Follow-up needed']);
  await expect(openMenu(page, recovery)).toBeFocused();
});

test('reset closes an open menu and restores the distinct original statuses', async ({ page }) => {
  await page.goto(path);
  await openMenu(page, exportResults).click();
  await menu(page, exportResults).getByRole('menuitem', { name: 'Return to queue' }).click();
  await expect(status(page, exportResults)).toHaveText('Status: Queued');
  await openMenu(page, keyboard).click();
  await expect(menu(page, keyboard)).toBeVisible();
  await reset(page).click();
  await expect(page.getByRole('menu')).toHaveCount(0);
  await expectStatuses(page, ['Queued', 'Follow-up needed', 'Queued']);
  await expect(reset(page)).toBeFocused();
  await expect(page.getByRole('status')).toHaveText('Review queue reset.');
  await reset(page).press('Enter');
  await expect(page.getByRole('status')).toHaveText('Review queue reset to its original statuses.');
  await expectStatuses(page, ['Queued', 'Follow-up needed', 'Queued']);
  await expect(reset(page)).toBeFocused();
});

test('queue changes are fresh on reload', async ({ page }) => {
  await page.goto(path);
  await openMenu(page, keyboard).click();
  await menu(page, keyboard).getByRole('menuitem', { name: 'Mark reviewed' }).click();
  await expect(status(page, keyboard)).toHaveText('Status: Reviewed');
  await page.reload();
  await expectStatuses(page, ['Queued', 'Follow-up needed', 'Queued']);
  await expect(page.getByRole('menu')).toHaveCount(0);
});

test.describe('narrow touch layout', () => {
  test.use({ hasTouch: true, viewport: { width: 320, height: 760 }, colorScheme: 'dark' });

  test('a tapped menu fits the viewport and remains accessible @a11y', async ({ page }) => {
    await page.goto(path);
    await openMenu(page, keyboard).tap();
    const actions = menu(page, keyboard);
    await expect(actions).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
    expect((await scanAccessibility(page, { bestPractice: true })).violations).toEqual([]);
    await actions.getByRole('menuitem', { name: 'Mark reviewed' }).tap();
    await expect(status(page, keyboard)).toHaveText('Status: Reviewed');
    await expect(actions).toHaveCount(0);
  });

  test('one tap transfers menu ownership to a later card on a narrow screen', async ({ page }) => {
    await page.goto(path);
    await openMenu(page, keyboard).tap();
    await expect(menu(page, keyboard)).toBeVisible();
    await openMenu(page, exportResults).tap();
    await expect(menu(page, keyboard)).toHaveCount(0);
    await expect(
      menu(page, exportResults).getByRole('menuitem', { name: 'Mark reviewed' }),
    ).toBeFocused();
    await menu(page, exportResults).getByRole('menuitem', { name: 'Return to queue' }).tap();
    await expectStatuses(page, ['Queued', 'Queued', 'Queued']);
  });
});

test('dismissal on pointerdown keeps a scrolled trigger under the pointer', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 920 });
  await page.goto(path);
  await openMenu(page, exportResults).click();
  await expect(menu(page, exportResults)).toBeVisible();
  const trigger = openMenu(page, recovery);
  await trigger.scrollIntoViewIfNeeded();
  const box = await trigger.boundingBox();
  if (!box) throw new Error('Missing Request recovery action button.');
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  try {
    await expect(menu(page, exportResults)).toHaveCount(0);
    expect(await trigger.boundingBox()).toEqual(box);
  } finally {
    await page.mouse.up();
  }
  await expect(menu(page, recovery).getByRole('menuitem', { name: 'Mark reviewed' })).toBeFocused();
});
