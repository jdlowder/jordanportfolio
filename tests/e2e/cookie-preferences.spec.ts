import { workingExerciseLink } from '../fixtures/catalog';
import { scanAccessibility } from '../fixtures/accessibility';
import { expect, test } from '@playwright/test';

const preferencesPath = '/lab/browser/cookie-preferences';
const preferenceName = 'jl-resource-display-v1';
const scopedValue = '%2Flab%2Fbrowser%2Fcookie-preferences:';

test('only a saved display choice reaches a fresh tab in the same browser session @critical', async ({
  page,
  context,
  browser,
  browserName,
  baseURL,
}) => {
  await page.goto('/lab');
  await (await workingExerciseLink(page, 'Cookie preferences')).click();
  await expect(page).toHaveURL(preferencesPath);
  await expect(page.getByRole('heading', { name: 'Cookie preferences' })).toBeVisible();
  await page.getByRole('radio', { name: 'Show durations' }).check();
  await expect(page.getByText('Duration: 20 minutes')).toBeVisible();
  expect((await context.cookies()).find(({ name }) => name === preferenceName)).toBeUndefined();
  await page.getByRole('button', { name: 'Save preference' }).click();
  await expect(page.getByRole('status')).toHaveText('Display preference saved.');
  const saved = (await context.cookies()).find(({ name }) => name === preferenceName);
  expect(saved).toMatchObject({
    value: `${scopedValue}details.session`,
    path: preferencesPath,
    expires: -1,
    httpOnly: false,
  });
  // Windows WebKit's cURL cookie database does not persist SameSite metadata.
  if (browserName !== 'webkit' || process.platform !== 'win32') {
    expect(saved?.sameSite).toBe('Lax');
  }

  await page.getByRole('radio', { name: 'Titles only' }).check();
  const secondTab = await context.newPage();
  await secondTab.goto(preferencesPath);
  await expect(secondTab.getByRole('radio', { name: 'Show durations' })).toBeChecked();
  await expect(secondTab.getByText('Duration: 35 minutes')).toBeVisible();
  await expect(secondTab.getByRole('status')).toHaveText('Saved preference restored.');

  const isolated = await browser.newContext({ baseURL });
  try {
    const isolatedPage = await isolated.newPage();
    await isolatedPage.goto(preferencesPath);
    await expect(isolatedPage.getByRole('radio', { name: 'Titles only' })).toBeChecked();
    await expect(isolatedPage.getByText('Duration: 35 minutes')).toHaveCount(0);
  } finally {
    await isolated.close();
  }
});

test('the seven-day cookie has a native expiry and can be replaced with a session cookie @critical', async ({
  page,
  context,
}) => {
  await page.goto(preferencesPath);
  await page.getByRole('radio', { name: 'Show durations' }).check();
  await page.getByRole('radio', { name: 'Seven days' }).check();
  const before = Math.floor(Date.now() / 1000);
  const save = page.getByRole('button', { name: 'Save preference' });
  await save.click();
  await expect(page.getByRole('status')).toHaveText('Display preference saved.');
  const after = Math.ceil(Date.now() / 1000);
  const stored = (await context.cookies()).find(({ name }) => name === preferenceName);
  expect(stored?.value).toBe(`${scopedValue}details.week`);
  expect(stored?.expires).toBeGreaterThanOrEqual(before + 604_800 - 1);
  expect(stored?.expires).toBeLessThanOrEqual(after + 604_800 + 1);

  await page.reload();
  await expect(page.getByRole('radio', { name: 'Seven days' })).toBeChecked();
  await save.click();
  await expect(page.getByRole('status')).toHaveText('This preference is already saved.');
  expect((await context.cookies()).find(({ name }) => name === preferenceName)?.expires).toBe(
    stored?.expires,
  );
  await page.getByRole('radio', { name: 'This browser session' }).check();
  await save.click();
  await expect(page.getByRole('status')).toHaveText('Display preference saved.');
  expect((await context.cookies()).find(({ name }) => name === preferenceName)).toMatchObject({
    value: `${scopedValue}details.session`,
    expires: -1,
  });
});

test('the cookie stays scoped to the exercise and reset preserves other cookies @critical', async ({
  page,
  context,
}) => {
  await page.goto(preferencesPath);
  await page.evaluate(() => {
    document.cookie = 'other-lab-value=keep; Path=/lab; SameSite=Lax';
    document.cookie = 'jl-resource-display-v1=titles.week; Path=/lab; SameSite=Lax';
  });
  await page.getByRole('radio', { name: 'Show durations' }).check();
  await page.getByRole('button', { name: 'Save preference' }).click();
  await expect(page.getByRole('status')).toHaveText('Display preference saved.');
  const siblingRequest = page.waitForRequest(
    (request) => request.isNavigationRequest() && new URL(request.url()).pathname === '/lab',
  );
  await page
    .getByRole('navigation', { name: 'Main navigation' })
    .getByRole('link', { name: 'Playground' })
    .click();
  const unrelatedCookies = ['jl-resource-display-v1=titles.week', 'other-lab-value=keep'];
  expect((await (await siblingRequest).headerValue('cookie'))?.split('; ').sort()).toEqual(
    unrelatedCookies,
  );
  expect((await page.evaluate(() => document.cookie)).split('; ').sort()).toEqual(unrelatedCookies);
  await (await workingExerciseLink(page, 'Cookie preferences')).click();
  await expect(page.getByRole('radio', { name: 'Show durations' })).toBeChecked();
  const reset = page.getByRole('button', { name: 'Reset preference' });
  await reset.focus();
  await reset.press('Enter');
  await expect(reset).toBeFocused();
  await expect(page.getByRole('status')).toHaveText('Display preference reset.');
  await expect(page.getByRole('radio', { name: 'Titles only' })).toBeChecked();
  expect((await context.cookies()).map(({ name, value }) => `${name}=${value}`).sort()).toEqual(
    unrelatedCookies,
  );
  await page.reload();
  await expect(page.getByRole('status')).toHaveText('Using the default display.');
  await expect(page.getByRole('radio', { name: 'Seven days' })).not.toBeChecked();
});

test('a mixed-case route redirects before reading the path-scoped preference', async ({ page }) => {
  await page.goto(preferencesPath);
  await page.getByRole('radio', { name: 'Show durations' }).check();
  await page.getByRole('button', { name: 'Save preference' }).click();
  await expect(page.getByRole('status')).toHaveText('Display preference saved.');
  await page.goto('/LAB/browser/COOKIE-PREFERENCES/?from=alias');
  await expect(page).toHaveURL(`${preferencesPath}?from=alias`);
  await expect(page.getByRole('radio', { name: 'Show durations' })).toBeChecked();
});

test('an invalid saved cookie uses the default and can be replaced @fault', async ({
  page,
  context,
}) => {
  await page.goto(preferencesPath);
  await page.evaluate(() => {
    document.cookie =
      'jl-resource-display-v1=%2Flab%2Fbrowser%2Fcookie-preferences:details.session.extra; Path=/lab/browser/cookie-preferences';
  });
  await page.reload();
  await expect(page.getByRole('radio', { name: 'Titles only' })).toBeChecked();
  await expect(page.getByRole('alert')).toContainText('The saved preference could not be read.');
  await page.getByRole('button', { name: 'Save preference' }).click();
  await expect(page.getByRole('alert')).toHaveCount(0);
  expect((await context.cookies()).find(({ name }) => name === preferenceName)?.value).toBe(
    `${scopedValue}titles.session`,
  );
});

test('a silently blocked write leaves the unsaved preview usable @fault', async ({
  page,
  context,
}) => {
  await page.addInitScript(() => {
    const cookie = Object.getOwnPropertyDescriptor(Document.prototype, 'cookie');
    if (!cookie?.set || !cookie.get) throw new Error('Native cookie accessor unavailable');
    const setCookie = cookie.set;
    Object.defineProperty(document, 'cookie', {
      get: cookie.get,
      set: (value: string) => {
        if (!value.startsWith('jl-resource-display-v1=')) setCookie.call(document, value);
      },
    });
  });
  await page.goto(preferencesPath);
  await page.getByRole('radio', { name: 'Show durations' }).check();
  await page.getByRole('button', { name: 'Save preference' }).click();
  await expect(page.getByRole('alert')).toHaveText(
    'The preference could not be saved. You can still use the preview.',
  );
  await expect(page.getByText('Duration: 35 minutes')).toBeVisible();
  expect((await context.cookies()).find(({ name }) => name === preferenceName)).toBeUndefined();
});

test('the preference editor reflows and retains keyboard focus at 320px in dark mode @a11y', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 760 });
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto(preferencesPath);
  const titles = page.getByRole('radio', { name: 'Titles only' });
  const durations = page.getByRole('radio', { name: 'Show durations' });
  await titles.focus();
  await titles.press('ArrowDown');
  await expect(durations).toBeFocused();
  await expect(durations).toBeChecked();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  expect((await scanAccessibility(page)).violations).toEqual([]);
});
