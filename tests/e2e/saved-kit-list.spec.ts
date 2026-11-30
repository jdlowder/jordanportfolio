import { catalogAreaButton } from '../fixtures/catalog';
import { scanAccessibility } from '../fixtures/accessibility';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

const path = '/lab/browser/saved-kit-list';
const kit = (page: Page, name: string) => page.getByRole('checkbox', { name, exact: true });
const save = (page: Page) => page.getByRole('button', { name: 'Save list' });
const saved = (page: Page) => page.getByRole('region', { name: 'Last saved selection' });

test('KITS-01 the browser catalog opens the kit editor', async ({ page }) => {
  await page.goto('/lab');
  await catalogAreaButton(page, 'Browser behavior').press('Enter');
  await page.getByRole('link', { name: 'Try browser database storage' }).click();
  await expect(page).toHaveURL(path);
  await expect(page.getByRole('heading', { name: 'Saved kit list', exact: true })).toBeFocused();
  await expect(save(page)).toBeEnabled();
  await expect(saved(page)).toContainText('No saved selection to show.');
});

test('KITS-02 a reload restores the last committed kits instead of later edits @critical', async ({
  page,
}) => {
  await page.goto(path);
  await kit(page, 'Network kit').check();
  await kit(page, 'Audio kit').check();
  await save(page).press('Enter');
  await expect(saved(page).getByRole('listitem')).toHaveText(['Audio kit', 'Network kit']);
  await kit(page, 'Network kit').uncheck();
  await kit(page, 'Display kit').check();
  await page.reload();
  await expect(page.getByRole('status')).toHaveText('Saved kit list restored.');
  await expect(kit(page, 'Audio kit')).toBeChecked();
  await expect(kit(page, 'Network kit')).toBeChecked();
  await expect(kit(page, 'Display kit')).not.toBeChecked();
});

test('KITS-03 same-origin tabs share committed kits and a fresh context starts empty', async ({
  page,
  browser,
  context,
}) => {
  await page.goto(path);
  await kit(page, 'Display kit').check();
  await save(page).click();
  await expect(page.getByRole('status')).toHaveText('Kit list saved.');

  const shared = await context.newPage();
  await shared.goto(path);
  await expect(saved(shared).getByRole('listitem')).toHaveText(['Display kit']);

  const isolated = await browser.newContext({ baseURL: page.url() });
  try {
    const fresh = await isolated.newPage();
    await fresh.goto(path);
    await expect(save(fresh)).toBeEnabled();
    await expect(saved(fresh)).toContainText('No saved selection to show.');
    await expect(kit(fresh, 'Display kit')).not.toBeChecked();
  } finally {
    await isolated.close();
  }
});

test('a stale same-origin tab preserves its draft until it checks the newer save @critical', async ({
  page,
  context,
}) => {
  await page.goto(path);
  await kit(page, 'Audio kit').check();
  await save(page).click();
  await expect(saved(page).getByRole('listitem')).toHaveText(['Audio kit']);

  const second = await context.newPage();
  await second.goto(path);
  await expect(kit(second, 'Audio kit')).toBeChecked();
  await kit(second, 'Network kit').check();
  await kit(second, 'Network kit').focus();

  await kit(page, 'Display kit').check();
  await save(page).press('Enter');
  await expect(saved(page).getByRole('listitem')).toHaveText(['Audio kit', 'Display kit']);
  await expect(second.getByRole('status')).toHaveText(
    'The saved kit list changed in another tab. Check the latest save.',
  );
  await expect(kit(second, 'Network kit')).toBeFocused();
  await expect(saved(second).getByRole('listitem')).toHaveText(['Audio kit']);
  await save(second).press('Enter');
  await expect(second.getByRole('alert')).toContainText('The saved kit list changed.');
  await expect(kit(second, 'Network kit')).toBeChecked();

  await page.reload();
  await expect(saved(page).getByRole('listitem')).toHaveText(['Audio kit', 'Display kit']);
  await second.getByRole('button', { name: 'Check latest save', exact: true }).press('Enter');
  await expect(saved(second).getByRole('listitem')).toHaveText(['Audio kit', 'Display kit']);
  await expect(kit(second, 'Display kit')).not.toBeChecked();
  await expect(kit(second, 'Network kit')).toBeChecked();
  await expect(save(second)).toBeFocused();
  await second.keyboard.press('Enter');
  await expect(saved(second).getByRole('listitem')).toHaveText(['Audio kit', 'Network kit']);
  await page.reload();
  await expect(saved(page).getByRole('listitem')).toHaveText(['Audio kit', 'Network kit']);
});

test('another tab can check a reset notification while keeping its unsaved draft @critical', async ({
  page,
  context,
}) => {
  await page.goto(path);
  await kit(page, 'Audio kit').check();
  await save(page).press('Enter');
  await expect(saved(page).getByRole('listitem')).toHaveText(['Audio kit']);

  const second = await context.newPage();
  await second.goto(path);
  await expect(kit(second, 'Audio kit')).toBeChecked();
  await kit(second, 'Network kit').check();
  const reset = page.getByRole('button', { name: 'Reset exercise' });
  await reset.press('Enter');
  await expect(page.getByRole('status')).toHaveText('Saved kit list cleared.');
  await expect(second.getByRole('status')).toHaveText(
    'The saved kit list changed in another tab. Check the latest save.',
  );
  await expect(saved(second).getByRole('listitem')).toHaveText(['Audio kit']);
  await second.getByRole('button', { name: 'Check latest save' }).press('Enter');
  await expect(saved(second)).toContainText('No saved selection to show.');
  await expect(second.getByRole('status')).toHaveText(
    'Latest saved list checked. Your selection is unchanged.',
  );
  await expect(kit(second, 'Audio kit')).toBeChecked();
  await expect(kit(second, 'Network kit')).toBeChecked();
  await expect(save(second)).toBeFocused();
});

test('a stale reset cannot delete a list saved in another tab @critical', async ({
  page,
  context,
}) => {
  await page.goto(path);
  await expect(save(page)).toBeEnabled();
  const second = await context.newPage();
  await second.goto(path);
  await kit(second, 'Display kit').check();
  await save(second).click();
  await expect(saved(second).getByRole('listitem')).toHaveText(['Display kit']);

  await page.getByRole('button', { name: 'Reset exercise' }).press('Enter');
  await expect(page.getByRole('alert')).toContainText('The saved kit list changed.');
  await second.reload();
  await expect(saved(second).getByRole('listitem')).toHaveText(['Display kit']);
  await page.getByRole('button', { name: 'Check latest save', exact: true }).press('Enter');
  await expect(saved(page).getByRole('listitem')).toHaveText(['Display kit']);
  await expect(page.getByRole('button', { name: 'Reset exercise' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(saved(page)).toContainText('No saved selection to show.');
  await second.reload();
  await expect(saved(second)).toContainText('No saved selection to show.');
});

test('a changed save still notifies another editor after the writer leaves the route @fault', async ({
  page,
  context,
}) => {
  const reader = await context.newPage();
  await Promise.all([page.goto(path), reader.goto(path)]);
  await expect(save(reader)).toBeEnabled();

  let release = () => {};
  let committed = () => {};
  const holdCompletion = new Promise<void>((resolve) => {
    release = resolve;
  });
  const commitObserved = new Promise<void>((resolve) => {
    committed = resolve;
  });
  await page.exposeFunction('holdKitCompletion', async () => {
    committed();
    await holdCompletion;
  });
  await page.evaluate(() => {
    const transaction = IDBDatabase.prototype.transaction;
    const setComplete = Object.getOwnPropertyDescriptor(
      IDBTransaction.prototype,
      'oncomplete',
    )?.set;
    const gate = 'holdKitCompletion' in window ? window.holdKitCompletion : null;
    if (!setComplete || typeof gate !== 'function') throw new Error('Missing commit test gate.');
    IDBDatabase.prototype.transaction = function (...args) {
      const current = transaction.apply(this, args);
      if (args[1] !== 'readwrite') return current;
      IDBDatabase.prototype.transaction = transaction;
      Object.defineProperty(current, 'oncomplete', {
        set(handler: (event: Event) => void) {
          setComplete.call(current, (event: Event) => {
            void Promise.resolve(gate()).then(() => handler.call(current, event));
          });
        },
      });
      return current;
    };
  });

  try {
    await kit(page, 'Audio kit').check();
    await save(page).press('Enter');
    await commitObserved;
    await expect(reader.getByRole('button', { name: 'Check latest save' })).toHaveCount(0);
    await page.getByRole('link', { name: 'Back to the playground' }).press('Enter');
    await expect(page).toHaveURL('/lab?area=browser#area-detail');
    release();
    await reader.getByRole('button', { name: 'Check latest save' }).press('Enter');
    await expect(saved(reader).getByRole('listitem')).toHaveText(['Audio kit']);
    await expect(kit(reader, 'Audio kit')).not.toBeChecked();
  } finally {
    release();
  }
});

test('competing saves from the same initial snapshot commit only one list', async ({
  page,
  context,
}) => {
  const second = await context.newPage();
  await Promise.all([page.goto(path), second.goto(path)]);
  await Promise.all([kit(page, 'Audio kit').check(), kit(second, 'Network kit').check()]);

  await Promise.all([save(page).press('Enter'), save(second).press('Enter')]);
  async function countNotice(role: 'status' | 'alert', text: string) {
    const counts = await Promise.all(
      [page, second].map((tab) => tab.getByRole(role).filter({ hasText: text }).count()),
    );
    return counts.reduce((total, count) => total + count, 0);
  }
  await expect.poll(() => countNotice('status', 'Kit list saved.')).toBe(1);
  await expect.poll(() => countNotice('alert', 'The saved kit list changed.')).toBe(1);
  const firstTabWon = (await page.getByRole('status').textContent()) === 'Kit list saved.';
  const expectedKit = firstTabWon ? 'Audio kit' : 'Network kit';
  await second.reload();
  await expect(saved(second).getByRole('listitem')).toHaveText([expectedKit]);
});

test('KITS-04 an aborted write retains the draft and the previous durable snapshot @fault @critical', async ({
  page,
}) => {
  await page.goto(path);
  await kit(page, 'Audio kit').check();
  await save(page).click();
  await expect(page.getByRole('status')).toHaveText('Kit list saved.');
  await page.evaluate(() => {
    const originalPut = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (value, key) {
      const request = originalPut.call(this, value, key);
      if (this.transaction.db.name === 'jl-portfolio:/:saved-kit-list') {
        request.addEventListener('success', () => this.transaction.abort(), { once: true });
      }
      return request;
    };
  });
  await kit(page, 'Audio kit').uncheck();
  await kit(page, 'Network kit').check();
  await save(page).click();
  await expect(page.getByRole('alert')).toHaveText(
    'Could not save the kit list. Your selection is still available.',
  );
  await expect(kit(page, 'Network kit')).toBeChecked();
  await expect(saved(page).getByRole('listitem')).toHaveText(['Audio kit']);
  await page.reload();
  await expect(saved(page).getByRole('listitem')).toHaveText(['Audio kit']);
  await expect(kit(page, 'Network kit')).not.toBeChecked();
});

test('KITS-05 reset deletes this exercise snapshot and preserves appearance', async ({ page }) => {
  await page.goto(path);
  await page.getByRole('radio', { name: 'Dark', exact: true }).check();
  await kit(page, 'Network kit').check();
  await save(page).click();
  await expect(saved(page).getByRole('listitem')).toHaveText(['Network kit']);
  await page.getByRole('button', { name: 'Reset exercise' }).press('Enter');
  await expect(page.getByRole('status')).toHaveText('Saved kit list cleared.');
  await expect(kit(page, 'Network kit')).not.toBeChecked();
  await page.reload();
  await expect(save(page)).toBeEnabled();
  await expect(saved(page)).toContainText('No saved selection to show.');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
});

test('KITS-06 unavailable storage leaves the editor usable with explicit failure feedback @fault', async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'indexedDB', {
      get() {
        throw new DOMException('Storage unavailable in this test.', 'SecurityError');
      },
    });
  });
  await page.goto(path);
  await expect(page.getByRole('alert')).toHaveText(
    'Could not read the saved kit list. Choose kits and save to try again.',
  );
  await kit(page, 'Display kit').check();
  await save(page).click();
  await expect(page.getByRole('alert')).toHaveText(
    'Could not save the kit list. Your selection is still available.',
  );
  await expect(kit(page, 'Display kit')).toBeChecked();
  await expect(save(page)).toBeEnabled();
});

test('KITS-07 malformed stored kit IDs fail closed and can be replaced', async ({ page }) => {
  await page.goto(path);
  await expect(save(page)).toBeEnabled();
  await page.evaluate(async () => {
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      const open = indexedDB.open('jl-portfolio:/:saved-kit-list', 1);
      open.onsuccess = () => resolve(open.result);
      open.onerror = () => reject(open.error);
    });
    try {
      await new Promise<void>((resolve, reject) => {
        const transaction = database.transaction('lists', 'readwrite');
        const malformed = new Array<string>(2);
        malformed[1] = 'audio';
        transaction.objectStore('lists').put(malformed, 'workshop');
        transaction.oncomplete = () => resolve();
        transaction.onabort = () => reject(transaction.error);
      });
    } finally {
      database.close();
    }
  });
  await page.reload();
  await expect(page.getByRole('alert')).toHaveText(
    'Could not read the saved kit list. Choose kits and save to try again.',
  );
  await expect(kit(page, 'Audio kit')).not.toBeChecked();
  await kit(page, 'Display kit').check();
  await save(page).click();
  await expect(page.getByRole('status')).toHaveText('Kit list saved.');
  await page.reload();
  await expect(saved(page).getByRole('listitem')).toHaveText(['Display kit']);
});

test('KITS-AXE the saved result and editor remain accessible at 320 px in dark mode @a11y', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 750 });
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto(path);
  await kit(page, 'Audio kit').check();
  await save(page).click();
  await expect(saved(page).getByRole('listitem')).toHaveText(['Audio kit']);
  const result = await scanAccessibility(page, { bestPractice: true });
  expect(result.violations).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
