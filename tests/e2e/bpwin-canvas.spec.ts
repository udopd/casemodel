import { expect, test } from '@playwright/test';

test('drawing objects expose a native-style shortcut menu and activity selection', async ({ page }) => {
  await page.goto('./editor/?demo=1');
  const canvas = page.locator('[data-testid^="canvas-"]').first();
  const activity = canvas.locator('.react-flow__node').filter({ hasText: 'Обработать заказ клиента' }).first();
  const menu = page.getByTestId('diagram-context-menu');
  await expect(activity).toBeVisible();
  await activity.focus();
  await page.keyboard.press('Shift+F10');
  await expect(menu.getByRole('menuitem', { name: 'Имя…', exact: true })).toBeFocused();
  await expect(activity).toHaveClass(/selected/);
  const paper = await canvas.evaluate(element => getComputedStyle(element).backgroundColor);
  await expect(canvas.locator('.react-flow').first()).toHaveCSS('background-color', paper);
  await expect(activity.getByTestId('node-selection')).toHaveCSS('background-color', paper);
  await expect(activity.getByTestId('node-selection')).toHaveCSS('outline-style', 'solid');
  await page.keyboard.press('ArrowDown');
  await expect(menu.getByRole('menuitem', { name: 'Определение и примечание…' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);
  await expect(activity).toBeFocused();

  const label = canvas.locator('[data-canvas-relation]').filter({ hasText: 'Регламент продаж' }).first();
  await expect(label).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  await label.click({ button: 'right' });
  await expect(menu.getByRole('menuitemcheckbox', { name: 'Волнистая выноска', exact: true })).toBeVisible();
  await menu.getByRole('menuitem', { name: 'Имя…', exact: true }).click();
  await expect(page.getByTestId('dialog-relation-props')).toBeVisible();
});

test('sheet scrollbars move the diagram at high magnification', async ({ page }) => {
  await page.goto('./editor/?demo=1');
  const sheet = page.locator('svg[viewBox="0 0 1280 880"]').first();
  await expect(sheet).toBeVisible();
  await page.getByTestId('toolbar-zoom').selectOption('150');
  await expect.poll(async () => Math.round((await sheet.boundingBox())!.width)).toBe(1920);
  const canvas = page.locator('[data-testid^="canvas-"]').first();
  const horizontal = page.getByTestId('diagram-scroll-horizontal');
  const vertical = page.getByTestId('diagram-scroll-vertical');
  await expect(horizontal).toBeVisible();
  await expect(vertical).toBeVisible();
  const canvasBox = await canvas.boundingBox();
  await horizontal.evaluate((element) => { element.scrollLeft = 0; });
  await vertical.evaluate((element) => { element.scrollTop = 0; });
  await expect.poll(async () => {
    const box = await sheet.boundingBox();
    return Boolean(
      box &&
        canvasBox &&
        Math.abs(box.x - canvasBox.x) <= 2 &&
        Math.abs(box.y - canvasBox.y) <= 2,
    );
  }).toBe(true);
  const start = await sheet.boundingBox();
  await horizontal.evaluate((element) => { element.scrollLeft = 180; });
  await vertical.evaluate((element) => { element.scrollTop = 120; });
  await expect.poll(async () => Math.round((await sheet.boundingBox())!.x)).toBeLessThan(Math.round(start!.x) - 100);
  await expect.poll(async () => Math.round((await sheet.boundingBox())!.y)).toBeLessThan(Math.round(start!.y) - 70);
});
