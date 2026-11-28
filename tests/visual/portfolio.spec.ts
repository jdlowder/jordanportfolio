import { expect, test } from '@playwright/test';

const screenshotOptions = { animations: 'disabled', caret: 'hide', scale: 'css' } as const;

test('desktop portfolio opening and Playground spotlight in light appearance', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/');

  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'I build quality into the product.',
  );
  await expect(page.getByRole('button', { name: 'Quality practice' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(
    page.getByRole('heading', { name: 'Playwright Playground', exact: true }),
  ).toBeInViewport({ ratio: 1 });
  await expect(page.getByText('Resource packs', { exact: true })).toBeInViewport({ ratio: 1 });
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect(page).toHaveScreenshot('portfolio-1440-light.png', screenshotOptions);
});

test('focused product capability at 320px in dark appearance', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 850 });
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/');

  const product = page.getByRole('button', { name: 'Product engineering' });
  await product.press('Enter');
  await expect(product).toBeFocused();
  await expect(product).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('link', { name: 'See my work at Gridline' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

  const hero = page.getByRole('region', { name: 'I build quality into the product.' });
  await expect(hero).toHaveScreenshot('portfolio-320-dark-product.png', screenshotOptions);
});
