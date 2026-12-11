import { expect, test } from '@playwright/test';

test.describe('BPwin Static Smoke & Language Toggle', () => {
  test('loads start screen, launches demo model, toggles RU/EN without pageerror', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto('./');
    await expect(page.getByTestId('launch-demo-model')).toBeVisible();
    await page.getByTestId('launch-demo-model').click();

    await expect(page.getByTestId('bpwin-workbench')).toBeVisible();
    await expect(page.getByTestId('model-explorer')).toBeVisible();
    await expect(page.getByTestId('tool-palette')).toBeVisible();
    await expect(page.getByTestId('status-validation-btn')).toContainText('Модель корректна');

    // Switch RU -> EN -> RU
    await page.getByTestId('lang-toggle').click();
    await expect(page.getByTestId('status-validation-btn')).toContainText('Model valid');
    await expect(page.getByTestId('menubar-file')).toHaveText('File');

    await page.getByTestId('lang-toggle').click();
    await expect(page.getByTestId('menubar-file')).toHaveText('Файл');
    expect(pageErrors).toEqual([]);
  });
});
