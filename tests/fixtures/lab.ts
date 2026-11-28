import { test as base } from '@playwright/test';
import { SignupForm, signupRoute } from '../pages/SignupForm';

// Only tests requesting this fixture receive a navigated form. Playwright owns
// each test's fresh page/context; no shared mutable form or storage state.
export const test = base.extend<{ signup: SignupForm }>({
  signup: async ({ page }, use) => {
    await page.goto(signupRoute);
    await use(new SignupForm(page));
  },
});
export { expect } from '@playwright/test';
