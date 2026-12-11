import { expect, test } from '@playwright/test';

test('Model Explorer supports desktop navigation, resizing and activity properties', async ({
  page,
}) => {
  await page.goto('./editor/?demo=1');
  const explorer = page.getByTestId('model-explorer');
  const activities = page.getByTestId('explorer-tab-activities');
  await expect(activities).toHaveAttribute('aria-selected', 'true');
  await activities.press('ArrowRight');
  await expect(page.getByTestId('explorer-tab-diagrams')).toBeFocused();
  await page.getByTestId('explorer-tab-diagrams').press('ArrowLeft');

  const rows = explorer.getByRole('treeitem');
  const root = rows.first();
  await root.press('ArrowLeft');
  await expect(rows).toHaveCount(1);
  await root.press('ArrowRight');
  await root.press('ArrowRight');
  await expect(rows.nth(1)).toBeFocused();

  const splitter = explorer.getByRole('separator');
  const before = await explorer.boundingBox();
  await splitter.press('ArrowRight');
  expect((await explorer.boundingBox())?.width).toBe((before?.width ?? 0) + 10);

  await rows.nth(1).click({ button: 'right' });
  const properties = explorer.getByRole('menuitem', { name: /Свойства/ });
  await properties.press('Escape');
  await expect(rows.nth(1)).toBeFocused();
  await rows.nth(1).click({ button: 'right' });
  await properties.click();
  await expect(page.getByTestId('dialog-node-props')).toBeVisible();
});
