import { scanAccessibility } from '../fixtures/accessibility';
import { catalogAreaButton } from '../fixtures/catalog';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { SignupForm, signupRoute } from '../pages/SignupForm';

type ScanState = { name: string; path: string; prepare?: (page: Page) => Promise<void> };
const states: ScanState[] = [
  ...['Quality practice', 'Applied AI', 'Product engineering'].map((name) => ({
    name: `portfolio / ${name}`,
    path: '/',
    prepare: async (page: Page) => {
      await page.getByRole('button', { name, exact: true }).click();
    },
  })),
  { name: 'Playwright case study', path: '/projects/playwright-playground' },
  ...[
    'Forms',
    'Tables',
    'Interactive UI',
    'Files',
    'Browser behavior',
    'Async & network',
    'Sessions & roles',
    'Visual & accessibility',
  ].map((name) => ({
    name: `catalog / ${name} expanded`,
    path: '/lab',
    prepare: async (page: Page) => {
      await catalogAreaButton(page, name).click();
      await page.getByText('Testing ideas and reset behavior', { exact: true }).click();
    },
  })),
  { name: 'not-found recovery', path: '/unknown-page' },
  { name: 'form / initial', path: signupRoute },
  {
    name: 'form / invalid',
    path: signupRoute,
    prepare: async (page) => {
      await new SignupForm(page).review.click();
    },
  },
  {
    name: 'form / review dialog',
    path: signupRoute,
    prepare: async (page) => {
      const signup = new SignupForm(page);
      await signup.fillExample();
      await signup.review.click();
    },
  },
  {
    name: 'form / confirmed',
    path: signupRoute,
    prepare: async (page) => {
      await new SignupForm(page).submitExample();
    },
  },
];

for (const colorScheme of ['light', 'dark'] as const) {
  for (const width of [1440, 375]) {
    for (const state of states) {
      test(`AXE ${state.name} / ${colorScheme} / ${width}px @a11y`, async ({ page }) => {
        await page.setViewportSize({ width, height: 900 });
        await page.emulateMedia({ colorScheme });
        await page.goto(state.path);
        await state.prepare?.(page);
        if (state.name === 'form / invalid') await expect(page.getByRole('alert')).toBeVisible();
        if (state.name === 'form / review dialog')
          await expect(page.getByRole('dialog', { name: 'Review your signup' })).toBeVisible();
        if (state.name === 'form / confirmed')
          await expect(
            page.getByRole('heading', { name: 'Signup confirmed locally' }),
          ).toBeVisible();
        if (state.name.startsWith('catalog /'))
          await expect(
            page.getByRole('heading', { name: 'Starting over', exact: true }),
          ).toBeVisible();
        const results = await scanAccessibility(page, { bestPractice: true });
        expect(results.violations).toEqual([]);
      });
    }
  }
}
