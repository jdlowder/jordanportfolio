import { workingExerciseLink } from '../fixtures/catalog';
import { scanAccessibility } from '../fixtures/accessibility';
import { expect, test, type Page } from '@playwright/test';

const route = '/lab/forms/autosave-notes';
const key = 'playground:autosave-note';
const editor = (page: Page) => page.getByRole('region', { name: 'Note editor' });
const note = (page: Page) => editor(page).getByRole('textbox', { name: 'Practice note' });
const status = (page: Page) => editor(page).getByRole('status');
const saved = (page: Page) => page.getByRole('region', { name: 'Saved note' });
const undo = (page: Page) => page.getByRole('button', { name: 'Undo last save' });
const reset = (page: Page) => page.getByRole('button', { name: 'Reset exercise' });

async function openWithPausedClock(page: Page) {
  await page.clock.install({ time: new Date('2026-01-01T08:00:00Z') });
  await page.goto(route);
  await page.clock.pauseAt(new Date('2026-01-01T09:00:00Z'));
}

async function saveByEditing(page: Page, text: string) {
  await note(page).fill(text);
  await page.clock.runFor(1000);
  await expect(status(page)).toContainText('Note saved in this tab.');
}

function readStoredNote(page: Page) {
  return page.evaluate((name) => sessionStorage.getItem(name), key);
}

async function rejectNextWrite(page: Page) {
  await page.evaluate((storageKey) => {
    const setItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (name, value) {
      if (this === sessionStorage && name === storageKey) {
        Storage.prototype.setItem = setItem;
        throw new DOMException('Full', 'QuotaExceededError');
      }
      setItem.call(this, name, value);
    };
  }, key);
}

async function holdExerciseTimerForScan(page: Page, delay: number) {
  await page.evaluate((expectedDelay) => {
    const browser: Window = window;
    const schedule = browser.setTimeout;
    browser.setTimeout = (handler, timeout, ...args: unknown[]) => {
      const timer = schedule.call(browser, handler, timeout, ...args);
      if (timeout === expectedDelay) {
        browser.setTimeout = schedule;
        browser.clearTimeout(timer);
      }
      return timer;
    };
  }, delay);
}

test('AUTOSAVE-01 catalog opens the blank exercise and its heading receives focus', async ({
  page,
}) => {
  await page.goto('/lab');
  await page.getByRole('link', { name: 'Try autosave and timed undo' }).click();
  await expect(page).toHaveURL(route);
  await expect(page).toHaveTitle('Jordan Lowder — Autosave notes');
  await expect(page.getByRole('heading', { name: 'Autosave notes' })).toBeFocused();
  await expect(note(page)).toHaveValue('');
  await expect(undo(page)).toBeDisabled();
});

test('AUTOSAVE-02 debounce restarts on edit and commits the final note at 1000 ms @critical', async ({
  page,
}) => {
  await openWithPausedClock(page);
  await note(page).fill('First edit');
  await page.clock.runFor(600);
  const finalText = '  Final edit\nwith spacing  ';
  await note(page).fill(finalText);
  await page.clock.runFor(400);
  await expect(status(page)).toHaveText('Autosave pending.');
  expect(await readStoredNote(page)).toBeNull();
  await page.clock.runFor(599);
  await expect(saved(page)).toContainText('The saved note is empty.');
  expect(await readStoredNote(page)).toBeNull();
  await page.clock.runFor(1);
  await expect(status(page)).toContainText('Note saved in this tab.');
  expect(await saved(page).getByText('Final edit with spacing').textContent()).toBe(finalText);
  expect(await readStoredNote(page)).toBe('{"version":1,"text":"  Final edit\\nwith spacing  "}');
});

test('AUTOSAVE-03 returning to the saved value cancels the write and closes undo', async ({
  page,
}) => {
  await openWithPausedClock(page);
  await saveByEditing(page, 'Saved note');
  await note(page).fill('Temporary change');
  await expect(undo(page)).toBeDisabled();
  await note(page).fill('Saved note');
  await page.clock.runFor(6000);
  await expect(status(page)).toHaveText('No unsaved changes.');
  await expect(undo(page)).toBeDisabled();
  expect(await readStoredNote(page)).toBe('{"version":1,"text":"Saved note"}');
});

test('AUTOSAVE-04 undo just before expiry restores and persists the previous note once', async ({
  page,
}) => {
  await openWithPausedClock(page);
  await saveByEditing(page, 'Previous saved note');
  await saveByEditing(page, 'Latest saved note');
  await page.clock.runFor(4999);
  await expect(undo(page)).toBeEnabled();
  await undo(page).press('Enter');
  await expect(status(page)).toHaveText('Previous note restored and saved.');
  await expect(note(page)).toHaveValue('Previous saved note');
  await expect(saved(page)).toContainText('Previous saved note');
  await expect(undo(page)).toBeDisabled();
  await page.clock.runFor(1000);
  await expect(status(page)).toHaveText('Previous note restored and saved.');
  await page.reload();
  await expect(note(page)).toHaveValue('Previous saved note');
  await expect(undo(page)).toBeDisabled();
});

test('AUTOSAVE-05 at 5000 ms undo expires while retaining keyboard focus and the latest note', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await openWithPausedClock(page);
  await saveByEditing(page, 'Keep at expiry');
  await undo(page).focus();
  await page.clock.runFor(4999);
  await expect(undo(page)).toBeEnabled();
  await page.clock.runFor(1);
  await expect(undo(page)).toBeDisabled();
  await expect(undo(page)).toBeFocused();
  await expect(status(page)).toHaveText('Undo expired. The latest note is saved.');
  await undo(page).press('Enter');
  await expect(note(page)).toHaveValue('Keep at expiry');
  expect(await readStoredNote(page)).toBe('{"version":1,"text":"Keep at expiry"}');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('AUTOSAVE-06 undoing the first save restores an empty note', async ({ page }) => {
  await openWithPausedClock(page);
  await saveByEditing(page, 'First note');
  await undo(page).press('Enter');
  await expect(note(page)).toHaveValue('');
  await expect(saved(page)).toContainText('The saved note is empty.');
  expect(await readStoredNote(page)).toBe('{"version":1,"text":""}');
});

test('AUTOSAVE-07 clearing a saved note persists the empty value', async ({ page }) => {
  await openWithPausedClock(page);
  await saveByEditing(page, 'Remove this content');
  await saveByEditing(page, '');
  await page.reload();
  await expect(status(page)).toHaveText('Saved note restored.');
  await expect(note(page)).toHaveValue('');
});

for (const lifecycle of ['reload', 'route exit'] as const) {
  test(`AUTOSAVE-08 ${lifecycle} restores the saved snapshot and discards pending edits`, async ({
    page,
  }) => {
    await openWithPausedClock(page);
    await saveByEditing(page, 'Last saved version');
    await note(page).fill('Unsaved revision');
    if (lifecycle === 'reload') await page.reload();
    else {
      await page.getByRole('link', { name: 'Back to the playground' }).press('Enter');
      await (await workingExerciseLink(page, 'Autosave notes')).press('Enter');
    }
    await page.clock.runFor(6000);
    await expect(status(page)).toHaveText('Saved note restored.');
    await expect(note(page)).toHaveValue('Last saved version');
    await expect(undo(page)).toBeDisabled();
    expect(await readStoredNote(page)).toBe('{"version":1,"text":"Last saved version"}');
  });
}

for (const stage of ['pending save', 'active undo'] as const) {
  test(`AUTOSAVE-09 reset during ${stage} clears only the exercise and cancels timers`, async ({
    page,
  }) => {
    await openWithPausedClock(page);
    await page.getByRole('radio', { name: 'Dark', exact: true }).press('Space');
    const savedDraft = '{"version":1,"title":"Other exercise","notes":"Keep this"}';
    await page.evaluate(
      (value) => sessionStorage.setItem('playground:saved-draft', value),
      savedDraft,
    );
    await saveByEditing(page, 'Autosaved version');
    if (stage === 'pending save') await note(page).fill('Pending version');
    await reset(page).press('Enter');
    await expect(note(page)).toBeFocused();
    await page.clock.runFor(7000);
    await expect(note(page)).toHaveValue('');
    await expect(status(page)).toHaveText('Exercise reset.');
    await expect(undo(page)).toBeDisabled();
    expect(await readStoredNote(page)).toBeNull();
    expect(await page.evaluate(() => sessionStorage.getItem('playground:saved-draft'))).toBe(
      savedDraft,
    );
    await expect(page.getByRole('radio', { name: 'Dark', exact: true })).toBeChecked();
  });
}

test('AUTOSAVE-10 a rejected autosave keeps the edit and last successful snapshot @fault', async ({
  page,
}) => {
  await openWithPausedClock(page);
  await saveByEditing(page, 'Last good version');
  await rejectNextWrite(page);
  await note(page).fill('Unsaved text');
  await page.clock.runFor(1000);
  await expect(status(page)).toContainText('Could not save the note.');
  await expect(note(page)).toHaveValue('Unsaved text');
  await expect(saved(page)).toContainText('Last good version');
  await expect(undo(page)).toBeDisabled();
  expect(await readStoredNote(page)).toBe('{"version":1,"text":"Last good version"}');
  await saveByEditing(page, 'Edited again');
  expect(await readStoredNote(page)).toBe('{"version":1,"text":"Edited again"}');
});

test('AUTOSAVE-11 a rejected undo preserves the saved note and original deadline @fault', async ({
  page,
}) => {
  await openWithPausedClock(page);
  await saveByEditing(page, 'Prior note');
  await saveByEditing(page, 'Keep after failure');
  await page.clock.runFor(4999);
  await rejectNextWrite(page);
  await undo(page).press('Enter');
  await expect(status(page)).toContainText('Could not restore the previous note.');
  await expect(note(page)).toHaveValue('Keep after failure');
  await expect(undo(page)).toBeEnabled();
  await page.clock.runFor(1);
  await expect(undo(page)).toBeDisabled();
  expect(await readStoredNote(page)).toBe('{"version":1,"text":"Keep after failure"}');
});

test('AUTOSAVE-12 a failed reset preserves the edit and its already scheduled save @fault', async ({
  page,
}) => {
  await openWithPausedClock(page);
  await saveByEditing(page, 'Previous version');
  await page.evaluate((storageKey) => {
    const removeItem = Storage.prototype.removeItem;
    Storage.prototype.removeItem = function (name) {
      if (this === sessionStorage && name === storageKey)
        throw new DOMException('Denied', 'SecurityError');
      removeItem.call(this, name);
    };
  }, key);
  await note(page).fill('Keep the pending edit');
  await reset(page).press('Enter');
  await expect(status(page)).toContainText('Could not reset the note.');
  await expect(note(page)).toHaveValue('Keep the pending edit');
  await expect(saved(page)).toContainText('Previous version');
  await page.clock.runFor(1000);
  await expect(saved(page)).toContainText('Keep the pending edit');
  expect(await readStoredNote(page)).toBe('{"version":1,"text":"Keep the pending edit"}');
});

test('AUTOSAVE-13 an invalid snapshot can be replaced with a valid note', async ({ page }) => {
  await openWithPausedClock(page);
  await page.evaluate(
    (name) => sessionStorage.setItem(name, '{"version":2,"text":"Ignore this"}'),
    key,
  );
  await page.reload();
  await expect(status(page)).toContainText('The saved note could not be read.');
  await expect(note(page)).toHaveValue('');
  await saveByEditing(page, 'Replacement note');
  expect(await readStoredNote(page)).toBe('{"version":1,"text":"Replacement note"}');
});

for (const theme of ['light', 'dark'] as const) {
  for (const stage of ['initial', 'pending', 'undo available'] as const) {
    test(`AUTOSAVE-AXE ${stage} / ${theme} @a11y`, async ({ page }) => {
      await page.setViewportSize({ width: theme === 'light' ? 1440 : 375, height: 850 });
      await page.emulateMedia({ colorScheme: theme });
      await page.goto(route);
      if (stage === 'pending') {
        // Hold only the exercise timer so the accessibility scanner can use the real clock.
        await holdExerciseTimerForScan(page, 1000);
        await note(page).fill('Practice note');
        await expect(status(page)).toHaveText('Autosave pending.');
      } else if (stage === 'undo available') {
        await holdExerciseTimerForScan(page, 5000);
        await note(page).fill('Practice note');
        await expect(undo(page)).toBeEnabled();
      }
      expect((await scanAccessibility(page, { bestPractice: true })).violations).toEqual([]);
      if (stage === 'pending') await expect(status(page)).toHaveText('Autosave pending.');
      if (stage === 'undo available') await expect(undo(page)).toBeEnabled();
    });
  }
}
