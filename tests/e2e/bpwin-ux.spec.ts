import { expect, test, type Page } from '@playwright/test';

function trackRuntimeErrors(page: Page): () => void {
  const pageErrors: string[] = [];
  const consoleErrors: string[] = [];

  const onPageError = (error: Error) => {
    pageErrors.push(error.message);
  };
  const onConsole = (msg: { type: () => string; text: () => string }) => {
    if (msg.type() === 'error') {
      consoleErrors.push(msg.text());
    }
  };

  page.on('pageerror', onPageError);
  page.on('console', onConsole);

  return () => {
    page.off('pageerror', onPageError);
    page.off('console', onConsole);
    expect(pageErrors, `Uncaught pageerror events: ${pageErrors.join('; ')}`).toEqual([]);
    expect(consoleErrors, `Console errors: ${consoleErrors.join('; ')}`).toEqual([]);
  };
}

test.describe('BPwin 4.1 UX parity (Standard Toolbar, Wizards, Node Tree, Dictionary, Properties)', () => {
  test('decomposes context activity via Activity Box Count wizard in one undo step', async ({
    page,
  }) => {
    const assertClean = trackRuntimeErrors(page);

    await page.goto('/editor/');
    await expect(page.getByTestId('bpwin-standard-toolbar')).toBeVisible();
    await page.getByTestId('canvas-node-nod_a0').click();
    await page.getByTestId('toolbox-child-button').click();

    await expect(page.getByTestId('bpwin-decompose-dialog')).toBeVisible();
    await page.getByTestId('wizard-policy-icom').click();
    await page.getByTestId('wizard-count-pill-4').click();
    await page.getByTestId('wizard-submit-button').click();

    await expect(page.getByTestId('bpwin-decompose-dialog')).toBeHidden();
    const childNodes = page.locator('[data-testid^="canvas-node-"]');
    await expect(childNodes).toHaveCount(4);
    await expect(page.getByTestId('canvas-root')).toContainText('Работа 4');

    // One atomic Undo reverts the entire wizard decomposition + 4 boxes
    await page.getByTestId('std-undo').click();
    await expect(page.getByTestId('canvas-node-nod_a0')).toBeVisible();
    await expect(childNodes).toHaveCount(1);

    assertClean();
  });

  test('supports Copy/Paste, Go To Activity (Ctrl+G), Diagram Manager, and Node Tree View', async ({
    page,
  }) => {
    const assertClean = trackRuntimeErrors(page);

    await page.goto('/editor/');
    await page.getByTestId('std-open-files').click();
    await page.getByTestId('load-sample-button').click();

    // Jump directly to nested A2 via Go To Activity (Ctrl+G)
    await page.keyboard.press('ControlOrMeta+g');
    await expect(page.getByTestId('bpwin-goto-activity-dialog')).toBeVisible();
    await page.getByTestId('goto-activity-search').fill('Оформить счёт');
    await page.getByTestId('goto-activity-item-nod_demo_a2').click();
    await expect(page.getByTestId('bpwin-goto-activity-dialog')).toBeHidden();
    await expect(page.getByTestId('canvas-node-nod_demo_a2')).toBeVisible();

    // Copy selected node via Standard Toolbar + Paste as 1 atomic step
    await page.getByTestId('canvas-node-nod_demo_a2').click();
    await page.getByTestId('std-copy').click();
    await page.getByTestId('std-paste').click();
    await expect(page.locator('[data-testid^="canvas-node-"]')).toHaveCount(4);
    await expect(page.getByTestId('canvas-root')).toContainText('Оформить счёт (копия)');

    await page.getByTestId('std-undo').click();
    await expect(page.locator('[data-testid^="canvas-node-"]')).toHaveCount(3);

    // Toggle Node Tree View and click root diagram card back to canvas
    await page.getByTestId('std-node-tree').click();
    await expect(page.getByTestId('bpwin-node-tree-view')).toBeVisible();
    await page.getByTestId('node-tree-card-dgm_demo_root').click();
    await expect(page.getByTestId('bpwin-node-tree-view')).toBeHidden();
    await expect(page.getByTestId('canvas-node-nod_demo_a0')).toBeVisible();

    // Diagram Manager filter + navigation
    await page.getByTestId('std-diagram-manager').click();
    await expect(page.getByTestId('bpwin-diagram-manager-dialog')).toBeVisible();
    await page.getByTestId('dm-goto-dgm_demo_a0').click();
    await expect(page.getByTestId('bpwin-diagram-manager-dialog')).toBeHidden();
    await expect(page.getByTestId('canvas-node-nod_demo_a1')).toBeVisible();

    assertClean();
  });

  test('handles Model Display Options, Dictionary add/purge, Consistency Report, and Zoom Dialog', async ({
    page,
  }) => {
    const assertClean = trackRuntimeErrors(page);

    await page.goto('/editor/');
    await page.getByTestId('std-open-files').click();
    await page.getByTestId('load-sample-button').click();

    // Model Properties -> Display tab toggles node numbering cleanly
    await page.getByTestId('model-menu').click();
    await page.getByTestId('menu-model-display').click();
    await expect(page.getByTestId('bpwin-model-props-dialog')).toBeVisible();
    await page.getByTestId('mp-display-showActivityNumbers').uncheck();
    await page.getByTestId('mp-save-button').click();
    await expect(page.getByTestId('bpwin-model-props-dialog')).toBeHidden();
    await expect(page.getByTestId('canvas-node-nod_demo_a0')).not.toContainText('A0');

    // Re-enable numbers
    await page.getByTestId('model-menu').click();
    await page.getByTestId('menu-model-display').click();
    await page.getByTestId('mp-display-showActivityNumbers').check();
    await page.getByTestId('mp-save-button').click();
    await expect(page.getByTestId('canvas-node-nod_demo_a0')).toContainText('A0');

    // Dictionary Editor: add unused concept then purge unused concepts cleanly
    await page.getByTestId('toolbox-dictionary-button').click();
    await expect(page.getByTestId('bpwin-dictionary-dialog')).toBeVisible();
    await page.getByTestId('dict-new-name-input').fill('Тестовый поток словаря');
    await page.getByTestId('dict-new-def-input').fill('Создан в тесте');
    await page.getByTestId('dict-add-button').click();
    await expect(page.getByTestId('dict-purge-unused-button')).toBeEnabled();
    await page.getByTestId('dict-purge-unused-button').click();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('bpwin-dictionary-dialog')).toBeHidden();

    // Consistency Report opens and navigates to offending subject
    await page.getByTestId('std-consistency-report').click();
    await expect(page.getByTestId('bpwin-consistency-dialog')).toBeVisible();
    await page.getByTestId('bpwin-consistency-dialog').getByText('IDEF0-003').first().click();
    await expect(page.getByTestId('bpwin-consistency-dialog')).toBeHidden();
    await expect(page.getByTestId('canvas-node-nod_demo_a1')).toBeVisible();

    // Zoom dialog applies 100% and updates toolbar badge
    await page.getByTestId('std-zoom-dialog').click();
    await expect(page.getByTestId('bpwin-zoom-dialog')).toBeVisible();
    await page.getByTestId('zoom-option-p100').click();
    await page.getByTestId('zoom-apply-button').click();
    await expect(page.getByTestId('std-zoom-dialog')).toContainText('100%');

    assertClean();
  });
});
