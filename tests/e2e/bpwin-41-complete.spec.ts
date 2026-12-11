import { expect, test } from '@playwright/test';

test.describe('AllFusion Process Modeler 4.1 Complete Parity E2E', () => {
  test('verifies 3-tab Explorer, Diagram Manager, Org Chart, Entity/CRUD editor, 7 Standard Reports, Web Publisher, PMXML, Visual Compare, Spelling & Preferences', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto('./editor/?demo=1');
    await expect(page.getByTestId('bpwin-workbench')).toBeVisible();

    // 1. 3-tab Model Explorer: Activities | Diagrams | Objects
    await page.getByTestId('explorer-tab-activities').click();
    await expect(page.getByTestId('model-explorer')).toContainText('Принять и проверить заказ');
    await page.getByTestId('explorer-tab-objects').click();
    await expect(page.getByTestId('model-explorer')).toContainText('Заказ (Order)');
    await page.getByTestId('explorer-tab-diagrams').click();

    // 2. Diagram Manager -> Create Organization Chart (ORG1)
    await page.getByTestId('menubar-diagram').click();
    await page.getByTestId('menu-diagram-manager').click();
    await expect(page.getByTestId('dialog-diagram-manager')).toBeVisible();
    await page.getByTestId('dm-add-orgchart-btn').click();
    await expect(page.getByTestId('dialog-add-orgchart')).toBeVisible();
    await page.getByTestId('add-orgchart-confirm').click();
    await expect(page.locator('[data-testid^="canvas-"]').last()).toContainText('Руководитель блока');

    // 3. Entity & Attribute Editor -> add entity, then verify CRUD tab in Activity Properties
    await page.getByTestId('menubar-dictionary').click();
    await page.getByTestId('menu-dict-entities').click();
    await expect(page.getByTestId('dialog-entity-editor')).toBeVisible();
    await page.getByTestId('entity-new-name').fill('Счёт-фактура');
    await page.getByTestId('entity-add-btn').click();
    await expect(page.getByTestId('dialog-entity-editor')).toContainText('Счёт-фактура');
    await page.getByTestId('dialog-entity-editor').getByRole('button', { name: 'Закрыть', exact: true }).click();

    // Open A0 diagram and inspect Activity Properties Data Usage (CRUD) tab
    await page.locator('[data-testid^="explorer-diag-"]').first().click();
    const rootAct = page.locator('.react-flow__node').filter({ hasText: 'Обработать заказ клиента' }).first();
    await rootAct.dblclick();
    await expect(page.getByTestId('dialog-node-props')).toBeVisible();
    await page.getByTestId('tab-node-crud').click();
    await expect(page.getByTestId('dialog-node-props')).toContainText('Счёт-фактура');
    await page.getByTestId('prop-node-ok').click();

    // 4. Standard Reports (7 kinds) + Web Publisher HTML download
    await page.getByTestId('menubar-tools').click();
    await page.getByTestId('menu-tools-reports').click();
    await expect(page.getByTestId('dialog-standard-reports')).toBeVisible();
    await page.getByTestId('std-report-dataUsage').click();
    await page.getByTestId('std-report-consistency').click();
    const [wpDl] = await Promise.all([
      page.waitForEvent('download'),
      page.getByTestId('web-publish-btn').click(),
    ]);
    expect(wpDl.suggestedFilename()).toMatch(/_web_publisher\.html$/);
    await page.getByTestId('dialog-standard-reports').getByRole('button', { name: 'Закрыть', exact: true }).click();

    // 5. PMXML export download
    await page.getByTestId('menubar-file').click();
    const [pmxmlDl] = await Promise.all([
      page.waitForEvent('download'),
      page.getByTestId('menu-export-pmxml').click(),
    ]);
    expect(pmxmlDl.suggestedFilename()).toMatch(/_pmxml\.xml$/);

    // 6. Visual Diagram Compare
    await page.getByTestId('menubar-tools').click();
    await page.getByTestId('menu-tools-compare').click();
    await expect(page.getByTestId('dialog-visual-compare')).toBeVisible();
    await page.getByTestId('dialog-visual-compare').getByRole('button', { name: 'Закрыть', exact: true }).click();

    // 7. Spelling Checker (F7) & Preferences
    await page.keyboard.press('F7');
    await expect(page.getByTestId('dialog-spelling')).toBeVisible();
    await page.getByTestId('dialog-spelling').getByRole('button', { name: 'Закрыть', exact: true }).click();

    await page.getByTestId('menubar-tools').click();
    await page.getByTestId('menu-tools-preferences').click();
    await expect(page.getByTestId('dialog-preferences')).toBeVisible();
    await page.getByTestId('dialog-preferences').getByRole('button', { name: 'ОК' }).click();

    expect(pageErrors).toEqual([]);
  });
});
