import { expect, test } from '@playwright/test';

for (const viewport of [
  { colorScheme: 'light', width: 1440, height: 900 },
  { colorScheme: 'dark', width: 320, height: 850 },
] as const) {
  test(`reviewed panel and keyboard focus at ${viewport.width}px in ${viewport.colorScheme}`, async ({
    page,
  }) => {
    const { width, height, colorScheme } = viewport;
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ colorScheme });
    await page.goto('/lab/visual/responsive-review');

    await page.getByRole('button', { name: 'Review narrow layout' }).press('Enter');
    await page.keyboard.press('Tab');
    const checkbox = page.getByRole('checkbox', { name: 'Mark narrow layout reviewed' });
    await expect(checkbox).toBeFocused();
    await page.keyboard.press('Space');
    await expect(checkbox).toBeChecked();
    await expect(checkbox).toBeFocused();
    await expect(page.getByRole('status')).toHaveText('Narrow layout reviewed.');
    await expect(page.locator('html')).toHaveAttribute('data-theme', colorScheme);

    await expect(
      page.getByRole('region', { name: 'Responsive review', exact: true }),
    ).toHaveScreenshot(`reviewed-${width}-${colorScheme}.png`, {
      animations: 'disabled',
      caret: 'hide',
      scale: 'css',
    });
  });
}
