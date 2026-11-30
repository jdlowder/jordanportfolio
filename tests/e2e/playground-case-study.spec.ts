import { expect, test } from '@playwright/test';

const casePath = '/projects/playwright-playground';
const caseTitle = 'Playwright Playground case study';

test('the portfolio opens the case study by keyboard with route title and heading focus @critical', async ({
  page,
}) => {
  await page.goto('/');
  await page
    .getByRole('region', { name: 'Playwright Playground', exact: true })
    .getByRole('link', { name: 'Read the case study', exact: true })
    .press('Enter');
  await expect(page).toHaveURL(casePath);
  await expect(page).toHaveTitle(`Jordan Lowder — ${caseTitle}`);
  await expect(page.getByRole('heading', { level: 1, name: caseTitle })).toBeFocused();
});

test('client navigation and history keep the description on the current portfolio route @critical', async ({
  page,
}) => {
  const description = page.locator('meta[name="description"]');
  const caseDescription =
    'See how Jordan Lowder built and tested the Playwright Playground through request races, CSV validation, and keyboard focus.';
  await page.goto('/');
  await expect(description).toHaveAttribute(
    'content',
    'Jordan Lowder, Senior SDET, builds automation and test strategies, develops AI tools for engineers, and ships product features.',
  );
  await page.getByRole('link', { name: 'Read the case study', exact: true }).press('Enter');
  await expect(description).toHaveAttribute('content', caseDescription);
  await page.getByRole('link', { name: 'Try Resource CSV', exact: true }).press('Enter');
  await expect(description).toHaveAttribute(
    'content',
    'Choose a synthetic CSV file, validate its records in the browser, and download a preview copy.',
  );
  await page.goBack();
  await expect(description).toHaveCount(1);
  await expect(description).toHaveAttribute('content', caseDescription);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex, nofollow');
});

test('returning from a direct case study visit resumes at the portfolio project @critical', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto(casePath);
  await page.getByRole('link', { name: 'Back to project overview', exact: true }).press('Enter');
  const project = page.getByRole('heading', {
    level: 2,
    name: 'Playwright Playground',
    exact: true,
  });
  await expect(page).toHaveURL('/#project-heading');
  await expect(project).toBeFocused();
  await expect(project).toBeInViewport({ ratio: 1 });

  await page.goBack();
  await expect(page).toHaveURL(casePath);
  await expect(page.getByRole('heading', { level: 1, name: caseTitle })).toBeFocused();
  await page.goForward();
  await expect(page).toHaveURL('/#project-heading');
  await expect(project).toBeFocused();
  await expect(project).toBeInViewport({ ratio: 1 });
});

test('the case study links directly to the evidence heading by keyboard and preserves it on reload @critical', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto(casePath);
  await page.getByRole('link', { name: 'View execution evidence' }).press('Enter');
  const evidence = page.getByRole('region', { name: 'Current test coverage' });
  const heading = evidence.getByRole('heading', { name: 'Current test coverage', exact: true });
  await expect(page).toHaveURL('/lab#evidence-heading');
  await expect(heading).toBeFocused();
  await expect(heading).toBeInViewport({ ratio: 1 });
  const status = evidence.getByRole('status');
  await expect(status.getByText('Public results unavailable', { exact: true })).toBeVisible();
  await expect(status.getByText('No reviewed run is attached to this build.')).toBeVisible();
  await expect(evidence.getByRole('link', { name: 'View GitHub Actions run' })).toHaveCount(0);
  await page.goBack();
  await expect(page).toHaveURL(casePath);
  await expect(page.getByRole('heading', { name: caseTitle, level: 1 })).toBeFocused();
  await page.goForward();
  await expect(page).toHaveURL('/lab#evidence-heading');
  await expect(heading).toBeFocused();
  await page.reload();
  await expect(heading).toBeFocused();
  await expect(heading).toBeInViewport({ ratio: 1 });
});

for (const [name, path] of [
  ['Resource packs', '/lab/network/resource-packs'],
  ['Resource CSV', '/lab/files/resource-csv'],
  ['Review queue', '/lab/interactive/review-queue'],
] as const) {
  test(`the case study opens the working ${name} exercise`, async ({ page }) => {
    await page.goto(casePath);
    await page.getByRole('link', { name: `Try ${name}`, exact: true }).click();
    await expect(page).toHaveURL(path);
    await expect(page.getByRole('heading', { name, exact: true, level: 1 })).toBeFocused();
  });
}

test('the case study fits at 320px and its catalog shortcut opens the lab', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto(casePath);
  await expect(page.getByRole('heading', { name: caseTitle })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Run from a local checkout' })).toBeVisible();
  const localCommand =
    'npm run test:review-browser -- --grep "two browser contexts reconcile competing saves"';
  const command = page.getByText(localCommand, { exact: true });
  await expect(command).toBeVisible();
  expect(await command.textContent()).toBe(localCommand);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await page.getByRole('link', { name: 'Open the Playground', exact: true }).press('Enter');
  await expect(page).toHaveURL('/lab');
  await expect(
    page.getByRole('heading', { name: 'Playwright Playground', level: 1 }),
  ).toBeFocused();
});
