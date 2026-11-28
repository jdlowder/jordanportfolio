import { catalogAreaButton, workingExerciseLink } from '../fixtures/catalog';
import { scanAccessibility } from '../fixtures/accessibility';
import { expect, test, type Page } from '@playwright/test';

const route = '/lab/visual/responsive-review';
const review = (page: Page) => page.getByRole('region', { name: 'Narrow layout review' });
const disclosure = (page: Page) =>
  review(page).getByRole('button', { name: 'Review narrow layout' });
const details = (page: Page) => review(page).getByRole('region', { name: 'Review details' });
const mark = (page: Page) =>
  review(page).getByRole('checkbox', { name: 'Mark narrow layout reviewed' });
const status = (page: Page) => review(page).getByRole('status');
const reset = (page: Page) => review(page).getByRole('button', { name: 'Reset exercise' });

test('REVIEW-01 the catalog leads to the synthetic run summary with route focus', async ({
  page,
}) => {
  await page.goto('/lab');
  await catalogAreaButton(page, 'Visual & accessibility').click();
  await page.getByRole('link', { name: 'Try the responsive review' }).click();
  await expect(page).toHaveURL(route);
  await expect(page).toHaveTitle('Jordan Lowder — Responsive review');
  await expect(page.getByRole('heading', { name: 'Responsive review' })).toBeFocused();
  await expect(
    page.getByRole('region', { name: 'Synthetic run' }).getByRole('definition'),
  ).toHaveText(['DEMO-014', '320 CSS pixels', 'Responsive action layout']);
});

test('REVIEW-02 collapsed details stay out of the tab sequence; Enter opens the named panel @critical', async ({
  page,
}) => {
  await page.goto(route);
  await disclosure(page).focus();
  await page.keyboard.press('Tab');
  await expect(reset(page)).toBeFocused();
  await expect(mark(page)).toHaveCount(0);
  await page.keyboard.press('Shift+Tab');
  await expect(disclosure(page)).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(disclosure(page)).toHaveAttribute('aria-expanded', 'true');
  await expect(disclosure(page)).toBeFocused();
  await expect(details(page)).toContainText('full action labels stay readable');
  await page.keyboard.press('Tab');
  await expect(mark(page)).toBeFocused();
});

test('REVIEW-03 Space changes the review status while keeping focus on the checkbox', async ({
  page,
}) => {
  await page.goto(route);
  await disclosure(page).press('Space');
  await disclosure(page).press('Tab');
  await expect(mark(page)).toBeFocused();
  await page.keyboard.press('Space');
  await expect(mark(page)).toBeChecked();
  await expect(mark(page)).toBeFocused();
  await expect(status(page)).toHaveText('Narrow layout reviewed.');
  await page.keyboard.press('Space');
  await expect(mark(page)).not.toBeChecked();
  await expect(status(page)).toHaveText('Review pending.');
});

test('REVIEW-04 collapse hides details while keeping the completed review visible', async ({
  page,
}) => {
  await page.goto(route);
  await disclosure(page).click();
  await mark(page).check();
  await disclosure(page).press('Space');
  await expect(disclosure(page)).toBeFocused();
  await expect(disclosure(page)).toHaveAttribute('aria-expanded', 'false');
  await expect(details(page)).toHaveCount(0);
  await expect(status(page)).toHaveText('Narrow layout reviewed.');
  await disclosure(page).press('Enter');
  await expect(mark(page)).toBeChecked();
});

test('REVIEW-05 reset collapses the disclosure, clears the review, and restores focus', async ({
  page,
}) => {
  await page.goto(route);
  await page.getByRole('radio', { name: 'Dark', exact: true }).check();
  await disclosure(page).click();
  await mark(page).check();
  await reset(page).press('Enter');
  await expect(disclosure(page)).toBeFocused();
  await expect(disclosure(page)).toHaveAttribute('aria-expanded', 'false');
  await expect(status(page)).toHaveText('Review pending.');
  await expect(page.getByRole('radio', { name: 'Dark', exact: true })).toBeChecked();
  await disclosure(page).press('Enter');
  await expect(mark(page)).not.toBeChecked();
});

for (const lifecycle of ['reload', 'route return'] as const) {
  test(`REVIEW-06 ${lifecycle} starts a new review with collapsed details`, async ({ page }) => {
    await page.goto(route);
    await disclosure(page).click();
    await mark(page).check();
    if (lifecycle === 'reload') await page.reload();
    else {
      await page.getByRole('link', { name: 'Back to the playground' }).click();
      await (await workingExerciseLink(page, 'Responsive review')).click();
    }
    await expect(disclosure(page)).toHaveAttribute('aria-expanded', 'false');
    await expect(details(page)).toHaveCount(0);
    await expect(status(page)).toHaveText('Review pending.');
  });
}

test('REVIEW-07 reduced motion suppresses the icon transition while the disclosure still opens', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto(route);
  const icon = disclosure(page).locator('svg');
  await expect(icon).toHaveCSS('transition-duration', '0.15s');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(icon).toHaveCSS('transition-duration', '0s');
  await disclosure(page).press('Enter');
  await expect(details(page)).toBeVisible();
  await expect(disclosure(page)).toBeFocused();
});

test('REVIEW-ARIA collapsed review exposes its heading, disclosure, status and reset', async ({
  page,
}) => {
  await page.goto(route);
  await expect(review(page)).toMatchAriaSnapshot(`
    - region "Narrow layout review":
      - /children: equal
      - heading "Narrow layout review" [level=2]
      - button "Review narrow layout" [expanded=false]
      - status: Review pending.
      - button "Reset exercise"
  `);
});

test('REVIEW-ARIA expanded review exposes the named details and the checked review control', async ({
  page,
}) => {
  await page.goto(route);
  await disclosure(page).click();
  await mark(page).check();
  await expect(review(page)).toMatchAriaSnapshot(`
    - region "Narrow layout review":
      - /children: equal
      - heading "Narrow layout review" [level=2]
      - button "Review narrow layout" [expanded]
      - region "Review details":
        - /children: equal
        - heading "Review details" [level=3]
        - paragraph: Check that full action labels stay readable and the page fits without horizontal scrolling.
        - checkbox "Mark narrow layout reviewed" [checked]
        - text: Mark narrow layout reviewed
      - status: Narrow layout reviewed.
      - button "Reset exercise"
  `);
});

for (const viewport of [
  { appearance: 'light', width: 1440, height: 900 },
  { appearance: 'dark', width: 320, height: 850 },
] as const) {
  test(`REVIEW-LAYOUT reviewed controls fit and reflow at ${viewport.width}px / ${viewport.appearance}`, async ({
    page,
  }, testInfo) => {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    await page.emulateMedia({ colorScheme: viewport.appearance });
    await page.goto(route);
    await disclosure(page).press('Enter');
    await page.keyboard.press('Tab');
    await expect(mark(page)).toBeFocused();
    await page.keyboard.press('Space');
    await expect(status(page)).toHaveText('Narrow layout reviewed.');

    // Measure both panels in the same frame while keyboard focus may be scrolling the page.
    const summaryRegion = page.getByRole('region', { name: 'Synthetic run' });
    await expect(summaryRegion).toBeVisible();
    await expect(review(page)).toBeVisible();
    const summary = await summaryRegion.elementHandle();
    const { run, panel } = await review(page).evaluate((reviewPanel, summaryPanel) => {
      function measure(element: Element) {
        const { x, y, width, height } = element.getBoundingClientRect();
        return { x, y, width, height };
      }
      return { run: measure(summaryPanel), panel: measure(reviewPanel) };
    }, summary);
    if (viewport.width === 320) {
      expect(panel.y).toBeGreaterThanOrEqual(run.y + run.height);
      expect(panel.x).toBe(run.x);
    } else {
      expect(panel.x).toBeGreaterThanOrEqual(run.x + run.width);
      expect(panel.y).toBe(run.y);
    }
    expect(panel.x + panel.width).toBeLessThanOrEqual(viewport.width);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      viewport.width,
    );
    expect(await disclosure(page).evaluate((button) => button.scrollWidth)).toBeLessThanOrEqual(
      await disclosure(page).evaluate((button) => button.clientWidth),
    );
    const capture = testInfo.outputPath(`review-${viewport.width}-${viewport.appearance}.png`);
    await page.getByRole('region', { name: 'Responsive review', exact: true }).screenshot({
      path: capture,
      animations: 'disabled',
    });
    await testInfo.attach('Reviewed state', { path: capture, contentType: 'image/png' });
  });
}

for (const appearance of ['light', 'dark'] as const) {
  for (const state of ['collapsed', 'expanded', 'reviewed'] as const) {
    test(`REVIEW-AXE ${state} / ${appearance} @a11y`, async ({ page }) => {
      await page.setViewportSize({ width: appearance === 'light' ? 1440 : 375, height: 850 });
      await page.emulateMedia({ colorScheme: appearance, reducedMotion: 'reduce' });
      await page.goto(route);
      if (state !== 'collapsed') {
        await disclosure(page).click();
        await expect(details(page)).toBeVisible();
      }
      if (state === 'reviewed') {
        await mark(page).check();
        await expect(status(page)).toHaveText('Narrow layout reviewed.');
      }
      expect((await scanAccessibility(page, { bestPractice: true })).violations).toEqual([]);
    });
  }
}
