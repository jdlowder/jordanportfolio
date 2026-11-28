import { scanAccessibility } from '../fixtures/accessibility';
import { expect, test, type Page } from '@playwright/test';

const route = '/lab/forms/workshop-signup';
const track = (page: Page) => page.getByRole('combobox', { name: 'Track', exact: true });
const topic = (page: Page) => page.getByRole('combobox', { name: 'Topic', exact: true });
const notes = (page: Page) => page.getByRole('textbox', { name: 'Practice notes (optional)' });
const suggestions = (page: Page) => page.getByRole('listbox', { name: 'Topic suggestions' });
const result = (page: Page) => page.getByRole('region', { name: 'Signup result' });
const submit = (page: Page) => page.getByRole('button', { name: 'Submit signup' });
const reset = (page: Page) => page.getByRole('button', { name: 'Reset exercise' });

async function chooseCsvTopic(page: Page) {
  await track(page).selectOption({ label: 'Data validation' });
  await topic(page).fill('csv');
  await suggestions(page).getByRole('option', { name: 'CSV imports', exact: true }).click();
}

test('WORKSHOP-01 catalog link opens the exercise with its blank dependent field disabled', async ({
  page,
}) => {
  await page.goto('/lab');
  await page.getByRole('link', { name: 'Try conditional inputs and topic autocomplete' }).click();
  await expect(page).toHaveURL(route);
  await expect(page).toHaveTitle('Jordan Lowder — Workshop signup');
  await expect(page.getByRole('heading', { name: 'Workshop signup' })).toBeFocused();
  await expect(track(page)).toHaveValue('');
  await expect(track(page)).toHaveAttribute('aria-required', 'true');
  await expect(track(page).and(page.locator(':invalid'))).toHaveCount(0);
  await expect(track(page)).not.toHaveAttribute('aria-invalid');
  await expect(topic(page)).toBeDisabled();
});

test('WORKSHOP-02 suggestions filter by trimmed text and current track in fixture order', async ({
  page,
}) => {
  await page.goto(route);
  await track(page).selectOption({ label: 'Browser testing' });
  await topic(page).fill('  BrOwSeR  ');
  await expect(suggestions(page).getByRole('option')).toHaveText([
    'Browser basics',
    'Browser permissions',
  ]);
  await topic(page).fill('MiSs');
  await expect(suggestions(page).getByRole('option')).toHaveText(['Browser permissions']);
  await topic(page).fill('SQL');
  await expect(topic(page)).toHaveAttribute('aria-expanded', 'false');
  await expect(suggestions(page)).toBeHidden();
  await expect(page.getByRole('status').filter({ hasText: 'No matching topics' })).toHaveText(
    'No matching topics. Try a different search.',
  );
});

test('WORKSHOP-03 changing tracks clears a committed topic and prevents submitting it', async ({
  page,
}) => {
  await page.goto(route);
  await chooseCsvTopic(page);
  await notes(page).fill('Keep these notes');
  await track(page).selectOption({ label: 'Browser testing' });
  await expect(topic(page)).toHaveValue('');
  await expect(suggestions(page)).toBeHidden();
  await expect(notes(page)).toHaveValue('Keep these notes');
  await submit(page).click();
  await expect(topic(page)).toHaveAccessibleDescription(/Choose a topic from the suggestions/);
  await expect(topic(page)).toBeFocused();
  await topic(page).press('ArrowDown');
  await expect(suggestions(page).getByRole('option')).toHaveText([
    'Browser basics',
    'Browser permissions',
    'Visual checks',
  ]);
  await expect(result(page).getByRole('status')).toHaveText('No signup submitted.');
});

test('WORKSHOP-04 missing track focuses the first invalid field and preserves notes', async ({
  page,
}) => {
  await page.goto(route);
  await notes(page).fill('Explore a missing track');
  await submit(page).click();
  await expect(track(page)).toBeFocused();
  await expect(track(page)).toHaveAttribute('aria-invalid', 'true');
  await expect(track(page)).toHaveAccessibleDescription('Choose a workshop track.');
  await expect(topic(page)).toBeDisabled();
  await expect(notes(page)).toHaveValue('Explore a missing track');

  await reset(page).press('Enter');
  await expect(track(page)).toBeFocused();
  await expect(track(page)).not.toHaveAttribute('aria-invalid');
  await expect(track(page)).toHaveAccessibleDescription('');
});

test('WORKSHOP-05 typing an exact label requires explicit selection before submission', async ({
  page,
}) => {
  await page.goto(route);
  await track(page).selectOption({ label: 'Data validation' });
  await topic(page).fill('SQL checks');
  await submit(page).click();
  await expect(topic(page)).toBeFocused();
  await expect(topic(page)).toHaveAttribute('aria-invalid', 'true');
  await expect(topic(page)).toHaveValue('SQL checks');
  await expect(result(page).getByRole('status')).toHaveText('No signup submitted.');
  await topic(page).press('ArrowDown');
  await topic(page).press('Enter');
  await expect(topic(page)).not.toHaveAttribute('aria-invalid');
  await submit(page).click();
  await expect(result(page).getByRole('definition')).toHaveText([
    'Data validation',
    'SQL checks',
    'None',
  ]);
});

test('WORKSHOP-06 keyboard highlights the actual option and Enter commits without submitting @critical', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto(route);
  await track(page).selectOption({ label: 'Browser testing' });
  await track(page).press('Tab');
  await expect(topic(page)).toBeFocused();
  await page.keyboard.type('browser');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  const active = suggestions(page).getByRole('option', {
    name: 'Browser permissions',
    selected: true,
  });
  await expect(active).toBeVisible();
  await expect(topic(page)).toHaveAttribute('aria-activedescendant', 'topic-browser-permissions');
  await expect(active).toHaveAttribute('id', 'topic-browser-permissions');
  await expect(topic(page)).toBeFocused();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.keyboard.press('Enter');
  await expect(topic(page)).toHaveValue('Browser permissions');
  await expect(topic(page)).not.toHaveAttribute('aria-activedescendant');
  await expect(suggestions(page)).toBeHidden();
  await expect(result(page).getByRole('status')).toHaveText('No signup submitted.');
});

test('WORKSHOP-07 Escape dismisses virtual focus while preserving the typed query', async ({
  page,
}) => {
  await page.goto(route);
  await track(page).selectOption({ label: 'Data validation' });
  await topic(page).fill('c');
  await topic(page).press('ArrowUp');
  await expect(suggestions(page).getByRole('option', { selected: true })).toHaveText('SQL checks');
  await topic(page).press('Escape');
  await expect(topic(page)).toHaveValue('c');
  await expect(topic(page)).toBeFocused();
  await expect(topic(page)).toHaveAttribute('aria-expanded', 'false');
  await expect(topic(page)).not.toHaveAttribute('aria-activedescendant');
  await expect(suggestions(page)).toBeHidden();
});

test('WORKSHOP-ARIA the named listbox exposes ordered options and the active selection @critical', async ({
  page,
}) => {
  await page.goto(route);
  await track(page).selectOption({ label: 'Browser testing' });
  await topic(page).fill('browser');
  await topic(page).press('ArrowDown');
  await topic(page).press('ArrowDown');

  await expect(suggestions(page)).toMatchAriaSnapshot(`
    - listbox "Topic suggestions":
      - /children: deep-equal
      - option "Browser basics" [selected=false]
      - option "Browser permissions" [selected]
  `);
  await expect(topic(page)).toHaveAttribute('aria-expanded', 'true');
  const listboxId = await suggestions(page).getAttribute('id');
  expect(listboxId).toMatch(/^\S+$/);
  await expect(topic(page)).toHaveAttribute('aria-controls', listboxId ?? '');
  await expect(topic(page)).toBeFocused();
});

test('WORKSHOP-08 Tab moves past the options without accepting the highlighted choice', async ({
  page,
}) => {
  await page.goto(route);
  await track(page).selectOption({ label: 'Data validation' });
  await topic(page).fill('data');
  await topic(page).press('ArrowDown');
  await expect(suggestions(page).getByRole('option', { selected: true })).toHaveText(
    'Data reconciliation',
  );
  await page.keyboard.press('Tab');
  await expect(notes(page)).toBeFocused();
  await expect(topic(page)).toHaveValue('data');
  await expect(suggestions(page)).toBeHidden();
  await submit(page).click();
  await expect(topic(page)).toHaveAttribute('aria-invalid', 'true');
});

test.describe('touch input', () => {
  test.use({ hasTouch: true, viewport: { width: 375, height: 800 } });

  test('WORKSHOP-09 tapping a suggestion submits the exact track, topic, and notes', async ({
    page,
  }) => {
    await page.goto(route);
    await track(page).selectOption({ label: 'Browser testing' });
    await topic(page).tap();
    await suggestions(page).getByRole('option', { name: 'Visual checks' }).tap();
    await expect(topic(page)).toHaveValue('Visual checks');
    await notes(page).fill('Inspect the mobile layout');
    await submit(page).tap();
    await expect(result(page).getByRole('definition')).toHaveText([
      'Browser testing',
      'Visual checks',
      'Inspect the mobile layout',
    ]);
  });
});

test('WORKSHOP-10 editing a confirmed topic invalidates its selection and clears the result', async ({
  page,
}) => {
  await page.goto(route);
  await chooseCsvTopic(page);
  await submit(page).click();
  await expect(result(page).getByRole('definition')).toHaveText([
    'Data validation',
    'CSV imports',
    'None',
  ]);
  await topic(page).fill('CSV');
  await topic(page).fill('CSV imports');
  await expect(result(page).getByRole('status')).toHaveText('No signup submitted.');
  await submit(page).click();
  await expect(topic(page)).toHaveAttribute('aria-invalid', 'true');
});

test('WORKSHOP-11 reset clears the local entry and result, restores focus, and retains theme', async ({
  page,
}) => {
  await page.goto(route);
  await page.getByRole('radio', { name: 'Dark', exact: true }).check();
  await chooseCsvTopic(page);
  await notes(page).fill('Synthetic notes');
  await submit(page).click();
  await expect(result(page).getByRole('status')).toHaveText('Practice signup submitted.');
  await reset(page).press('Enter');
  await expect(track(page)).toHaveValue('');
  await expect(track(page)).toBeFocused();
  await expect(track(page).and(page.locator(':invalid'))).toHaveCount(0);
  await expect(track(page)).not.toHaveAttribute('aria-invalid');
  await expect(topic(page)).toBeDisabled();
  await expect(topic(page)).toHaveValue('');
  await expect(notes(page)).toHaveValue('');
  await expect(result(page).getByRole('status')).toHaveText('No signup submitted.');
  await expect(page.getByRole('radio', { name: 'Dark', exact: true })).toBeChecked();
});

test('WORKSHOP-12 reload restores the blank exercise without resubmitting', async ({ page }) => {
  await page.goto(route);
  await chooseCsvTopic(page);
  await notes(page).fill('Synthetic notes');
  await submit(page).click();
  await expect(result(page).getByRole('status')).toHaveText('Practice signup submitted.');
  await page.reload();
  await expect(track(page)).toHaveValue('');
  await expect(topic(page)).toBeDisabled();
  await expect(notes(page)).toHaveValue('');
  await expect(result(page).getByRole('status')).toHaveText('No signup submitted.');
});

for (const theme of ['light', 'dark'] as const) {
  for (const state of ['initial', 'expanded', 'invalid'] as const) {
    test(`WORKSHOP-AXE ${state} / ${theme} @a11y`, async ({ page }) => {
      await page.setViewportSize({ width: theme === 'light' ? 1440 : 375, height: 850 });
      await page.emulateMedia({ colorScheme: theme });
      await page.goto(route);
      if (state !== 'initial') await track(page).selectOption({ label: 'Data validation' });
      if (state === 'expanded') {
        await topic(page).press('ArrowDown');
        await expect(suggestions(page).getByRole('option', { selected: true })).toHaveText(
          'CSV imports',
        );
      }
      if (state === 'invalid') {
        await submit(page).click();
        await expect(topic(page)).toHaveAttribute('aria-invalid', 'true');
      }
      expect((await scanAccessibility(page, { bestPractice: true })).violations).toEqual([]);
    });
  }
}
