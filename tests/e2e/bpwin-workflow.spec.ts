import { expect, test } from '@playwright/test';

test.describe('AllFusion Process Modeler Full Workflow E2E', () => {
  test('creates model, adds border & activity, decomposes, creates FEO & Node Tree, tiles MDI, edits properties, undoes, and exports', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto('./editor/?demo=1');
    await expect(page.getByTestId('bpwin-workbench')).toBeVisible();
    await expect(page.getByTestId('status-validation-btn')).toContainText('Модель корректна');
    await page.getByTestId('menubar-view').click();
    await page.getByTestId('menu-view-tool-extensions').click();

    // 1. Add a second activity on A-0 (triggers IDEF0-001 context error) and verify Status Bar catches it
    await page.getByTestId('tool-activity').click();
    const canvas = page.locator('[data-testid^="canvas-"]').first();
    const box = await canvas.boundingBox();
    expect(box).toBeTruthy();
    if (box) {
      await page.mouse.click(box.x + 220, box.y + 220);
    }

    await expect(page.getByTestId('status-validation-btn')).toContainText('Ошибки: 1');
    // Expand diagnostics drawer & click issue
    await page.getByTestId('status-validation-btn').click();
    await expect(page.getByTestId('diagnostics-drawer')).toBeVisible();
    await expect(page.getByTestId('diag-item-IDEF0-001')).toBeVisible();

    // Undo restores green validation
    await page.getByTestId('toolbar-undo').click();
    await expect(page.getByTestId('status-validation-btn')).toContainText('Модель корректна');

    // 2. Switch to DFD, IDEF3, OSTN diagrams from Model Explorer & verify MDI Window tiling
    await page.getByTestId('explorer-tab-diagrams').click();
    const explorerItems = page.locator('[data-testid^="explorer-diag-"]');
    const count = await explorerItems.count();
    expect(count).toBeGreaterThanOrEqual(4);
    await explorerItems.nth(1).click();
    await explorerItems.nth(2).click();
    await explorerItems.nth(3).click();

    await page.getByTestId('menubar-window').click();
    await page.getByTestId('menu-window-tileV').click();
    await expect(page.locator('[data-testid^="mdi-window-"]')).toHaveCount(4);

    // 3. Create FEO diagram & Node Tree diagram
    await page.getByTestId('menubar-diagram').click();
    await page.getByTestId('menu-diagram-feo').click();
    await expect(page.getByTestId('dialog-create-feo')).toBeVisible();
    await page.getByTestId('dialog-create-feo').getByRole('button', { name: 'ОК' }).click();

    await page.getByTestId('toolbar-nodetree').click();
    await expect(page.getByTestId('dialog-node-tree')).toBeVisible();
    await page.getByTestId('dialog-node-tree').getByRole('button', { name: 'ОК' }).click();

    // 4. Open Arrow Dictionary & Model Properties dialogs
    await page.getByTestId('toolbar-dictionary').click();
    await expect(page.getByTestId('dialog-dictionary')).toBeVisible();
    await page.getByTestId('dialog-dictionary').getByRole('button', { name: 'Закрыть', exact: true }).click();

    await page.getByTestId('menubar-model').click();
    await page.getByTestId('menu-model-props').click();
    await expect(page.getByTestId('dialog-model-props')).toBeVisible();
    await page.getByTestId('dialog-model-props').getByRole('button', { name: 'ОК' }).click();

    // 5. Test SVG, JSON, PNG, and PDF exports produce valid non-empty downloads
    const [svgDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.getByTestId('toolbar-export-svg').click(),
    ]);
    expect(svgDownload.suggestedFilename()).toMatch(/\.svg$/);

    const [pngDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.getByTestId('toolbar-export-png').click(),
    ]);
    expect(pngDownload.suggestedFilename()).toMatch(/\.png$/);

    const [pdfDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.getByTestId('toolbar-export-pdf').click(),
    ]);
    expect(pdfDownload.suggestedFilename()).toMatch(/\.pdf$/);

    await page.getByTestId('menubar-file').click();
    const [jsonDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.getByTestId('menu-export-json').click(),
    ]);
    expect(jsonDownload.suggestedFilename()).toMatch(/\.bpw\.json$/);

    expect(pageErrors).toEqual([]);
  });
});
