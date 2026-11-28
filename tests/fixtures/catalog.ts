import type { Page } from '@playwright/test';

export function catalogAreaButton(page: Page, title: string) {
  return page
    .getByRole('group', { name: 'Browse exercise areas', exact: true })
    .getByRole('button')
    .filter({ has: page.getByText(title, { exact: true }) });
}

export async function workingExerciseLink(page: Page, title: string) {
  const link = page.getByRole('link', { name: `Open ${title}`, exact: true });
  if (!(await link.isVisible())) {
    await page.getByText('All working exercises', { exact: true }).press('Enter');
  }
  return link;
}
