import { workingExerciseLink } from '../fixtures/catalog';
import { scanAccessibility } from '../fixtures/accessibility';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

const guidePath = '/lab/network/offline-guide/index.html';

async function saveGuide(page: Page) {
  const save = page.getByRole('button', { name: 'Save for offline' });
  await save.focus();
  await save.press('Enter');
  await expect(page.getByRole('status')).toHaveText(
    'Offline copy saved. You can disconnect and reload this guide.',
  );
  await expect(save).toBeFocused();
}

test('opt-in saves the real guide and the worker serves an offline document reload', async ({
  page,
  context,
}) => {
  await page.goto('/lab');
  await (await workingExerciseLink(page, 'Offline workshop guide')).click();
  await expect(page).toHaveURL(guidePath);
  await expect(page.getByText('Source: Network document')).toBeVisible();
  await expect(page.getByRole('status')).toHaveText('No offline copy is saved.');
  expect(
    await page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length),
  ).toBe(0);
  await saveGuide(page);

  await context.setOffline(true);
  try {
    const document = await page.reload();
    expect(document?.fromServiceWorker()).toBe(true);
    await expect(page.getByText('Source: Saved offline document')).toBeVisible();
    await expect(page.getByRole('listitem')).toHaveText([
      'Navigate the main flow using only the keyboard.',
      'Check the focus order before opening and after closing a dialog.',
      'Confirm that error messages identify the field and explain how to recover.',
    ]);
  } finally {
    await context.setOffline(false);
  }
  await page.reload();
  await expect(page.getByText('Source: Network document')).toBeVisible();
});

test('the guide worker registers only under its own directory @critical', async ({
  page,
  context,
}) => {
  await page.goto(guidePath);
  await saveGuide(page);
  const portfolio = await context.newPage();
  const home = await portfolio.goto('/');
  expect(home?.fromServiceWorker()).toBe(false);
  expect(await portfolio.evaluate(() => navigator.serviceWorker.controller)).toBeNull();
  expect(
    await portfolio.evaluate(async () => {
      const registrations = await navigator.serviceWorker.getRegistrations();
      return registrations.map(({ scope }) => new URL(scope).pathname);
    }),
  ).toEqual(['/lab/network/offline-guide/']);
});

test('removing the offline document preserves other caches and ends offline reload', async ({
  page,
  context,
}) => {
  await page.goto(guidePath);
  await page.evaluate(async () => {
    await (await caches.open('other-exercise')).put('/synthetic-marker', new Response('keep me'));
  });
  await saveGuide(page);
  await context.setOffline(true);
  try {
    await page.reload();
    await expect(page.getByText('Source: Saved offline document')).toBeVisible();
    await page.getByRole('button', { name: 'Remove offline copy' }).click();
    await expect(page.getByRole('status')).toHaveText('Offline copy removed.');
    expect(
      await page.evaluate(async () =>
        (await caches.match('/synthetic-marker', { cacheName: 'other-exercise' }))?.text(),
      ),
    ).toBe('keep me');
    await expect(page.reload()).rejects.toThrow();
  } finally {
    await context.setOffline(false);
  }
  await page.goto(guidePath);
  await expect(page.getByRole('status')).toHaveText('No offline copy is saved.');
});

test('a non-guide response cannot be saved as an offline document @fault', async ({ page }) => {
  await page.goto(guidePath);
  await page.route(guidePath, (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><!-- <html lang="en" data-delivery="live"> --><title>Unexpected page</title>',
    }),
  );
  await page.getByRole('button', { name: 'Save for offline' }).click();
  await expect(page.getByRole('status')).toHaveText(
    'The guide could not be saved. Check your connection and try again.',
  );
  expect(
    await page.evaluate(async () => {
      const registration = await navigator.serviceWorker.getRegistration();
      return Boolean(registration);
    }),
  ).toBe(false);
});

test('the guide keeps its controls readable and operable at 320px in dark mode @a11y', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto(guidePath);
  await expect(page.getByRole('button', { name: 'Save for offline' })).toBeEnabled();
  const save = page.getByRole('button', { name: 'Save for offline' });
  await save.focus();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Remove offline copy' })).toBeFocused();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  expect((await scanAccessibility(page)).violations).toEqual([]);
});
