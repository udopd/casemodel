import { expect, test } from '@playwright/test';

test('desktop menu navigation wraps, switches on hover and releases focus', async ({ page }) => {
  await page.goto('./editor/?demo=1');
  const file = page.getByTestId('menubar-file');
  const help = page.getByTestId('menubar-help');
  const menu = page.getByRole('menubar').getByRole('menu');
  await expect(file).toBeVisible();
  await page.keyboard.press('F10');
  await expect(file).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(page.getByTestId('menu-file-new')).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await expect(help).toBeFocused();
  await expect(help).toHaveAttribute('aria-expanded', 'true');
  await file.hover();
  await expect(file).toHaveAttribute('aria-expanded', 'true');
  await page.keyboard.press('End');
  await expect(menu.getByRole('menuitem').last()).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);
  await expect(file).toBeFocused();
  await file.click();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Tab');
  await expect(menu).toHaveCount(0);
  await expect(page.getByRole('menubar').locator(':focus')).toHaveCount(0);
});

test('long menus stay reachable in a narrow viewport', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 320 });
  await page.goto('./editor/?demo=1');
  await page.getByTestId('menubar-file').click();
  await page.keyboard.press('End');
  const menu = page.getByRole('menubar').getByRole('menu');
  await expect(menu.getByRole('menuitem').last()).toBeInViewport();
  await page.keyboard.press('Escape');
  await page.getByTestId('menubar-tools').click();
  await expect(page.getByTestId('menu-tools-preferences')).toBeInViewport({ ratio: 1 });
});
