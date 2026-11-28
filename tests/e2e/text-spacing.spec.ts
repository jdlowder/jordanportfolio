import { expect, test } from '@playwright/test';
import { SignupForm, signupRoute } from '../pages/SignupForm';

// Apply the four WCAG 2.2 SC 1.4.12 spacing overrides without changing font size.
const textSpacing = `
  * {
    line-height: 1.5 !important;
    letter-spacing: 0.12em !important;
    word-spacing: 0.16em !important;
  }
  p { margin-block-end: 2em !important; }
`;

test('portfolio capability details reflow and stay reachable with increased text spacing @critical', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto('/');
  await page.addStyleTag({ content: textSpacing });
  const explorer = page.getByRole('region', { name: 'Explore my work' });
  const product = explorer.getByRole('button', { name: 'Product engineering', exact: true });
  await product.press('Enter');
  await expect(product).toBeFocused();
  await expect(product).toHaveAttribute('aria-pressed', 'true');

  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  const details = explorer.getByRole('heading', {
    name: 'Take ideas through to production',
  });
  await expect(details).toBeVisible();
  expect(
    await details.evaluate((heading) => {
      const text = document.createRange();
      text.selectNodeContents(heading);
      const { top, right, bottom, left } = heading.getBoundingClientRect();
      const lines = Array.from(text.getClientRects());
      return (
        lines.length > 0 &&
        lines.every(
          (line) =>
            line.top >= top - 1 &&
            line.right <= right + 1 &&
            line.bottom <= bottom + 1 &&
            line.left >= left - 1,
        )
      );
    }),
  ).toBe(true);

  const evidence = explorer.getByRole('link', { name: 'See my work at Gridline' });
  await evidence.focus();
  await expect(evidence).toBeFocused();
  await expect(evidence).toBeInViewport({ ratio: 1 });
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL('/?capability=product#gridline-heading');
  await expect(
    page.getByRole('heading', { name: 'Gridline Senior SDET', exact: true }),
  ).toBeFocused();
});

test('signup review actions remain visible while keyboard focus wraps with increased text spacing @critical', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 250 });
  await page.goto(signupRoute);
  await page.addStyleTag({ content: textSpacing });
  const signup = new SignupForm(page);
  await signup.fillExample();
  await signup.review.press('Enter');
  await expect(signup.cancel).toBeFocused();
  await expect(signup.cancel).toBeInViewport({ ratio: 1 });
  await page.keyboard.press('Shift+Tab');
  await expect(signup.confirm).toBeFocused();
  await expect(signup.confirm).toBeInViewport({ ratio: 1 });
  await page.keyboard.press('Tab');
  await expect(signup.cancel).toBeFocused();
  await expect(signup.cancel).toBeInViewport({ ratio: 1 });
  await page.keyboard.press('Escape');
  await expect(signup.dialog).toBeHidden();
  await expect(signup.review).toBeFocused();
  await expect(signup.review).toBeInViewport({ ratio: 1 });
  await expect(signup.name).toHaveValue('  Avery Example  ');
});
