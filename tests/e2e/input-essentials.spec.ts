import { test, expect } from '../fixtures/lab';
import { SignupForm, signupRoute } from '../pages/SignupForm';

test('FORM-01 catalog entry opens the working form with route focus', async ({ page }) => {
  await page.goto('/lab');
  await page.getByRole('link', { name: 'Start with Input essentials', exact: true }).click();
  await expect(page).toHaveURL(signupRoute);
  await expect(page).toHaveTitle('Jordan Lowder — Input essentials');
  await expect(page.getByRole('heading', { name: 'Input essentials', exact: true })).toBeFocused();
});

test('FORM-02 confirmation preserves the exact reviewed values @smoke @critical', async ({
  signup,
  page,
}) => {
  await signup.fillExample();
  await signup.review.click();
  await expect(signup.dialog.getByRole('definition')).toHaveText([
    'Avery Example',
    'avery@example.test',
    'API testing',
    'Independent',
    'Yes',
  ]);
  await expect(page.getByRole('heading', { name: 'No signup confirmed yet' })).toBeVisible();
  await signup.confirm.click();
  await expect(signup.dialog).not.toBeVisible();
  await expect(signup.result.getByRole('definition')).toHaveText([
    'Avery Example',
    'avery@example.test',
    'API testing',
    'Independent',
    'Yes',
  ]);
  await expect(page.getByRole('heading', { name: 'Signup confirmed locally' })).toBeFocused();
});

const invalidCases = [
  {
    id: '03',
    field: 'name',
    value: '',
    message: 'Enter a participant name from 1 to 80 characters.',
  },
  {
    id: '04',
    field: 'name',
    value: '   ',
    message: 'Enter a participant name from 1 to 80 characters.',
  },
  {
    id: '05',
    field: 'email',
    value: '',
    message: 'Enter an email address such as learner@example.test (up to 120 characters).',
  },
  {
    id: '06',
    field: 'email',
    value: 'invalid-address',
    message: 'Enter an email address such as learner@example.test (up to 120 characters).',
  },
  { id: '07', field: 'workshop', value: '', message: 'Choose a workshop.' },
  {
    id: '08',
    field: 'consent',
    value: '',
    message: 'Acknowledge that this exercise uses synthetic data.',
  },
] as const;

for (const scenario of invalidCases) {
  test(`FORM-${scenario.id} rejects ${scenario.field}=${JSON.stringify(scenario.value)} and accepts correction`, async ({
    signup,
    page,
  }) => {
    await signup.fillExample();
    const field = signup[scenario.field];
    if (scenario.field === 'consent') await field.uncheck();
    else if (scenario.field === 'workshop') await field.selectOption(scenario.value);
    else await field.fill(scenario.value);
    await signup.review.click();
    await expect(signup.dialog).not.toBeVisible();
    await expect(field).toBeFocused();
    await expect(field).toHaveAttribute('aria-invalid', 'true');
    await expect(page.getByText(scenario.message, { exact: true })).toBeVisible();
    const description =
      scenario.field === 'name'
        ? '1–80 characters after trimming surrounding spaces. ' + scenario.message
        : scenario.field === 'email'
          ? 'Use a synthetic address, such as learner@example.test. ' + scenario.message
          : scenario.message;
    await expect(field).toHaveAccessibleDescription(description);
    if (scenario.field === 'name' || scenario.field === 'email')
      await expect(field).toHaveValue(scenario.value);
    await expect(scenario.field === 'name' ? signup.email : signup.name).toHaveValue(
      scenario.field === 'name' ? 'avery@example.test' : '  Avery Example  ',
    );
    if (scenario.field === 'consent') await field.check();
    else if (scenario.field === 'workshop') await field.selectOption('API testing');
    else await field.fill(scenario.field === 'name' ? 'Avery Example' : 'avery@example.test');
    await signup.review.click();
    await signup.confirm.click();
    await expect(signup.result.getByRole('definition')).toHaveText([
      'Avery Example',
      'avery@example.test',
      'API testing',
      'Independent',
      'Yes',
    ]);
    await expect(page.getByRole('alert')).toHaveCount(0);
  });
}

test('FORM-09 multiple errors focus the first unresolved field', async ({ signup }) => {
  await signup.review.click();
  await expect(signup.name).toBeFocused();
  await signup.name.fill('Avery');
  await signup.review.click();
  await expect(signup.email).toBeFocused();
  await expect(signup.name).toHaveAttribute('aria-invalid', 'false');
  await expect(signup.workshop).toHaveAttribute('aria-invalid', 'true');
  await expect(signup.consent).toHaveAttribute('aria-invalid', 'true');
});

for (const method of ['Keep editing', 'Escape'] as const) {
  test(`FORM-10 ${method} retains edits and the previous confirmed result`, async ({ signup }) => {
    await signup.submitExample();
    await signup.name.fill('Morgan Example');
    await signup.review.click();
    await expect(signup.dialog.getByRole('definition')).toHaveText([
      'Morgan Example',
      'avery@example.test',
      'API testing',
      'Independent',
      'Yes',
    ]);
    if (method === 'Escape') await signup.cancel.press('Escape');
    else await signup.cancel.click();
    await expect(signup.dialog).not.toBeVisible();
    await expect(signup.review).toBeFocused();
    await expect(signup.name).toHaveValue('Morgan Example');
    await expect(signup.result.getByRole('definition')).toHaveText([
      'Avery Example',
      'avery@example.test',
      'API testing',
      'Independent',
      'Yes',
    ]);
  });
}

test('FORM-11 a second confirmation replaces the previous result', async ({ signup }) => {
  await signup.submitExample();
  await signup.name.fill('Morgan Example');
  await signup.workshop.selectOption('Accessibility');
  await signup.review.click();
  await signup.confirm.click();
  await expect(signup.result.getByRole('definition')).toHaveText([
    'Morgan Example',
    'avery@example.test',
    'Accessibility',
    'Independent',
    'Yes',
  ]);
  await expect(signup.result.getByText('Avery Example', { exact: true })).toHaveCount(0);
});

test('FORM-12 modal focus wraps in both keyboard directions', async ({ signup, page }) => {
  await signup.fillExample();
  await signup.review.press('Enter');
  await expect(signup.cancel).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(signup.confirm).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(signup.cancel).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(signup.confirm).toBeFocused();
});

test('opening review keeps Keep editing fully visible in a short viewport @critical', async ({
  signup,
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 250 });
  await signup.fillExample();
  await signup.review.press('Enter');
  await expect(signup.cancel).toBeFocused();
  await expect(signup.cancel).toBeInViewport({ ratio: 1 });
});

test('Escape restores a fully visible review button in a short viewport @critical', async ({
  signup,
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 250 });
  await signup.fillExample();
  await signup.review.focus();
  // At high zoom a user can scroll part of an already focused control out of view.
  await signup.review.evaluate((button) => {
    window.scrollBy({ top: button.getBoundingClientRect().top + 20, behavior: 'instant' });
  });
  await expect
    .poll(() => signup.review.evaluate((button) => button.getBoundingClientRect().top))
    .toBeLessThan(0);
  await page.keyboard.press('Enter');
  await expect(signup.cancel).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(signup.dialog).not.toBeVisible();
  await expect(signup.review).toBeFocused();
  await expect(signup.review).toBeInViewport({ ratio: 1 });
});

test('FORM-13 keyboard-only completion at 320px yields the entered signup', async ({
  signup,
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await signup.name.focus();
  await page.keyboard.type('Keyboard Example');
  await page.keyboard.press('Tab');
  await page.keyboard.type('keyboard@example.test');
  await page.keyboard.press('Tab');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('radio', { name: 'Guided', exact: true })).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Space');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expect(signup.cancel).toBeFocused();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expect(signup.result.getByRole('definition')).toHaveText([
    'Keyboard Example',
    'keyboard@example.test',
    'Browser automation',
    'Independent',
    'Yes',
  ]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('FORM-14 reset restores initial fields and clears result and errors', async ({
  signup,
  page,
}) => {
  await signup.submitExample();
  await signup.email.fill('invalid');
  await signup.review.click();
  await expect(signup.email).toHaveAttribute('aria-invalid', 'true');
  await signup.reset.click();
  await expect(signup.name).toHaveValue('');
  await expect(signup.name).toBeFocused();
  await expect(signup.email).toHaveValue('');
  await expect(signup.workshop).toHaveValue('');
  await expect(page.getByRole('radio', { name: 'Guided', exact: true })).toBeChecked();
  await expect(signup.consent).not.toBeChecked();
  await expect(signup.email).toHaveAttribute('aria-invalid', 'false');
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(page.getByRole('status')).toContainText('Exercise reset.');
  await expect(page.getByRole('heading', { name: 'No signup confirmed yet' })).toBeVisible();
});

test('FORM-15 reset cannot change another tab or the shared theme', async ({
  signup,
  page,
  context,
}) => {
  await page.getByRole('radio', { name: 'Dark', exact: true }).check();
  const otherPage = await context.newPage();
  await otherPage.goto(signupRoute);
  const other = new SignupForm(otherPage);
  await other.submitExample();
  await other.name.fill('Unsubmitted edit');
  await signup.fillExample();
  await signup.reset.click();
  await expect(signup.name).toHaveValue('');
  await expect(other.name).toHaveValue('Unsubmitted edit');
  await expect(other.result.getByRole('definition')).toHaveText([
    'Avery Example',
    'avery@example.test',
    'API testing',
    'Independent',
    'Yes',
  ]);
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await otherPage.close();
});

for (const action of ['reload', 'route exit'] as const) {
  test(`FORM-16 ${action} discards draft and confirmed state`, async ({ signup, page }) => {
    await signup.submitExample();
    await signup.name.fill('Unsubmitted edit');
    if (action === 'reload') await page.reload();
    else {
      await page.getByRole('link', { name: 'All playground exercises' }).click();
      await expect(page).toHaveURL('/lab#area-detail');
      await expect(
        page.getByRole('heading', { name: 'Playwright Playground', exact: true }),
      ).toBeVisible();
      await page.goBack();
    }
    await expect(signup.name).toHaveValue('');
    await expect(signup.email).toHaveValue('');
    await expect(page.getByRole('heading', { name: 'No signup confirmed yet' })).toBeVisible();
  });
}

test('FORM-17 name input accepts 80 characters and prevents extra typing', async ({ signup }) => {
  await signup.fillExample();
  await signup.name.fill('A'.repeat(80));
  await signup.name.pressSequentially('B');
  await expect(signup.name).toHaveValue('A'.repeat(80));
  await signup.review.click();
  await signup.confirm.click();
  await expect(signup.result.getByRole('definition')).toHaveText([
    'A'.repeat(80),
    'avery@example.test',
    'API testing',
    'Independent',
    'Yes',
  ]);
});
