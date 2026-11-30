import { scanAccessibility } from '../fixtures/accessibility';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

const path = '/lab/forms/test-plan-builder';
const continueToChecks = (page: Page) => page.getByRole('button', { name: 'Continue to checks' });
const reviewPlan = (page: Page) => page.getByRole('button', { name: 'Review plan' });
const back = (page: Page) => page.getByRole('button', { name: 'Back', exact: true });
const account = (page: Page) => page.getByRole('radio', { name: 'Account form' });
const copyPlan = (page: Page) => page.getByRole('button', { name: 'Copy practice plan' });

test('PLAN-01 catalog opens the builder at its first step', async ({ page }) => {
  await page.goto('/lab');
  await page.getByRole('link', { name: 'Try multi-step plan building' }).click();
  await expect(page).toHaveURL(path);
  await expect(page.getByRole('heading', { name: 'Test plan builder' })).toBeFocused();
  await expect(page.getByRole('heading', { name: 'Choose a workflow' })).toBeVisible();
  await expect(account(page)).not.toBeChecked();
});

test('PLAN-02 an empty workflow is rejected and keyboard focus returns to the choices', async ({
  page,
}) => {
  await page.goto(path);
  await continueToChecks(page).press('Enter');
  await expect(page.getByRole('alert')).toHaveText('Choose a workflow to continue.');
  await expect(account(page)).toBeFocused();
  await expect(account(page)).toHaveAccessibleDescription('Choose a workflow to continue.');
  await expect(page.getByRole('heading', { name: 'Choose a workflow' })).toBeVisible();
});

test('PLAN-03 check selection is required before review', async ({ page }) => {
  await page.goto(path);
  await account(page).check();
  await continueToChecks(page).click();
  await reviewPlan(page).press('Enter');
  await expect(page.getByRole('alert')).toHaveText('Select at least one check to continue.');
  const firstCheck = page.getByRole('checkbox', { name: 'Required field errors' });
  await expect(firstCheck).toBeFocused();
  await expect(firstCheck).toHaveAccessibleDescription('Select at least one check to continue.');
  await reviewPlan(page).press('Enter');
  await expect(firstCheck).toBeFocused();
});

test('PLAN-04 Back preserves the plan and a revised checklist controls confirmation @critical', async ({
  page,
}) => {
  await page.goto(path);
  await account(page).check();
  await continueToChecks(page).press('Enter');
  const checkHeading = page.getByRole('heading', { name: 'Select checks' });
  await expect(checkHeading).toBeFocused();
  await expect(checkHeading).toHaveAccessibleDescription('Step 2 of 3');
  const keyboard = page.getByRole('checkbox', { name: 'Keyboard submission' });
  const required = page.getByRole('checkbox', { name: 'Required field errors' });
  await keyboard.check();
  await required.check();
  await reviewPlan(page).press('Enter');
  await expect(page.getByRole('heading', { name: 'Review the plan' })).toBeFocused();
  await expect(page.getByRole('listitem')).toHaveText([
    'Required field errors',
    'Keyboard submission',
  ]);
  await back(page).press('Enter');
  await expect(required).toBeChecked();
  await expect(keyboard).toBeChecked();
  await back(page).press('Enter');
  await expect(account(page)).toBeChecked();
  await continueToChecks(page).press('Enter');
  await required.uncheck();
  await reviewPlan(page).press('Enter');
  await page.getByRole('button', { name: 'Create practice plan' }).press('Enter');
  await expect(page.getByRole('heading', { name: 'Practice plan created' })).toBeFocused();
  await expect(page.getByRole('definition')).toHaveText(['Account form', 'Keyboard submission']);
});

test('PLAN-05 changing the workflow removes incompatible choices instead of restoring them', async ({
  page,
}) => {
  await page.goto(path);
  await account(page).check();
  await continueToChecks(page).click();
  await page.getByRole('checkbox', { name: 'Keyboard submission' }).check();
  await back(page).click();
  await page.getByRole('radio', { name: 'Resource table' }).check();
  await continueToChecks(page).click();
  await expect(page.getByRole('checkbox', { name: 'Keyboard submission' })).toHaveCount(0);
  await expect(page.getByRole('checkbox', { name: 'Exact filtered rows' })).not.toBeChecked();
  await back(page).click();
  await account(page).check();
  await continueToChecks(page).click();
  await expect(page.getByRole('checkbox', { name: 'Keyboard submission' })).not.toBeChecked();
});

for (const action of ['reset', 'reload'] as const) {
  test(`PLAN-06 ${action} discards the plan and preserves appearance`, async ({ page }) => {
    await page.goto(path);
    await page.getByRole('radio', { name: 'Dark', exact: true }).check();
    await account(page).check();
    await continueToChecks(page).click();
    await page.getByRole('checkbox', { name: 'Keyboard submission' }).check();
    await reviewPlan(page).click();
    if (action === 'reset') {
      await page.getByRole('button', { name: 'Reset exercise' }).click();
      await expect(page.getByRole('heading', { name: 'Choose a workflow' })).toBeFocused();
    } else {
      await page.reload();
    }
    await expect(account(page)).not.toBeChecked();
    await expect(page.getByRole('form', { name: 'Choose a workflow' })).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  });
}

test('PLAN-07 only a completed plan can request the native print dialog', async ({ page }) => {
  await page.goto(path);
  const print = page.getByRole('button', { name: 'Print practice plan' });
  await expect(print).toHaveCount(0);
  await account(page).check();
  await continueToChecks(page).click();
  await expect(print).toHaveCount(0);
  await page.getByRole('checkbox', { name: 'Keyboard submission' }).check();
  await reviewPlan(page).click();
  await expect(print).toHaveCount(0);
  await page.getByRole('button', { name: 'Create practice plan' }).click();
  await page.evaluate(() => {
    window.print = () => console.info('Native print requested');
  });
  const request = page.waitForEvent(
    'console',
    (message) => message.text() === 'Native print requested',
  );
  await print.press('Enter');
  await request;
  await expect(print).toBeFocused();
  await expect(page.getByRole('definition')).toHaveText(['Account form', 'Keyboard submission']);
  await page.getByRole('button', { name: 'Reset exercise' }).click();
  await expect(print).toHaveCount(0);
});

test('PLAN-08 print media shows only the completed plan, even in dark appearance @critical', async ({
  page,
}) => {
  await page.goto(path);
  await page.getByRole('radio', { name: 'Dark', exact: true }).check();
  await page.getByRole('radio', { name: 'Resource table' }).check();
  await continueToChecks(page).click();
  await page.getByRole('checkbox', { name: 'Pagination without duplicates' }).check();
  await page.getByRole('checkbox', { name: 'Exact filtered rows' }).check();
  await reviewPlan(page).click();
  const navigation = page.getByRole('navigation', { name: 'Main navigation' });
  const root = page.locator('html');
  await page.emulateMedia({ media: 'print' });
  await expect(navigation).toBeVisible();
  await expect(root).toHaveCSS('color-scheme', 'dark');
  await page.emulateMedia({ media: 'screen' });
  await page.keyboard.press('Tab');
  await expect(back(page)).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Create practice plan' })).toBeFocused();
  await page.keyboard.press('Enter');
  const completedHeading = page.getByRole('heading', { name: 'Practice plan created' });
  await expect(completedHeading).toBeFocused();
  await expect(completedHeading).toHaveCSS('outline-style', 'solid');
  await page.emulateMedia({ media: 'print' });
  await expect(completedHeading).toBeVisible();
  await expect(completedHeading).toHaveCSS('outline-style', 'none');
  await expect(page.getByRole('definition').first()).toHaveText('Resource table');
  const checks = page.getByRole('listitem');
  await expect(checks).toHaveText(['Exact filtered rows', 'Pagination without duplicates']);
  await expect(checks.first()).toBeVisible();
  await expect(checks.last()).toBeVisible();
  await expect(root).toHaveCSS('color-scheme', 'light');
  await expect(root).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  await expect(checks.first()).toHaveCSS('color', 'rgb(17, 17, 17)');
  await expect(navigation).toBeHidden();
  await expect(page.getByRole('contentinfo')).toBeHidden();
  await expect(page.getByRole('link', { name: 'Back to the playground' })).toBeHidden();
  await expect(page.getByRole('button', { name: 'Print practice plan' })).toBeHidden();
  await expect(copyPlan(page)).toBeHidden();
  await expect(page.getByRole('button', { name: 'Reset exercise' })).toBeHidden();
  await page.emulateMedia({ media: 'screen' });
  await expect(navigation).toBeVisible();
  await expect(completedHeading).toHaveCSS('outline-style', 'solid');
  await expect(page.getByRole('button', { name: 'Print practice plan' })).toBeVisible();
  await expect(page.getByRole('radio', { name: 'Dark', exact: true })).toBeChecked();
  await expect(root).toHaveCSS('color-scheme', 'dark');
});

test('PLAN-09 keyboard copy writes the exact confirmed plan to Chromium’s clipboard', async ({
  page,
  context,
  browserName,
}) => {
  test.skip(
    browserName !== 'chromium',
    'Native clipboard readback is supported in this Chromium lane.',
  );
  await page.goto(path);
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], {
    origin: new URL(page.url()).origin,
  });
  await account(page).check();
  await continueToChecks(page).press('Enter');
  await page.getByRole('checkbox', { name: 'Keyboard submission' }).check();
  await page.getByRole('checkbox', { name: 'Required field errors' }).check();
  await reviewPlan(page).press('Enter');
  await expect(copyPlan(page)).toHaveCount(0);
  await page.getByRole('button', { name: 'Create practice plan' }).press('Enter');
  await copyPlan(page).press('Enter');
  await expect(page.getByRole('status')).toHaveText('Practice plan copied.');
  await expect(copyPlan(page)).toBeFocused();
  const clipboard = await page.evaluate(() => navigator.clipboard.readText());
  expect(clipboard.replaceAll('\r\n', '\n')).toBe(
    'Practice test plan\nSynthetic workflow: Account form\n\n- Required field errors\n- Keyboard submission',
  );
});

test('PLAN-10 clipboard denial offers the selected plan text and reset discards it @critical @fault', async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: () => Promise.reject(new DOMException('Clipboard denied', 'NotAllowedError')),
      },
    });
  });
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto(path);
  await page.getByRole('radio', { name: 'Resource table' }).check();
  await continueToChecks(page).press('Enter');
  await page.getByRole('checkbox', { name: 'Stable ordering for tied values' }).check();
  await reviewPlan(page).press('Enter');
  await page.getByRole('button', { name: 'Create practice plan' }).press('Enter');
  const text = page.getByRole('textbox', { name: 'Practice plan text' });
  await expect(text).toBeHidden();
  await copyPlan(page).press('Enter');
  await expect(page.getByRole('status')).toHaveText(
    'Clipboard access is unavailable. Copy the plan text manually.',
  );
  await expect(text).toBeFocused();
  await expect(text).toHaveAttribute('readonly', '');
  const selectedText = await text.evaluate((element) => {
    if (!(element instanceof HTMLTextAreaElement)) throw new Error('Expected plan text field.');
    return element.value.slice(element.selectionStart, element.selectionEnd);
  });
  expect(selectedText).toBe(
    'Practice test plan\nSynthetic workflow: Resource table\n\n- Stable ordering for tied values',
  );
  await page.emulateMedia({ media: 'print' });
  await expect(text).toBeHidden();
  await expect(page.getByRole('listitem')).toHaveText(['Stable ordering for tied values']);
  await page.emulateMedia({ media: 'screen' });
  await page.getByRole('button', { name: 'Reset exercise' }).press('Enter');
  await expect(page.getByRole('heading', { name: 'Choose a workflow' })).toBeFocused();
  await expect(copyPlan(page)).toHaveCount(0);
  await expect(text).toHaveCount(0);
});

test('PLAN-11 duplicate activation while copying makes one clipboard write @critical @fault', async ({
  page,
}) => {
  await page.goto(path);
  const clipboard = await page.evaluateHandle(() => {
    const writes: string[] = [];
    let finish: () => void = () => {};
    const heldWrite = new Promise<void>((resolve) => {
      finish = resolve;
    });
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText(text: string) {
          writes.push(text);
          return heldWrite;
        },
      },
    });
    return { writes, finish };
  });
  await account(page).check();
  await continueToChecks(page).press('Enter');
  await page.getByRole('checkbox', { name: 'Keyboard submission' }).check();
  await reviewPlan(page).press('Enter');
  await page.getByRole('button', { name: 'Create practice plan' }).press('Enter');
  const copy = copyPlan(page);
  await copy.focus();
  await copy.evaluate((button) => {
    if (!(button instanceof HTMLButtonElement)) throw new Error('Expected a copy button.');
    button.click();
    button.click();
  });
  await expect(page.getByRole('status')).toHaveText('Copying practice plan…');
  await expect(copy).toBeDisabled();
  const contents = 'Practice test plan\nSynthetic workflow: Account form\n\n- Keyboard submission';
  expect(await clipboard.evaluate(({ writes }) => writes)).toEqual([contents]);
  await clipboard.evaluate(({ finish }) => finish());
  await expect(page.getByRole('status')).toHaveText('Practice plan copied.');
  await expect(copy).toBeEnabled();
  await expect(copy).toBeFocused();
  await copy.press('Enter');
  await expect(page.getByRole('status')).toHaveText('Practice plan copied.');
  expect(await clipboard.evaluate(({ writes }) => writes)).toEqual([contents, contents]);
  await clipboard.dispose();
});

test('PLAN-AXE the check step error is accessible at 320px in dark mode @a11y', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 750 });
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto(path);
  await account(page).check();
  await continueToChecks(page).click();
  await reviewPlan(page).click();
  await expect(page.getByRole('alert')).toBeVisible();
  const result = await scanAccessibility(page, { bestPractice: true });
  expect(result.violations).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
