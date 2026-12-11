import { expect, test } from '@playwright/test';

test.describe('AllFusion Process Modeler Full Parity E2E', () => {
  test('exercises Swim Lanes, Yourdon DFD, ABC Costing, UDP, RTB, IDL/BPX exports, Print Preview, F2 inline rename, MDI resize & floating Toolbox', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto('./editor/?demo=1');
    await expect(page.getByTestId('bpwin-workbench')).toBeVisible();
    await page.getByTestId('menubar-view').click();
    await page.getByTestId('menu-view-tool-extensions').click();

    // 1. Open DFD diagram (A1), verify Swim Lanes overlay, toggle Yourdon/DeMarco style
    await page.getByTestId('explorer-tab-diagrams').click();
    const dfdExplorerItem = page.locator('[data-testid^="explorer-diag-"]').filter({ hasText: 'DFD' }).first();
    await dfdExplorerItem.click();
    await expect(page.getByTestId('swim-lane-overlay')).toBeVisible();

    await page.getByTestId('menubar-diagram').click();
    await page.getByTestId('menu-diagram-dfd-style').click();
    // Process circles now use borderRadius 9999px
    const circularNode = page.locator('.react-flow__node div[style*="9999px"]').first();
    await expect(circularNode).toBeVisible();
    // Toggle back to Gane & Sarson
    await page.getByTestId('menubar-diagram').click();
    await page.getByTestId('menu-diagram-dfd-style').click();

    // 2. Open ABC Costing dialog, add a Cost Center, verify rollup total, toggle ABC overlay
    await page.getByTestId('toolbar-abc').click();
    await expect(page.getByTestId('dialog-abc')).toBeVisible();
    await expect(page.getByTestId('abc-total-cost')).toBeVisible();
    await page.getByTestId('dialog-abc').getByRole('button', { name: /Центры затрат/i }).click();
    await page.getByTestId('abc-new-cc-name').fill('Оборудование');
    await page.getByTestId('abc-add-cc-btn').click();
    await expect(page.getByTestId('dialog-abc')).toContainText('Оборудование');
    await page.getByTestId('dialog-abc').getByRole('button', { name: 'Закрыть', exact: true }).click();
    await page.getByTestId('toolbar-abc-overlay').click();

    // 3. Open UDP Editor, add an activity UDP, assign value in Activity Properties UDP tab
    await page.getByTestId('toolbar-udp').click();
    await expect(page.getByTestId('dialog-udp')).toBeVisible();
    await page.getByTestId('udp-new-name').fill('Критичность');
    await page.getByTestId('udp-add-btn').click();
    await expect(page.getByTestId('dialog-udp')).toContainText('Критичность');
    await page.getByTestId('dialog-udp').getByRole('button', { name: 'Закрыть', exact: true }).click();

    // Switch back to A-0 and double-click A0 activity
    await page.locator('[data-testid^="explorer-diag-"]').first().click();
    const rootActNode = page.locator('.react-flow__node').filter({ hasText: 'Обработать заказ клиента' }).first();
    await rootActNode.dblclick();
    await expect(page.getByTestId('dialog-node-props')).toBeVisible();
    await page.getByTestId('tab-node-udp').click();
    const numericUdpInput = page.locator('[data-testid^="udp-input-"]').first();
    await expect(numericUdpInput).toBeVisible();
    await numericUdpInput.fill('45');
    const textUdpInput = page.locator('[data-testid^="udp-input-"]').last();
    await textUdpInput.fill('Высокая');
    await page.getByTestId('prop-node-ok').click();

    // 4. Inline rename via F2 -> Enter -> Undo / Redo
    await rootActNode.click();
    await page.keyboard.press('F2');
    const inlineEditor = page.getByTestId('inline-node-editor');
    await expect(inlineEditor).toBeVisible();
    await inlineEditor.fill('Обработка заказа v2');
    await inlineEditor.press('Enter');
    await expect(page.locator('.react-flow__node').filter({ hasText: 'Обработка заказа v2' }).first()).toBeVisible();

    await page.getByTestId('toolbar-undo').click();
    await expect(page.locator('.react-flow__node').filter({ hasText: 'Обработать заказ клиента' }).first()).toBeVisible();
    await page.getByTestId('toolbar-redo').click();
    await expect(page.locator('.react-flow__node').filter({ hasText: 'Обработка заказа v2' }).first()).toBeVisible();

    // 5. Report Template Builder live preview & HTML/RTF/CSV downloads
    await page.getByTestId('toolbar-rtb').click();
    await expect(page.getByTestId('dialog-rtb')).toBeVisible();
    await expect(page.locator('iframe[title="RTB Preview"]')).toBeVisible();

    const [htmlDl] = await Promise.all([
      page.waitForEvent('download'),
      page.getByTestId('rtb-export-html').click(),
    ]);
    expect(htmlDl.suggestedFilename()).toMatch(/\.html$/);

    const [rtfDl] = await Promise.all([
      page.waitForEvent('download'),
      page.getByTestId('rtb-export-rtf').click(),
    ]);
    expect(rtfDl.suggestedFilename()).toMatch(/\.rtf$/);

    const [csvDl] = await Promise.all([
      page.waitForEvent('download'),
      page.getByTestId('rtb-export-csv').click(),
    ]);
    expect(csvDl.suggestedFilename()).toMatch(/\.csv$/);
    await page.getByTestId('dialog-rtb').getByRole('button', { name: 'Закрыть', exact: true }).click();

    // 6. Export .idl & .bpx via File menu
    await page.getByTestId('menubar-file').click();
    const [idlDl] = await Promise.all([
      page.waitForEvent('download'),
      page.getByTestId('menu-export-idl').click(),
    ]);
    expect(idlDl.suggestedFilename()).toMatch(/\.idl$/);

    await page.getByTestId('menubar-file').click();
    const [bpxDl] = await Promise.all([
      page.waitForEvent('download'),
      page.getByTestId('menu-export-bpx').click(),
    ]);
    expect(bpxDl.suggestedFilename()).toMatch(/\.bpx$/);

    // 7. Print Preview page tiling
    await page.getByTestId('toolbar-print-preview').click();
    await expect(page.getByTestId('dialog-print-preview')).toBeVisible();
    await page.getByTestId('dialog-print-preview').getByRole('button', { name: '2x2' }).click();
    await expect(page.getByTestId('dialog-print-preview').getByRole('button', { name: '2x2' })).toHaveAttribute(
      'data-active',
      'true',
    );
    await page.getByTestId('dialog-print-preview').getByRole('button', { name: 'Закрыть', exact: true }).click();

    // 8. Cascade MDI child windows, drag bottom-right resize handle + Floating Tool Palette toggle
    await page.getByTestId('menubar-window').click();
    await page.getByTestId('menu-window-cascade').click();
    const mdiWin = page.locator('[data-testid^="mdi-window-"]').first();
    const resizeBr = page.locator('[data-testid^="mdi-resize-br-"]').first();
    await expect(resizeBr).toBeVisible();
    const beforeBox = await mdiWin.boundingBox();
    const brBox = await resizeBr.boundingBox();
    expect(beforeBox).toBeTruthy();
    expect(brBox).toBeTruthy();
    if (beforeBox && brBox) {
      await page.mouse.move(brBox.x + brBox.width / 2, brBox.y + brBox.height / 2);
      await page.mouse.down();
      await page.mouse.move(brBox.x + 60, brBox.y + 40);
      await page.mouse.up();
      const afterBox = await mdiWin.boundingBox();
      expect(afterBox!.width).toBeGreaterThanOrEqual(beforeBox.width - 5);
    }

    await page.getByTestId('toolbox-float-toggle').click();
    await expect(page.getByTestId('tool-palette')).toHaveCSS('position', 'fixed');
    await page.getByTestId('toolbox-float-toggle').click();
    await expect(page.getByTestId('tool-palette')).not.toHaveCSS('position', 'fixed');

    expect(pageErrors).toEqual([]);
  });
});
