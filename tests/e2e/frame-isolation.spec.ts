import { expect, test, type Page } from '@playwright/test';
import { scanAccessibility } from '../fixtures/accessibility';

const exercise = '/lab/browser/frame-isolation';

const draftFrame = (page: Page) => page.getByTitle('Draft review frame', { exact: true });
const finalFrame = (page: Page) => page.getByTitle('Final review frame', { exact: true });
const draftCheck = (page: Page) =>
  draftFrame(page).contentFrame().getByRole('checkbox', { name: 'Mark reviewed' });
const finalCheck = (page: Page) =>
  finalFrame(page).contentFrame().getByRole('checkbox', { name: 'Mark reviewed' });

test('the browser catalog opens the frame isolation exercise by keyboard', async ({ page }) => {
  await page.goto('/lab?area=browser');
  await page.getByRole('link', { name: 'Try isolated frame controls' }).press('Enter');
  await expect(page).toHaveURL(exercise);
  await expect(page).toHaveTitle('Jordan Lowder — Frame isolation');
  await expect(page.getByRole('heading', { name: 'Frame isolation', level: 1 })).toBeFocused();
  await expect(draftFrame(page).contentFrame().getByRole('paragraph')).toHaveText(
    'Confirm the workshop title matches the agenda.',
  );
  await expect(finalFrame(page).contentFrame().getByRole('paragraph')).toHaveText(
    'Confirm the checklist includes keyboard navigation.',
  );
});

test('the sandbox denies parent DOM access and still exposes each frame to Playwright @critical', async ({
  page,
}) => {
  await page.goto(exercise);
  for (const frame of [draftFrame(page), finalFrame(page)]) {
    const heading = frame.contentFrame().getByRole('heading', { name: 'Checklist' });
    await expect(heading).toBeVisible();
    await expect(frame).toHaveAttribute('sandbox', '');
    expect(
      await frame.evaluate((element: HTMLIFrameElement) => element.contentDocument === null),
    ).toBe(true);
    expect(await heading.evaluate(() => window.origin)).toBe('null');
  }
});

test('scoped keyboard changes and reset leave the other frame untouched @critical', async ({
  page,
}) => {
  await page.goto(exercise);
  const draft = draftCheck(page);
  const final = finalCheck(page);
  await draft.press('Space');
  await expect(draft).toBeChecked();
  await expect(final).not.toBeChecked();
  await final.press('Space');
  await expect(final).toBeChecked();

  const reset = page.getByRole('button', { name: 'Reset draft review' });
  await reset.press('Enter');
  await expect(draft).not.toBeChecked();
  await expect(final).toBeChecked();
  await expect(reset).toBeFocused();
});

test('reloading the exercise discards frame-local marks', async ({ page }) => {
  await page.goto(exercise);
  await draftCheck(page).check();
  await finalCheck(page).check();
  await page.reload();
  await expect(draftCheck(page)).not.toBeChecked();
  await expect(finalCheck(page)).not.toBeChecked();
});

test('switching the shell theme preserves each checklist and its readable palette @critical', async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto(exercise);
  await draftCheck(page).check();

  for (const theme of ['Dark', 'Light']) {
    await page.getByRole('radio', { name: theme, exact: true }).check();
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme.toLowerCase());
    await expect(draftCheck(page)).toBeChecked();
    await expect(finalCheck(page)).not.toBeChecked();
    for (const frame of [draftFrame(page), finalFrame(page)]) {
      const document = frame.contentFrame().getByRole('document');
      await expect(document).toHaveCSS('background-color', 'rgb(75, 61, 54)');
      await expect(document).toHaveCSS('color', 'rgb(255, 248, 241)');
    }
  }
});

test('the frame exercise fits a narrow dark viewport and keeps labeled controls @a11y', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto(exercise);
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(draftCheck(page)).toBeVisible();
  await expect(finalCheck(page)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  // The scriptless documents cannot run axe's frame instrumentation.
  expect(
    (await scanAccessibility(page, { exclude: '.frame-isolation-card iframe' })).violations,
  ).toEqual([]);
});
