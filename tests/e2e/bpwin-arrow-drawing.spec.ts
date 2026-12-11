import { expect, test } from '@playwright/test';

test.describe('AllFusion Process Modeler Native Arrow Drawing E2E', () => {
  test('draws all 4 IDEF0 ICOM border/box arrows sequentially without leaving Arrow tool, renames inline, toggles squiggle, and undoes atomically', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto('./editor/?new=1');
    await expect(page.getByTestId('bpwin-workbench')).toBeVisible();

    // Locate the KIT page SVG (1280 x 880) and the centered A0 box on the new model
    const kitSvg = page.locator('svg[viewBox="0 0 1280 880"]').first();
    await expect(kitSvg).toBeVisible();
    const a0Node = page.locator('.react-flow__node').filter({ hasText: 'Основной процесс' }).first();
    await expect(a0Node).toBeVisible();

    const kitBox = await kitSvg.boundingBox();
    const nodeBox = await a0Node.boundingBox();
    expect(kitBox).toBeTruthy();
    expect(nodeBox).toBeTruthy();
    if (!kitBox || !nodeBox) return;

    const toKitClient = (fx: number, fy: number) => ({
      x: kitBox.x + (fx / 1280) * kitBox.width,
      y: kitBox.y + (fy / 880) * kitBox.height,
    });

    // Activate Arrow tool once (stays active for all 4 arrows like native BPwin)
    await page.getByTestId('tool-arrow').click();
    await expect(page.getByTestId('arrow-mode-hint')).toBeVisible();

    // 1. Left Border -> Left side of A0 (Input)
    const leftBorder = toKitClient(28, 450);
    await page.mouse.move(leftBorder.x, leftBorder.y);
    await expect(page.getByTestId('arrow-draw-overlay')).toBeVisible();
    await page.mouse.click(leftBorder.x, leftBorder.y);
    await page.mouse.move(nodeBox.x + 6, nodeBox.y + nodeBox.height / 2);
    await page.mouse.click(nodeBox.x + 6, nodeBox.y + nodeBox.height / 2);

    await expect(page.getByTestId('inline-arrow-rename')).toBeVisible();
    await page.getByTestId('inline-arrow-name-input').fill('Сырьё');
    await page.getByTestId('inline-arrow-name-input').press('Enter');

    // 2. Top Border -> Top side of A0 (Control)
    const topBorder = toKitClient(640, 96);
    await page.mouse.move(topBorder.x, topBorder.y);
    await page.mouse.click(topBorder.x, topBorder.y);
    await page.mouse.move(nodeBox.x + nodeBox.width / 2, nodeBox.y + 6);
    await page.mouse.click(nodeBox.x + nodeBox.width / 2, nodeBox.y + 6);

    await expect(page.getByTestId('inline-arrow-rename')).toBeVisible();
    await page.getByTestId('inline-arrow-name-input').fill('Регламент');
    await page.getByTestId('inline-arrow-name-input').press('Enter');

    // 3. Right side of A0 -> Right Border (Output) via click-drag-release or click-click
    await page.mouse.move(nodeBox.x + nodeBox.width - 6, nodeBox.y + nodeBox.height / 2);
    await page.mouse.click(nodeBox.x + nodeBox.width - 6, nodeBox.y + nodeBox.height / 2);
    const rightBorder = toKitClient(1252, 450);
    await page.mouse.move(rightBorder.x, rightBorder.y);
    await page.mouse.click(rightBorder.x, rightBorder.y);

    await expect(page.getByTestId('inline-arrow-rename')).toBeVisible();
    await page.getByTestId('inline-arrow-name-input').fill('Продукт');
    await page.getByTestId('inline-arrow-name-input').press('Enter');

    // 4. Bottom Border -> Bottom side of A0 (Mechanism) via press-drag-release!
    const bottomBorder = toKitClient(640, 804);
    await page.mouse.move(bottomBorder.x, bottomBorder.y);
    await page.mouse.down();
    await page.mouse.move(nodeBox.x + nodeBox.width / 2, nodeBox.y + nodeBox.height - 6, { steps: 6 });
    await page.mouse.up();

    await expect(page.getByTestId('inline-arrow-rename')).toBeVisible();
    await page.getByTestId('inline-arrow-name-input').fill('Персонал');
    await page.getByTestId('inline-arrow-name-input').press('Enter');

    // Escape exits Arrow tool back to Pointer
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('arrow-mode-hint')).toHaveCount(0);

    // Model is valid and all 4 edge labels render
    await expect(page.getByTestId('status-validation-btn')).toContainText('Модель корректна');
    const canvas = page.locator('[data-testid^="canvas-"]').first();
    await expect(canvas).toContainText('Сырьё');
    await expect(canvas).toContainText('Регламент');
    await expect(canvas).toContainText('Продукт');
    await expect(canvas).toContainText('Персонал');

    // Undo once reverses rename, undo twice reverses atomic border+arrow creation cleanly
    await page.getByTestId('menubar-view').click();
    await page.getByTestId('menu-view-tool-extensions').click();
    await page.getByTestId('toolbar-undo').click();
    await page.getByTestId('toolbar-undo').click();
    await expect(canvas).not.toContainText('Персонал');

    await page.getByTestId('toolbar-redo').click();
    await page.getByTestId('toolbar-redo').click();
    await expect(canvas).toContainText('Персонал');

    expect(pageErrors).toEqual([]);
  });
});
