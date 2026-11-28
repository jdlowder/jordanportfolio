import { expect, test } from '@playwright/test';
import { withFrameOrigins } from '../fixtures/frame-origins';

test('separate HTTP origins block parent access while the companion scopes both checklists @critical', async ({
  page,
}) => {
  await withFrameOrigins(async ({ parent, child, path }) => {
    expect(child).not.toBe(parent);
    const [sameResponse, otherResponse] = await Promise.all([
      page.waitForResponse(`${parent}${path}`),
      page.waitForResponse(`${child}${path}`),
      page.goto(parent),
    ]);
    for (const response of [sameResponse, otherResponse]) {
      expect(response.status()).toBe(200);
      expect(response.request().resourceType()).toBe('document');
    }
    expect(await otherResponse.body()).toEqual(await sameResponse.body());

    const same = page.getByTitle('Same-origin checklist', { exact: true });
    const other = page.getByTitle('Other-origin checklist', { exact: true });
    await expect(same).not.toHaveAttribute('sandbox');
    await expect(other).not.toHaveAttribute('sandbox');
    expect(await same.evaluate((frame: HTMLIFrameElement) => frame.contentDocument?.title)).toBe(
      'Synthetic checklist',
    );
    expect(
      await other.evaluate((frame: HTMLIFrameElement) => {
        try {
          return {
            documentHidden: frame.contentDocument === null,
            title: frame.contentWindow?.document.title,
          };
        } catch (error) {
          if (!(error instanceof DOMException)) throw error;
          return { documentHidden: frame.contentDocument === null, error: error.name };
        }
      }),
    ).toEqual({ documentHidden: true, error: 'SecurityError' });

    const sameMark = same.contentFrame().getByRole('checkbox', { name: 'Mark reviewed' });
    const otherMark = other.contentFrame().getByRole('checkbox', { name: 'Mark reviewed' });
    expect(await sameMark.evaluate(() => window.origin)).toBe(parent);
    expect(await otherMark.evaluate(() => window.origin)).toBe(child);
    await expect(sameMark).not.toBeChecked();
    await expect(otherMark).not.toBeChecked();
    await otherMark.press('Space');
    await expect(otherMark).toBeChecked();
    await expect(sameMark).not.toBeChecked();
    await sameMark.press('Space');
    await expect(sameMark).toBeChecked();
    await expect(otherMark).toBeChecked();
  });
});
