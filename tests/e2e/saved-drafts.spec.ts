import { catalogAreaButton, workingExerciseLink } from '../fixtures/catalog';
import { scanAccessibility } from '../fixtures/accessibility';
import { expect, test, type Dialog, type Page } from '@playwright/test';

const editor = '/lab/browser/saved-drafts';
const draftKey = 'playground:saved-draft';
const title = (page: Page) => page.getByRole('textbox', { name: 'Draft title' });
const notes = (page: Page) => page.getByRole('textbox', { name: 'Notes', exact: true });
const save = (page: Page) => page.getByRole('button', { name: 'Save draft' });
const status = (page: Page) => page.getByRole('status');
const reset = (page: Page) => page.getByRole('button', { name: 'Reset exercise' });
const unloadWarning = (page: Page) =>
  page.getByRole('checkbox', { name: 'Warn before reloading or closing this tab' });

async function saveExample(page: Page) {
  await title(page).fill('Practice scenario');
  await notes(page).fill('  First line\nSecond line  ');
  await save(page).click();
  await expect(status(page)).toHaveText('Draft saved in this tab.');
}

async function editWithUnloadWarning(page: Page) {
  await page.goto(editor);
  await saveExample(page);
  await unloadWarning(page).check();
  await notes(page).fill('Unsaved notes');
}

async function reloadWithoutDialog(page: Page) {
  const dialogs: string[] = [];
  const accept = async (dialog: Dialog) => {
    dialogs.push(dialog.type());
    await dialog.accept();
  };
  page.on('dialog', accept);
  try {
    await page.reload();
  } finally {
    page.off('dialog', accept);
  }
  expect(dialogs).toEqual([]);
}

async function acceptDialogAndReload(page: Page) {
  const warning = page.waitForEvent('dialog').then(async (dialog) => {
    await dialog.accept();
    return dialog.type();
  });
  const [type] = await Promise.all([warning, page.reload()]);
  return type;
}

async function respondToDialog(
  page: Page,
  buttonName: string,
  respond: (dialog: Dialog) => Promise<void>,
) {
  const response = page.waitForEvent('dialog').then(async (dialog) => {
    const details = {
      type: dialog.type(),
      message: dialog.message(),
      defaultValue: dialog.defaultValue(),
    };
    await respond(dialog);
    return details;
  });
  const [details] = await Promise.all([
    response,
    page.getByRole('button', { name: buttonName }).press('Enter'),
  ]);
  return details;
}

async function discard(page: Page, respond: (dialog: Dialog) => Promise<void>) {
  expect(await respondToDialog(page, 'Discard draft', respond)).toMatchObject({
    type: 'confirm',
    message: 'Discard this draft and clear its saved copy in this tab?',
  });
}

test('DRAFT-01 reload restores the exact saved text instead of later edits @critical', async ({
  page,
}) => {
  await page.goto(editor);
  await saveExample(page);
  await notes(page).fill('Unsaved rewrite');
  await page.reload();
  await expect(status(page)).toHaveText('Saved draft restored.');
  await expect(title(page)).toHaveValue('Practice scenario');
  await expect(notes(page)).toHaveValue('  First line\nSecond line  ');
});

test('DRAFT-02 catalog navigation restores saved text and focuses the exercise heading', async ({
  page,
}) => {
  await page.goto('/lab');
  await catalogAreaButton(page, 'Browser behavior').click();
  await page.getByRole('link', { name: 'Try saved drafts and native confirmation' }).click();
  await expect(page.getByRole('heading', { name: 'Saved drafts' })).toBeFocused();
  await expect(page).toHaveTitle('Jordan Lowder — Saved drafts');
  await saveExample(page);
  await title(page).fill('Unsaved title');
  await page.getByRole('link', { name: 'Back to the playground' }).click();
  await (await workingExerciseLink(page, 'Saved drafts')).click();
  await expect(title(page)).toHaveValue('Practice scenario');
  await expect(notes(page)).toHaveValue('  First line\nSecond line  ');
});

test('DRAFT-03 dismiss preserves unsaved edits and the previous saved snapshot', async ({
  page,
}) => {
  await page.goto(editor);
  await saveExample(page);
  await notes(page).fill('Unsaved rewrite');
  await discard(page, (dialog) => dialog.dismiss());
  await expect(notes(page)).toHaveValue('Unsaved rewrite');
  await expect(page.getByRole('button', { name: 'Discard draft' })).toBeFocused();
  await page.reload();
  await expect(notes(page)).toHaveValue('  First line\nSecond line  ');
});

test('DRAFT-04 accept clears both fields, focuses the title and removes the saved snapshot @critical', async ({
  page,
}) => {
  await page.goto(editor);
  await saveExample(page);
  await discard(page, (dialog) => dialog.accept());
  await expect(status(page)).toHaveText('Draft discarded.');
  await expect(title(page)).toBeFocused();
  await expect(title(page)).toHaveValue('');
  await expect(notes(page)).toHaveValue('');
  await page.reload();
  await expect(title(page)).toHaveValue('');
  await expect(notes(page)).toHaveValue('');
});

test('DRAFT-05 reset clears the draft and preserves theme and unrelated tab storage', async ({
  page,
}) => {
  await page.goto(editor);
  await page.getByRole('radio', { name: 'Dark', exact: true }).check();
  await page.evaluate(() => sessionStorage.setItem('unrelated-practice-data', 'preserve me'));
  await saveExample(page);
  await unloadWarning(page).check();
  await notes(page).fill('Unsaved before reset');
  await reset(page).press('Enter');
  await expect(status(page)).toHaveText('Exercise reset.');
  await expect(title(page)).toBeFocused();
  await expect(notes(page)).toHaveValue('');
  await expect(unloadWarning(page)).not.toBeChecked();
  await reloadWithoutDialog(page);
  await expect(title(page)).toHaveValue('');
  await expect(notes(page)).toHaveValue('');
  await expect(page.getByRole('radio', { name: 'Dark', exact: true })).toBeChecked();
  expect(await page.evaluate(() => sessionStorage.getItem('unrelated-practice-data'))).toBe(
    'preserve me',
  );
});

test('DRAFT-06 a fresh tab in the same context has independent saved text', async ({
  context,
  page,
}) => {
  await page.goto(editor);
  await saveExample(page);
  const second = await context.newPage();
  try {
    await second.goto(editor);
    await expect(title(second)).toHaveValue('');
    await expect(notes(second)).toHaveValue('');
    await title(second).fill('Second tab title');
    await save(second).click();
    await second.reload();
    await expect(title(second)).toHaveValue('Second tab title');
    await page.reload();
    await expect(title(page)).toHaveValue('Practice scenario');
  } finally {
    await second.close();
  }
});

test('DRAFT-07 an independent browser context starts empty', async ({ browser, page }) => {
  await page.goto(editor);
  await saveExample(page);
  const isolated = await browser.newContext();
  try {
    const second = await isolated.newPage();
    await second.goto(new URL(editor, page.url()).href);
    await expect(title(second)).toHaveValue('');
    await expect(notes(second)).toHaveValue('');
  } finally {
    await isolated.close();
  }
});

for (const [label, snapshot] of [
  ['invalid JSON', '{'],
  ['unsupported version', '{"version":2,"title":"Ignore me","notes":"Ignore me"}'],
  ['oversized title', JSON.stringify({ version: 1, title: 'x'.repeat(81), notes: 'Ignore me' })],
] as const) {
  test(`DRAFT-08 ${label} restores no partial text and can be replaced`, async ({ page }) => {
    await page.goto(editor);
    await page.evaluate(({ key, value }) => sessionStorage.setItem(key, value), {
      key: draftKey,
      value: snapshot,
    });
    await page.reload();
    await expect(status(page)).toContainText('The saved draft could not be read.');
    await expect(title(page)).toHaveValue('');
    await expect(notes(page)).toHaveValue('');
    await saveExample(page);
    await page.reload();
    await expect(title(page)).toHaveValue('Practice scenario');
    await expect(notes(page)).toHaveValue('  First line\nSecond line  ');
  });
}

test('DRAFT-09 unavailable storage leaves the editor usable @fault', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'sessionStorage', {
      get() {
        throw new DOMException('Storage disabled for this test', 'SecurityError');
      },
    });
  });
  await page.goto(editor);
  await expect(status(page)).toHaveText('Tab storage is unavailable. You can still edit here.');
  await notes(page).fill('In-memory notes');
  await save(page).click();
  await expect(status(page)).toContainText('Could not save the draft.');
  await expect(notes(page)).toHaveValue('In-memory notes');
});

test('DRAFT-10 a rejected write preserves edited text and the last saved copy @fault', async ({
  page,
}) => {
  await page.goto(editor);
  await saveExample(page);
  await unloadWarning(page).check();
  await page.evaluate((key) => {
    const setItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (name, value) {
      if (this === sessionStorage && name === key)
        throw new DOMException('Full', 'QuotaExceededError');
      setItem.call(this, name, value);
    };
  }, draftKey);
  await title(page).fill('Replacement title');
  await save(page).click();
  await expect(status(page)).toContainText('Could not save the draft.');
  await expect(title(page)).toHaveValue('Replacement title');
  expect(await acceptDialogAndReload(page)).toBe('beforeunload');
  await expect(title(page)).toHaveValue('Practice scenario');
});

test('DRAFT-11 a rejected removal preserves the draft after accepted discard @fault', async ({
  page,
}) => {
  await page.goto(editor);
  await saveExample(page);
  await page.evaluate((key) => {
    const removeItem = Storage.prototype.removeItem;
    Storage.prototype.removeItem = function (name) {
      if (this === sessionStorage && name === key)
        throw new DOMException('Denied', 'SecurityError');
      removeItem.call(this, name);
    };
  }, draftKey);
  await notes(page).fill('Keep this text');
  await discard(page, (dialog) => dialog.accept());
  await expect(status(page)).toContainText('Could not clear the saved draft.');
  await expect(notes(page)).toHaveValue('Keep this text');
  await page.reload();
  await expect(notes(page)).toHaveValue('  First line\nSecond line  ');
});

test('DRAFT-12 whitespace cannot be saved and the title enforces its native typing limit', async ({
  page,
}) => {
  await page.goto(editor);
  await notes(page).fill('  \n  ');
  await expect(save(page)).toBeDisabled();
  await title(page).fill('x'.repeat(79));
  await title(page).press('End');
  await title(page).pressSequentially('yz');
  await expect(title(page)).toHaveValue('x'.repeat(79) + 'y');
  await expect(save(page)).toBeEnabled();
});

test('DRAFT-13 the editor can be saved by keyboard at 320px without horizontal overflow', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 760 });
  await page.goto(editor);
  await title(page).press('Tab');
  await expect(notes(page)).toBeFocused();
  await page.keyboard.type('Keyboard draft');
  await page.keyboard.press('Tab');
  await expect(save(page)).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(status(page)).toHaveText('Draft saved in this tab.');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('DRAFT-14 accepts the exact title from a native prompt as an unsaved edit @critical', async ({
  page,
}) => {
  await page.goto(editor);
  await saveExample(page);
  await title(page).fill('Current editor title');
  await notes(page).fill('Unsaved notes');
  const newTitle = '  Café ' + 'x'.repeat(72) + ' ';
  const prompt = await respondToDialog(page, 'Rename with prompt', (dialog) =>
    dialog.accept(newTitle),
  );
  expect(prompt).toEqual({
    type: 'prompt',
    message: 'Enter a draft title (up to 80 characters).',
    defaultValue: 'Current editor title',
  });
  await expect(title(page)).toHaveValue(newTitle);
  await expect(title(page)).toBeFocused();
  await expect(notes(page)).toHaveValue('Unsaved notes');
  await expect(status(page)).toHaveText('Draft title updated. Save the draft to keep it.');
  await page.reload();
  await expect(title(page)).toHaveValue('Practice scenario');
  await expect(notes(page)).toHaveValue('  First line\nSecond line  ');
});

test('DRAFT-15 dismissing the native rename prompt preserves the editor and focus', async ({
  page,
}) => {
  await page.goto(editor);
  await title(page).fill('Title to keep');
  await notes(page).fill('Notes to keep');
  const prompt = await respondToDialog(page, 'Rename with prompt', (dialog) => dialog.dismiss());
  expect(prompt.type).toBe('prompt');
  await expect(title(page)).toHaveValue('Title to keep');
  await expect(notes(page)).toHaveValue('Notes to keep');
  await expect(status(page)).toHaveText('Unsaved changes.');
  await expect(page.getByRole('button', { name: 'Rename with prompt' })).toBeFocused();
});

for (const [label, value] of [
  ['whitespace only', '   '],
  ['over the title limit', 'x'.repeat(81)],
] as const) {
  test(`DRAFT-16 a prompt title that is ${label} preserves the editor and allows correction`, async ({
    page,
  }) => {
    await page.goto(editor);
    await title(page).fill('Original title');
    await notes(page).fill('Original notes');
    const prompt = await respondToDialog(page, 'Rename with prompt', (dialog) =>
      dialog.accept(value),
    );
    expect(prompt.type).toBe('prompt');
    await expect(status(page)).toHaveText(
      'Enter a title on one line with 1 to 80 characters and at least one non-whitespace character.',
    );
    await expect(title(page)).toHaveValue('Original title');
    await expect(notes(page)).toHaveValue('Original notes');
    await expect(page.getByRole('button', { name: 'Rename with prompt' })).toBeFocused();

    const corrected = await respondToDialog(page, 'Rename with prompt', (dialog) =>
      dialog.accept(dialog.defaultValue()),
    );
    expect(corrected.defaultValue).toBe('Original title');
    await expect(status(page)).toHaveText('Draft title is unchanged.');
    await expect(title(page)).toHaveValue('Original title');
    await expect(title(page)).toBeFocused();
    await expect(notes(page)).toHaveValue('Original notes');
  });
}

test('DRAFT-17 dismissing the native unload warning keeps the tab and edits open', async ({
  page,
}) => {
  await editWithUnloadWarning(page);
  const warning = page.waitForEvent('dialog').then(async (dialog) => {
    await dialog.dismiss();
    return dialog.type();
  });
  const [type] = await Promise.all([warning, page.close({ runBeforeUnload: true })]);

  expect(type).toBe('beforeunload');
  await expect(notes(page)).toHaveValue('Unsaved notes');
  await expect(unloadWarning(page)).toBeChecked();
});

test('DRAFT-18 accepting the native unload warning reloads the last saved draft @critical', async ({
  page,
}) => {
  await editWithUnloadWarning(page);
  expect(await acceptDialogAndReload(page)).toBe('beforeunload');
  await expect(title(page)).toHaveValue('Practice scenario');
  await expect(notes(page)).toHaveValue('  First line\nSecond line  ');
  await expect(unloadWarning(page)).not.toBeChecked();
});

test('DRAFT-19 saving changes clears the unload warning while the option is checked', async ({
  page,
}) => {
  await editWithUnloadWarning(page);
  await save(page).press('Enter');
  await expect(status(page)).toHaveText('Draft saved in this tab.');
  await expect(unloadWarning(page)).toBeChecked();

  await reloadWithoutDialog(page);
  await expect(notes(page)).toHaveValue('Unsaved notes');
});

test('DRAFT-20 restoring the exact saved text clears the unload warning', async ({ page }) => {
  await editWithUnloadWarning(page);
  await notes(page).fill('  First line\nSecond line  ');
  await expect(unloadWarning(page)).toBeChecked();
  await expect(status(page)).toHaveText('No unsaved changes.');

  await reloadWithoutDialog(page);
  await expect(notes(page)).toHaveValue('  First line\nSecond line  ');
});

test('DRAFT-21 turning off the unload warning allows reload with unsaved edits', async ({
  page,
}) => {
  await editWithUnloadWarning(page);
  await unloadWarning(page).uncheck();
  await reloadWithoutDialog(page);

  await expect(notes(page)).toHaveValue('  First line\nSecond line  ');
});

test('DRAFT-22 leaving the editor removes its unload listener from the playground', async ({
  page,
}) => {
  await editWithUnloadWarning(page);
  await page.getByRole('link', { name: 'Back to the playground' }).click();
  await expect(page).toHaveURL('/lab?area=browser#area-detail');
  await expect(
    page.getByRole('heading', { name: 'Playwright Playground', exact: true }),
  ).toBeVisible();
  await reloadWithoutDialog(page);

  await (await workingExerciseLink(page, 'Saved drafts')).click();
  await expect(notes(page)).toHaveValue('  First line\nSecond line  ');
  await expect(unloadWarning(page)).not.toBeChecked();
});

for (const theme of ['light', 'dark'] as const) {
  for (const state of ['empty', 'restored', 'invalid'] as const) {
    test(`DRAFT-AXE ${state} / ${theme} @a11y`, async ({ page }) => {
      await page.setViewportSize({ width: theme === 'light' ? 1440 : 375, height: 850 });
      await page.emulateMedia({ colorScheme: theme });
      await page.goto(editor);
      if (state === 'restored') {
        await saveExample(page);
        await page.reload();
        await expect(status(page)).toHaveText('Saved draft restored.');
      } else if (state === 'invalid') {
        await page.evaluate((key) => sessionStorage.setItem(key, 'null'), draftKey);
        await page.reload();
        await expect(status(page)).toContainText('The saved draft could not be read.');
      }
      expect((await scanAccessibility(page, { bestPractice: true })).violations).toEqual([]);
    });
  }
}
