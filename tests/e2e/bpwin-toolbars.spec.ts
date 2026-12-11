import { expect, test } from '@playwright/test';

test('docked tools, file picker and zoom operate on the diagram', async ({ page }) => {
  await page.goto('./editor/?demo=1');
  const palette = page.getByTestId('tool-palette');
  const explorer = page.getByTestId('model-explorer');
  await expect(explorer).toBeVisible();
  expect((await palette.boundingBox())!.y).toBeLessThan((await explorer.boundingBox())!.y);
  expect((await palette.boundingBox())!.width).toBe(180);
  await expect(page.getByTestId('extension-toolbar')).toHaveCount(0);
  await expect(page.getByTestId('tool-branch')).toHaveCount(0);
  await page.getByTestId('menubar-view').click();
  await page.getByTestId('menu-view-tool-extensions').click();
  await expect(page.getByTestId('extension-toolbar')).toBeVisible();
  await expect(page.getByTestId('tool-branch')).toBeVisible();
  await page.getByTestId('menubar-view').click();
  await page.getByTestId('menu-view-tool-extensions').click();
  await expect(page.getByTestId('extension-toolbar')).toHaveCount(0);
  const chooser = page.waitForEvent('filechooser');
  await page.getByTestId('toolbar-open').click();
  await (await chooser).setFiles([]);
  const zoom = page.getByTestId('toolbar-zoom');
  const frame = page.locator('svg[viewBox="0 0 1280 880"]').first();
  await expect(frame).toBeVisible();
  const fittedWidth = Math.round((await frame.boundingBox())!.width);
  await zoom.selectOption('150');
  await expect.poll(async () => Math.round((await frame.boundingBox())!.width)).toBe(1920);
  await zoom.selectOption('50');
  await expect.poll(async () => Math.round((await frame.boundingBox())!.width)).toBe(640);
  await page.getByTestId('toolbar-fit').click();
  await expect.poll(async () => Math.round((await frame.boundingBox())!.width)).toBe(fittedWidth);
  await page.setViewportSize({ width: 580, height: 700 });
  await expect.poll(async () => (await frame.boundingBox())!.width).toBeLessThan(430);
});

test('diagram windows can be restored, maximized and reopened from the window menu', async ({ page }) => {
  await page.goto('./editor/?demo=1');
  const workspace = page.getByTestId('mdi-workspace');
  await expect(workspace.locator('[data-testid^="mdi-window-"]')).toHaveCount(1);
  await page.getByRole('button', { name: 'Восстановить окно диаграммы', exact: true }).click();
  await workspace.getByRole('button', { name: 'Развернуть окно диаграммы', exact: true }).click();
  await page.getByRole('button', { name: 'Свернуть окно диаграммы', exact: true }).click();
  await expect(workspace.locator('[data-testid^="mdi-window-"]')).toHaveCount(0);
  await page.getByTestId('menubar-window').click();
  await page.locator('[data-testid^="menu-window-select-"]').click();
  await expect(workspace.locator('[data-testid^="mdi-window-"]')).toHaveCount(1);
});
