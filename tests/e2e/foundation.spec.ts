import { expect, test } from '@playwright/test';

test('navigation to the playground updates URL, title and heading focus @smoke @critical', async ({
  page,
}) => {
  await page.goto('/');
  await page
    .getByRole('navigation', { name: 'Main navigation' })
    .getByRole('link', { name: 'Playground' })
    .click();
  await expect(page).toHaveURL('/lab');
  await expect(page).toHaveTitle('Jordan Lowder — Playwright Playground');
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
});

test('direct playground reload retains availability information', async ({ page }) => {
  await page.goto('/lab');
  await page.reload();
  await expect(page.getByText('Public results unavailable', { exact: true })).toBeVisible();
  await expect(
    page.getByText('Form validation, autocomplete, autosave, and multi-step planning available', {
      exact: true,
    }),
  ).toBeVisible();
});

for (const [path, title] of [
  ['/lab/', 'Playwright Playground'],
  ['/LAB/forms/input-essentials/', 'Input essentials'],
] as const) {
  test(`accepted route ${path} uses its matching heading and browser title @critical`, async ({
    page,
  }) => {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1, name: title, exact: true })).toBeVisible();
    await expect(page).toHaveTitle(`Jordan Lowder — ${title}`);
  });
}

test('browser back returns to the portfolio route', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Explore the playground' }).click();
  await page.goBack();
  await expect(page).toHaveURL('/');
  await expect(page).toHaveTitle('Jordan Lowder — Quality engineering');
});

test('unknown route offers working portfolio recovery', async ({ page }) => {
  await page.goto('/a-path-that-does-not-exist');
  await expect(page).toHaveTitle('Jordan Lowder — Page not found');
  await page.getByRole('link', { name: 'Back to the portfolio' }).click();
  await expect(page).toHaveURL('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
});

test('theme preference persists through navigation and reload @smoke @critical', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('radio', { name: 'Dark', exact: true }).check();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.getByRole('link', { name: 'Explore the playground' }).click();
  await expect(page.getByRole('radio', { name: 'Dark', exact: true })).toBeChecked();
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.getByRole('radio', { name: 'Light', exact: true }).check();
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect(page.getByRole('radio', { name: 'Light', exact: true })).toBeChecked();
});

test('system appearance follows the OS while explicit choices remain stable', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/');
  await expect(page.getByRole('radio', { name: 'System', exact: true })).toBeChecked();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.emulateMedia({ colorScheme: 'light' });
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await page.getByRole('radio', { name: 'Dark', exact: true }).check();
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.emulateMedia({ colorScheme: 'light' });
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.getByRole('radio', { name: 'System', exact: true }).check();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
});

test('invalid stored appearance falls back to system', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('jl-theme', 'unexpected-value'));
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/');
  await expect(page.getByRole('radio', { name: 'System', exact: true })).toBeChecked();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
});

test('blocked storage does not prevent appearance changes or navigation', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(Storage.prototype, 'getItem', {
      value() {
        throw new DOMException('Storage blocked', 'SecurityError');
      },
    });
    Object.defineProperty(Storage.prototype, 'setItem', {
      value() {
        throw new DOMException('Storage blocked', 'SecurityError');
      },
    });
  });
  await page.goto('/');
  await page.getByRole('radio', { name: 'Dark', exact: true }).check();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.getByRole('link', { name: 'Explore the playground' }).click();
  await expect(page).toHaveURL('/lab');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
});

test('a preference change is synchronized between tabs', async ({ page, context }) => {
  await page.goto('/');
  const secondPage = await context.newPage();
  await secondPage.goto('/lab');
  await page.getByRole('radio', { name: 'Dark', exact: true }).check();
  await expect(secondPage.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(secondPage.getByRole('radio', { name: 'Dark', exact: true })).toBeChecked();
});

test('connected themes reveal the corresponding real contributions @smoke', async ({ page }) => {
  await page.goto('/');
  const explorer = page.getByRole('region', { name: 'Explore my work' });
  const choices = explorer.getByRole('group', { name: 'Capability choices' });
  const announcement = explorer.getByRole('status');
  await expect(announcement).toBeEmpty();
  await expect(choices.getByRole('button', { name: 'Quality practice' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  const approach = page.getByRole('list', { name: 'How I approach this work' });
  await expect(approach.getByRole('listitem')).toHaveText([
    'Identify risk',
    'Design coverage',
    'Build release checks',
  ]);
  const appliedAI = choices.getByRole('button', { name: 'Applied AI', exact: true });
  await appliedAI.focus();
  await page.keyboard.press('Enter');
  await expect(appliedAI).toHaveAttribute('aria-pressed', 'true');
  await expect(appliedAI).toBeFocused();
  await expect(announcement).toHaveText('Put AI to work across the sprint');
  await expect(approach.getByRole('listitem')).toHaveText([
    'Gather context',
    'Assess changes',
    'Prepare test cases',
  ]);
  const product = choices.getByRole('button', { name: 'Product engineering', exact: true });
  await product.focus();
  await page.keyboard.press('Space');
  await expect(product).toHaveAttribute('aria-pressed', 'true');
  await expect(appliedAI).toHaveAttribute('aria-pressed', 'false');
  await expect(announcement).toHaveText('Take ideas through to production');
  await expect(approach.getByRole('listitem')).toHaveText([
    'Propose and prototype',
    'Implement the change',
    'Verify behavior',
  ]);
  await expect(page.getByText(/I independently implement features and fix bugs/)).toBeVisible();
});

test('the experience shortcut moves focus to the career history', async ({ page }) => {
  await page.goto('/');
  const shortcut = page.getByRole('link', { name: 'View experience' });
  await shortcut.focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL('/#experience-heading');
  await expect(page.getByRole('heading', { name: 'Experience', exact: true })).toBeFocused();
});

for (const { choice, link, hash, heading, query } of [
  {
    choice: 'Quality practice',
    link: 'See my quality experience',
    hash: '#experience-heading',
    heading: 'Experience',
    query: '',
  },
  {
    choice: 'Applied AI',
    link: 'See applied AI examples',
    hash: '#ai-workflows-heading',
    heading: 'From engineering context to useful action',
    query: '?capability=ai',
  },
  {
    choice: 'Product engineering',
    link: 'See my work at Gridline',
    hash: '#gridline-heading',
    heading: 'Gridline Senior SDET',
    query: '?capability=product',
  },
]) {
  test(`the ${choice} evidence link focuses its supporting section @critical`, async ({ page }) => {
    await page.goto('/');
    const explorer = page.getByRole('region', { name: 'Explore my work' });
    await explorer.getByRole('button', { name: choice, exact: true }).press('Enter');
    await explorer.getByRole('link', { name: link, exact: true }).press('Enter');
    await expect(page).toHaveURL(`/${query}${hash}`);
    await expect(page.getByRole('heading', { name: heading, exact: true })).toBeFocused();
  });

  test(`a direct ${choice} fragment lands on the supporting heading @critical`, async ({
    page,
  }) => {
    await page.goto('/' + hash);
    const target = page.getByRole('heading', { name: heading, exact: true });
    await expect(target).toBeFocused();
    await expect(target).toBeInViewport();
  });
}

test('a shared capability URL preserves the career fragment and survives reload @critical', async ({
  page,
}) => {
  await page.goto('/?source=review#experience-heading');
  await expect(page.getByRole('heading', { name: 'Experience', exact: true })).toBeFocused();
  const explorer = page.getByRole('region', { name: 'Explore my work' });
  const product = explorer.getByRole('button', { name: 'Product engineering', exact: true });
  await product.press('Space');
  await expect(product).toBeFocused();
  await expect(page).toHaveURL('/?source=review&capability=product#experience-heading');
  await explorer.getByRole('link', { name: 'See my work at Gridline', exact: true }).press('Enter');
  await expect(page).toHaveURL('/?source=review&capability=product#gridline-heading');
  await page.reload();
  await expect(
    page.getByRole('heading', { name: 'Gridline Senior SDET', exact: true }),
  ).toBeFocused();
  await expect(product).toHaveAttribute('aria-pressed', 'true');
  await expect(explorer.getByRole('status')).toBeEmpty();
});

test('history restores capability choices and a repeated selection adds no entry @critical', async ({
  page,
}) => {
  const original = '/?source=work&tag=one&tag=two';
  await page.goto(original);
  const explorer = page.getByRole('region', { name: 'Explore my work' });
  const button = (name: string) => explorer.getByRole('button', { name, exact: true });
  const announcement = explorer.getByRole('status');
  await button('Applied AI').press('Enter');
  await expect(page).toHaveURL(`${original}&capability=ai`);
  const product = button('Product engineering');
  await product.evaluate((button) => {
    if (!(button instanceof HTMLButtonElement)) throw new Error('Expected a native button.');
    button.click();
    button.click();
  });
  await expect(page).toHaveURL(`${original}&capability=product`);
  await expect(product).toHaveAttribute('aria-pressed', 'true');
  await page.goBack();
  await expect(page).toHaveURL(`${original}&capability=ai`);
  await expect(button('Applied AI')).toHaveAttribute('aria-pressed', 'true');
  await expect(announcement).toHaveText('Put AI to work across the sprint');
  await page.goBack();
  await expect(page).toHaveURL(original);
  await expect(button('Quality practice')).toHaveAttribute('aria-pressed', 'true');
  await expect(announcement).toHaveText('Build a quality practice from scratch');
  await page.goForward();
  await page.goForward();
  await expect(page).toHaveURL(`${original}&capability=product`);
  await expect(product).toHaveAttribute('aria-pressed', 'true');
  await expect(announcement).toHaveText('Take ideas through to production');
  await button('Quality practice').press('Enter');
  await expect(page).toHaveURL(original);
  await expect(button('Quality practice')).toBeFocused();
});

test('ambiguous capability values restore the default without another history entry', async ({
  page,
}) => {
  await page.goto('/lab');
  await page.goto('/?source=review&capability=product&capability=ai#experience-heading');
  await expect(page).toHaveURL('/?source=review#experience-heading');
  await expect(page.getByRole('heading', { name: 'Experience', exact: true })).toBeFocused();
  const explorer = page.getByRole('region', { name: 'Explore my work' });
  await expect(explorer.getByRole('button', { name: 'Quality practice' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(explorer.getByRole('status')).toBeEmpty();
  await page.goBack();
  await expect(page).toHaveURL('/lab');
});

test('the selected capability has a visible non-color marker in forced colors', async ({
  page,
}) => {
  await page.emulateMedia({ forcedColors: 'active' });
  await page.goto('/');
  const explorer = page.getByRole('group', { name: 'Capability choices' });
  const quality = explorer.getByRole('button', { name: 'Quality practice' });
  const product = explorer.getByRole('button', { name: 'Product engineering' });

  await expect(quality).toHaveCSS('text-decoration-line', 'underline');
  await expect(product).toHaveCSS('text-decoration-line', 'none');
  await product.click();
  await expect(product).toHaveAttribute('aria-pressed', 'true');
  await expect(product).toHaveCSS('text-decoration-line', 'underline');
  await expect(quality).toHaveCSS('text-decoration-line', 'none');
});

test('the current navigation link remains distinguishable in forced colors', async ({ page }) => {
  await page.emulateMedia({ forcedColors: 'active' });
  await page.goto('/');
  const navigation = page.getByRole('navigation', { name: 'Main navigation' });
  const portfolio = navigation.getByRole('link', { name: 'Portfolio' });
  const playground = navigation.getByRole('link', { name: 'Playground' });
  await expect(portfolio).toHaveAttribute('aria-current', 'page');
  await expect(portfolio).toHaveCSS('text-decoration-line', 'underline');
  await expect(playground).toHaveCSS('text-decoration-line', 'none');

  await playground.press('Enter');
  await expect(playground).toHaveAttribute('aria-current', 'page');
  await expect(playground).toHaveCSS('text-decoration-line', 'underline');
  await expect(portfolio).toHaveCSS('text-decoration-line', 'none');
});

test('the checked appearance control retains a visible ring in forced colors', async ({ page }) => {
  await page.emulateMedia({ forcedColors: 'active' });
  await page.goto('/');
  const system = page.getByRole('radio', { name: 'System', exact: true });
  const light = page.getByRole('radio', { name: 'Light', exact: true });
  const readRing = (label: Element) => getComputedStyle(label, '::after').borderTopWidth;
  expect(await system.locator('..').evaluate(readRing)).toBe('1px');
  expect(await light.locator('..').evaluate(readRing)).toBe('0px');

  await light.check();
  await expect(light).toBeChecked();
  expect(await light.locator('..').evaluate(readRing)).toBe('1px');
  expect(await system.locator('..').evaluate(readRing)).toBe('0px');
});

for (const [name, path] of [
  ['Workshop signup', '/lab/forms/workshop-signup'],
  ['Resource library', '/lab/tables/resource-library'],
  ['Resource packs', '/lab/network/resource-packs'],
  ['Autosave notes', '/lab/forms/autosave-notes'],
] as const) {
  test(`the portfolio opens the featured ${name} exercise`, async ({ page }) => {
    await page.goto('/');
    await page
      .getByRole('region', { name: 'Playwright Playground' })
      .getByRole('link', { name })
      .click();
    await expect(page).toHaveURL(path);
    await expect(page.getByRole('heading', { level: 1, name, exact: true })).toBeFocused();
  });
}

test('skip link moves keyboard focus past navigation', async ({ page }) => {
  await page.goto('/');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('main')).toBeFocused();
});

test('appearance radios support arrow-key selection', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('radio', { name: 'System', exact: true }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('radio', { name: 'Light', exact: true })).toBeChecked();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('radio', { name: 'Dark', exact: true })).toBeChecked();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
});

test('320px layout keeps navigation and exploration usable with reduced motion @critical', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await expect(page.locator('html')).toHaveCSS('scroll-behavior', 'auto');
  const product = page.getByRole('button', { name: 'Product engineering', exact: true });
  await expect(product).toBeInViewport({ ratio: 1 });
  await product.click();
  await expect(
    page.getByRole('heading', { name: 'Take ideas through to production' }),
  ).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
  await page
    .getByRole('navigation', { name: 'Main navigation' })
    .getByRole('link', { name: 'Playground' })
    .click();
  await expect(
    page.getByText('Form validation, autocomplete, autosave, and multi-step planning available', {
      exact: true,
    }),
  ).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
});

test('capability changes keep the headline in place on a compact desktop', async ({ page }) => {
  await page.setViewportSize({ width: 950, height: 800 });
  await page.goto('/');
  const heading = page.getByRole('heading', { level: 1 });
  await expect(heading).toBeInViewport();
  const initialTop = await heading.evaluate(
    (element) => element.getBoundingClientRect().top + window.scrollY,
  );

  await page.getByRole('button', { name: 'Product engineering', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Take ideas through to production' }),
  ).toBeVisible();
  expect(
    await heading.evaluate((element) => element.getBoundingClientRect().top + window.scrollY),
  ).toBe(initialTop);
});
