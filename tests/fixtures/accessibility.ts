import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';

const wcagAAndAA = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22a', 'wcag22aa'];

export function scanAccessibility(
  page: Page,
  {
    bestPractice = false,
    scope,
    exclude,
  }: { bestPractice?: boolean; scope?: string; exclude?: string } = {},
) {
  const tags = bestPractice ? [...wcagAAndAA, 'best-practice'] : wcagAAndAA;
  const axe = new AxeBuilder({ page }).withTags(tags);
  if (scope) axe.include(scope);
  if (exclude) axe.exclude(exclude);
  return axe.analyze();
}
