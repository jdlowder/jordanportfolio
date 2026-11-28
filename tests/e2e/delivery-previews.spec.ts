import { catalogAreaButton } from '../fixtures/catalog';
import { scanAccessibility } from '../fixtures/accessibility';
import { expect, test, type Locator, type Page } from '@playwright/test';

const exercise = '/lab/interactive/delivery-previews';
const card = (page: Page, name: string) => page.getByRole('region', { name, exact: true });
const channel = (digest: Locator) => digest.getByRole('combobox', { name: 'Delivery channel' });
const template = (digest: Locator) => digest.getByRole('combobox', { name: 'Preview template' });
const preview = (digest: Locator) => digest.getByRole('status');

function isInOpenShadowRoot(node: Element) {
  const root = node.getRootNode();
  return root instanceof ShadowRoot && root.mode === 'open';
}

test('DELIVERY-01 the Interactive UI catalog opens both named digest cards', async ({ page }) => {
  await page.goto('/lab');
  await catalogAreaButton(page, 'Interactive UI').click();
  await page.getByRole('link', { name: 'Try independent delivery previews' }).click();

  await expect(page).toHaveURL(exercise);
  await expect(page).toHaveTitle('Jordan Lowder — Delivery previews');
  await expect(page.getByRole('heading', { name: 'Delivery previews' })).toBeFocused();
  await expect(preview(card(page, 'Daily digest'))).toHaveText('In-app · Compact summary');
  await expect(preview(card(page, 'Weekly digest'))).toHaveText('In-app · Compact summary');
});

test('DELIVERY-02 a scoped locator finds the replacement control in an open shadow root @critical', async ({
  page,
}) => {
  await page.goto(exercise);
  const daily = card(page, 'Daily digest');
  const dailyTemplate = template(daily);
  await expect(dailyTemplate.getByRole('option')).toHaveText(['Compact summary', 'Highlights']);
  // Keep the first node only to prove it was detached. Interact through the reusable locator.
  const firstTemplate = await dailyTemplate.elementHandle();
  try {
    expect(await firstTemplate.evaluate(isInOpenShadowRoot)).toBe(true);
    await dailyTemplate.selectOption('Highlights');
    await channel(daily).selectOption('email');

    await expect(dailyTemplate.getByRole('option')).toHaveText(['Inbox summary', 'Full recap']);
    await expect(dailyTemplate).toHaveValue('Inbox summary');
    await expect(preview(daily)).toHaveText('Email · Inbox summary');
    expect(await firstTemplate.evaluate((node) => node.isConnected)).toBe(false);
    expect(await dailyTemplate.evaluate(isInOpenShadowRoot)).toBe(true);
    await dailyTemplate.selectOption('Full recap');
    await expect(preview(daily)).toHaveText('Email · Full recap');

    const weekly = card(page, 'Weekly digest');
    await expect(template(weekly).getByRole('option')).toHaveText([
      'Compact summary',
      'Highlights',
    ]);
    await expect(preview(weekly)).toHaveText('In-app · Compact summary');
  } finally {
    await firstTemplate.dispose();
  }
});

test('DELIVERY-03 resetting one digest restores its defaults and preserves the other card', async ({
  page,
}) => {
  await page.goto(exercise);
  const daily = card(page, 'Daily digest');
  const weekly = card(page, 'Weekly digest');
  await channel(daily).selectOption('email');
  await template(daily).selectOption('Full recap');
  await template(weekly).selectOption('Highlights');

  await daily.getByRole('button', { name: 'Reset preview' }).press('Enter');
  await expect(channel(daily)).toBeFocused();
  await expect(channel(daily)).toHaveValue('in-app');
  await expect(template(daily)).toHaveValue('Compact summary');
  await expect(preview(daily)).toHaveText('In-app · Compact summary');
  await expect(template(weekly)).toHaveValue('Highlights');
  await expect(preview(weekly)).toHaveText('In-app · Highlights');
});

test('DELIVERY-04 reload restores both in-memory previews to their starting values', async ({
  page,
}) => {
  await page.goto(exercise);
  const daily = card(page, 'Daily digest');
  const weekly = card(page, 'Weekly digest');
  await channel(daily).selectOption('email');
  await template(weekly).selectOption('Highlights');
  await expect(preview(daily)).toHaveText('Email · Inbox summary');
  await expect(preview(weekly)).toHaveText('In-app · Highlights');

  await page.reload();
  for (const digest of [daily, weekly]) {
    await expect(channel(digest)).toHaveValue('in-app');
    await expect(template(digest)).toHaveValue('Compact summary');
    await expect(preview(digest)).toHaveText('In-app · Compact summary');
  }
});

test('DELIVERY-05 keyboard focus reaches the replacement selector at 320px', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto(exercise);
  const daily = card(page, 'Daily digest');
  await channel(daily).press('ArrowDown');
  await expect(channel(daily)).toHaveValue('email');
  await expect(channel(daily)).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(template(daily)).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(preview(daily)).toHaveText('Email · Full recap');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('DELIVERY-ARIA the digest exposes only the current channel’s template options @critical', async ({
  page,
}) => {
  await page.goto(exercise);
  const daily = card(page, 'Daily digest');
  await expect(template(daily)).toMatchAriaSnapshot(`
    - combobox "Preview template":
      - /children: deep-equal
      - option "Compact summary" [selected]
      - option "Highlights" [selected=false]
  `);

  await channel(daily).selectOption('email');
  await expect(template(daily)).toMatchAriaSnapshot(`
    - combobox "Preview template":
      - /children: deep-equal
      - option "Inbox summary" [selected]
      - option "Full recap" [selected=false]
  `);
  await expect(template(daily)).toHaveCount(1);
  await expect(template(card(page, 'Weekly digest'))).toHaveValue('Compact summary');
});

for (const [theme, width] of [
  ['light', 1440],
  ['dark', 375],
] as const) {
  test(`DELIVERY-AXE different channel states / ${theme} @a11y`, async ({ page }) => {
    await page.setViewportSize({ width, height: 850 });
    await page.emulateMedia({ colorScheme: theme });
    await page.goto(exercise);
    const daily = card(page, 'Daily digest');
    await channel(daily).selectOption('email');
    await expect(preview(daily)).toHaveText('Email · Inbox summary');
    await expect(preview(card(page, 'Weekly digest'))).toHaveText('In-app · Compact summary');
    expect((await scanAccessibility(page, { bestPractice: true })).violations).toEqual([]);
  });
}
