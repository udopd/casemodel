import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';

async function fileAction(page: Page, action: string) {
  await page.getByTestId('file-actions-button').click();
  await page.getByTestId(action).click();
}

async function placeAutomatically(page: Page, tool: string) {
  await page.getByTestId(tool).click();
  await page.getByTestId('place-automatically-button').click();
}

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

test.describe('CASEMODEL static shell, BPwin workbench, and exports E2E', () => {
  test('opens landing page and navigates to Russian /editor/ shell', async ({ page }) => {
    const assertClean = trackRuntimeErrors(page);

    await page.goto('/');
    await expect(page.getByTestId('open-editor-link')).toBeVisible();

    await page.getByTestId('open-editor-link').click();
    await expect(page).toHaveURL(/\/editor\/$/);
    await expect(page.getByTestId('workbench-root')).toBeVisible();

    assertClean();
  });

  test('renders React Flow canvas, bundled fonts, diagnostics navigation, undo/redo, and save', async ({
    page,
  }) => {
    const assertClean = trackRuntimeErrors(page);

    await page.goto('/editor/');

    await expect(page.getByTestId('workbench-toolbar')).toBeVisible();
    await expect(page.getByTestId('workbench-explorer')).toBeVisible();
    await expect(page.getByTestId('workbench-canvas')).toBeVisible();
    await expect(page.getByTestId('canvas-root')).toBeVisible();
    await expect(page.getByTestId('workbench-inspector')).toBeVisible();
    await expect(page.getByTestId('workbench-status-bar')).toBeVisible();
    await expect(page.getByTestId('canvas-node-nod_a0')).toContainText('A0');
    await expect(page.getByTestId('status-bar-label')).toHaveText('Модель корректна');

    const fontLoaded = await page.evaluate(async () => {
      await document.fonts.ready;
      return (
        document.fonts.check('13px "Inter"', 'Модель') &&
        document.fonts.check('11px "IBM Plex Mono"', 'A0')
      );
    });
    expect(fontLoaded).toBe(true);

    // Load built-in sample project containing an unopened A0 diagram with wrong-side IDEF0 violations
    await fileAction(page, 'load-sample-button');
    await expect(page.getByTestId('toolbar-project-title')).toHaveText('Обработка заказа клиента');
    await expect(page.getByTestId('status-bar-label')).toHaveText('Ошибки: 2');

    // Open status drawer and navigate directly to the unopened child diagram A0 via diagnostic item
    await page.getByTestId('status-bar-toggle').click();
    await expect(page.getByTestId('status-bar-drawer')).toBeVisible();
    await page.getByTestId('diagnostic-item-IDEF0-003').click();

    await expect(page.getByTestId('canvas-node-nod_demo_a1')).toBeVisible();
    await expect(page.getByTestId('canvas-node-nod_demo_a2')).toBeVisible();
    await expect(page.getByTestId('canvas-node-nod_demo_a3')).toBeVisible();

    // Rename project and verify undo / redo + LocalStorage save
    const titleInput = page.getByTestId('project-title-input');
    await titleInput.fill('Производственный цикл');
    await titleInput.press('Enter');

    await expect(page.getByTestId('toolbar-project-title')).toHaveText('Производственный цикл');
    await expect(page.getByTestId('inspector-revision')).toHaveText('2');

    await page.getByTestId('undo-button').click();
    await expect(page.getByTestId('toolbar-project-title')).toHaveText('Обработка заказа клиента');
    await expect(page.getByTestId('inspector-revision')).toHaveText('3');

    await page.getByTestId('redo-button').click();
    await expect(page.getByTestId('toolbar-project-title')).toHaveText('Производственный цикл');
    await expect(page.getByTestId('inspector-revision')).toHaveText('4');

    await page.getByTestId('save-project-button').click();
    await expect(page.getByTestId('save-status-label')).toHaveText('Сохранено локально');

    assertClean();
  });

  test('supports multi-notation decomposition (DFD & IDEF3), 3-tab explorer, autosave reload, and SVG/PNG/PDF exports', async ({
    page,
  }) => {
    const assertClean = trackRuntimeErrors(page);

    await page.goto('/editor/');

    // Load sample -> decompose A1 into DFD, add Store & External, run auto-layout
    await fileAction(page, 'load-sample-button');
    await page.getByTestId('explorer-tab-tree').click();
    await page.getByTestId('explorer-tab-dictionary').click();
    await page.getByTestId('explorer-tab-diagrams').click();

    // Select A1 in the explorer while the viewport is focused on a different diagnostic.
    await page.getByTestId('status-bar-toggle').click();
    await page.getByTestId('diagnostic-item-IDEF0-003').click();
    await page.getByTestId('explorer-node-nod_demo_a1').click();

    await page.getByTestId('decompose-dfd').click();
    await expect(page.getByTestId('add-external-button')).toBeVisible();
    await expect(page.getByTestId('add-store-button')).toBeVisible();

    await placeAutomatically(page, 'add-external-button');
    await placeAutomatically(page, 'add-node-button');
    await placeAutomatically(page, 'add-store-button');
    await page.getByTestId('auto-layout-button').click();

    // Navigate back to A0, decompose A2 into IDEF3, add UOW + Junction + Referent
    await page.getByTestId('explorer-diagram-dgm_demo_a0').click();
    await page.getByTestId('explorer-node-nod_demo_a2').click();
    await page.getByTestId('decompose-idef3').click();
    await expect(page.getByTestId('add-junction-button')).toBeVisible();
    await expect(page.getByTestId('add-referent-button')).toBeVisible();

    await placeAutomatically(page, 'add-node-button');
    await placeAutomatically(page, 'add-junction-button');
    await placeAutomatically(page, 'add-referent-button');

    // Trigger SVG, PNG, and multi-page Cyrillic PDF exports
    const svgDownload = page.waitForEvent('download');
    await fileAction(page, 'export-svg-button');
    const svgFile = await svgDownload;
    expect(svgFile.suggestedFilename()).toMatch(/\.svg$/);

    const pngDownload = page.waitForEvent('download');
    await fileAction(page, 'export-png-button');
    const pngFile = await pngDownload;
    expect(pngFile.suggestedFilename()).toMatch(/\.png$/);
    const pngPath = await pngFile.path();
    const svgPath = await svgFile.path();
    if (!pngPath || !svgPath) throw new Error('Missing diagram download');
    const raster = await page.evaluate(async ({ png, svg }) => {
      const image = new Image();
      image.src = `data:image/png;base64,${png}`;
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas unavailable');
      ctx.drawImage(image, 0, 0);
      const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
      let darkPixels = 0;
      for (let i = 0; i < data.length; i += 4) {
        if (data[i]! < 120 && data[i + 1]! < 120 && data[i + 2]! < 120 && data[i + 3]! > 0) darkPixels++;
      }
      const root = new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement;
      return { darkPixels, width: canvas.width, height: canvas.height,
        expectedWidth: Math.ceil(Number(root.getAttribute('width'))) * 2,
        expectedHeight: Math.ceil(Number(root.getAttribute('height'))) * 2 };
    }, { png: (await readFile(pngPath)).toString('base64'), svg: await readFile(svgPath, 'utf8') });
    expect(raster.width).toBe(raster.expectedWidth);
    expect(raster.height).toBe(raster.expectedHeight);
    expect(raster.darkPixels).toBeGreaterThan(100);

    const pdfDownload = page.waitForEvent('download');
    await fileAction(page, 'export-pdf-button');
    const pdfFile = await pdfDownload;
    expect(pdfFile.suggestedFilename()).toMatch(/\.pdf$/);

    // Wait > 600ms for debounced autosave, then reload and verify persisted project restores cleanly
    await expect(page.getByTestId('save-status-label')).toHaveText('Сохранено локально', {
      timeout: 5000,
    });
    await page.reload();
    await expect(page.getByTestId('toolbar-project-title')).toHaveText('Обработка заказа клиента');
    await expect(page.getByTestId('workbench-explorer')).toContainText('Словарь');

    assertClean();
  });

  test('keeps the canvas and status bar usable on narrow screens', async ({ page }) => {
    const assertClean = trackRuntimeErrors(page);

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/editor/');

    await expect(page.getByTestId('workbench-status-bar')).toBeVisible();
    await expect(page.getByTestId('workbench-inspector')).toBeHidden();
    await expect(page.getByTestId('workbench-explorer')).toBeHidden();
    const canvas = await page.getByTestId('workbench-canvas').boundingBox();
    expect(canvas?.width).toBeGreaterThan(300);
    await page.getByTestId('toggle-explorer-button').click();
    await expect(page.getByTestId('workbench-explorer')).toBeVisible();
    expect((await page.getByTestId('workbench-canvas').boundingBox())?.width).toEqual(canvas?.width);
    await page.getByTestId('toggle-inspector-button').click();
    await expect(page.getByTestId('workbench-explorer')).toBeHidden();
    await expect(page.getByTestId('workbench-inspector')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('workbench-inspector')).toBeHidden();
    const statusBox = await page.getByTestId('workbench-status-bar').boundingBox();
    expect(statusBox).not.toBeNull();
    expect((statusBox?.y ?? 0) + (statusBox?.height ?? 0)).toBeLessThanOrEqual(844);

    assertClean();
  });

  test('searches nested objects, filters diagnostics and follows the diagram path', async ({ page }) => {
    const assertClean = trackRuntimeErrors(page);
    await page.goto('/editor/');
    await fileAction(page, 'load-sample-button');
    await page.keyboard.press('ControlOrMeta+k');
    const search = page.getByTestId('model-search-input');
    await expect(search).toBeFocused();
    await search.fill('оформить счет');
    await expect(page.getByTestId('model-search-result-nod_demo_a2')).toBeVisible();
    await search.press('ArrowDown');
    await expect(page.getByTestId('model-search-result-nod_demo_a2')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('model-search-dialog')).toBeHidden();
    await expect(page.getByTestId('node-name-input')).toHaveValue('Оформить счёт');
    await expect(page.getByTestId('diagram-path')).toContainText('A-0');
    await page.getByTestId('diagram-path-dgm_demo_root').click();
    await expect(page.getByTestId('canvas-node-nod_demo_a0')).toBeVisible();

    await page.getByTestId('status-bar-toggle').click();
    await page.getByTestId('status-filter-notation').selectOption('DFD');
    await expect(page.getByTestId('diagnostic-item-IDEF0-003')).toBeHidden();
    await page.getByTestId('status-filter-notation').selectOption('IDEF0');
    await page.getByTestId('status-filter-diagram').selectOption('dgm_demo_root');
    await expect(page.getByTestId('diagnostic-item-IDEF0-003')).toBeHidden();
    await page.getByTestId('status-filter-diagram').selectOption('dgm_demo_a0');
    await page.getByTestId('diagnostic-item-IDEF0-003').click();
    await expect(page.getByTestId('canvas-edge-label-rel_demo_wrong')).toBeInViewport();
    assertClean();
  });

  test('places and connects with the pointer and commits a name as one undo step', async ({ page }) => {
    const assertClean = trackRuntimeErrors(page);
    await page.goto('/editor/');
    await fileAction(page, 'load-sample-button');
    await page.getByTestId('explorer-diagram-dgm_demo_a0').click();
    const revision = page.getByTestId('inspector-revision');
    await expect(revision).toHaveText('1');
    await page.getByTestId('add-node-button').click();
    await expect(revision).toHaveText('1');
    await expect(page.getByTestId('canvas-root')).toHaveAttribute('data-tool', 'addActivity');
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('canvas-root')).toHaveAttribute('data-tool', 'select');

    await page.getByTestId('connect-tool').click();
    await page.getByTestId('canvas-port-nod_demo_a1-right').click();
    await page.getByTestId('canvas-port-nod_demo_a2-left').click();
    await expect(revision).toHaveText('2');
    await page.keyboard.press('Escape');
    await page.getByTestId('canvas-node-nod_demo_a2').click();
    const name = page.getByTestId('node-name-input');
    await name.fill('Новая ');
    await name.pressSequentially('работа');
    await expect(revision).toHaveText('2');
    await name.press('Enter');
    await expect(revision).toHaveText('3');
    await expect(page.getByTestId('canvas-node-nod_demo_a2')).toContainText('Новая работа');
    await page.keyboard.press('ControlOrMeta+z');
    await expect(page.getByTestId('canvas-node-nod_demo_a2')).toContainText('Оформить счёт');

    const firstBlock = await page.getByTestId('canvas-node-nod_demo_a1').boundingBox();
    expect(firstBlock).not.toBeNull();
    const x = firstBlock!.x + firstBlock!.width * 2.7;
    const y = firstBlock!.y + firstBlock!.height / 2;
    await page.getByTestId('add-node-button').click();
    await page.mouse.click(x, y);
    await expect(revision).toHaveText('5');
    await expect(name).toHaveValue('Функция 4');
    const inserted = await page.getByTestId(/^canvas-node-/).last().boundingBox();
    expect(inserted).not.toBeNull();
    expect(Math.abs(inserted!.x + inserted!.width / 2 - x)).toBeLessThan(3);
    expect(Math.abs(inserted!.y + inserted!.height / 2 - y)).toBeLessThan(3);
    assertClean();
  });

  test('saves after reload and restores the frame preference and a recovered project', async ({ page }) => {
    const assertClean = trackRuntimeErrors(page);
    await page.goto('/editor/');
    const title = page.getByTestId('project-title-input');
    const toolbarTitle = page.getByTestId('toolbar-project-title');
    const saveStatus = page.getByTestId('save-status-label');
    const frame = page.getByTestId('toggle-frame-button');
    async function renameAndSave(value: string) {
      await title.fill(value);
      await title.press('Enter');
      await page.getByTestId('save-project-button').click();
      await expect(saveStatus).toHaveText('Сохранено локально');
    }

    await renameAndSave('Резервная ревизия');
    await page.reload();
    await expect(toolbarTitle).toHaveText('Резервная ревизия');
    await frame.click();
    await expect(frame).toHaveAttribute('aria-pressed', 'false');
    await expect(saveStatus).toHaveText('Сохранено локально');
    await page.reload();
    await expect(frame).toHaveAttribute('aria-pressed', 'false');
    await renameAndSave('Активная ревизия после открытия');
    await page.reload();
    await expect(toolbarTitle).toHaveText('Активная ревизия после открытия');

    await page.evaluate(() => {
      const projectId = localStorage.getItem('casemodel.v1.activeProjectId');
      const prefix = `casemodel.v1.project.${projectId}`;
      const pointer = JSON.parse(localStorage.getItem(`${prefix}.ptr`) ?? '{}') as { activeSlot: string };
      localStorage.setItem(`${prefix}.slot.${pointer.activeSlot}`, '{');
    });
    await page.reload();
    await expect(page.getByTestId('recovery-banner')).toBeVisible();
    await expect(toolbarTitle).toHaveText('Резервная ревизия');
    await renameAndSave('После восстановления');
    await page.reload();
    await expect(toolbarTitle).toHaveText('После восстановления');
    await expect(page.getByTestId('recovery-banner')).toBeHidden();
    assertClean();
  });

  test('lets another tab take over writing a saved project', async ({ page }) => {
    const assertClean = trackRuntimeErrors(page);
    await page.goto('/editor/');
    await page.getByTestId('save-project-button').click();
    await expect(page.getByTestId('save-status-label')).toHaveText('Сохранено локально');

    const second = await page.context().newPage();
    const assertSecondClean = trackRuntimeErrors(second);
    await second.goto('/editor/');
    await expect(second.getByTestId('read-only-banner')).toBeVisible();
    await expect(second.getByTestId('save-project-button')).toBeDisabled();
    await second.getByTestId('take-over-writing-button').click();
    await expect(second.getByTestId('save-project-button')).toBeEnabled();
    await expect(page.getByTestId('read-only-banner')).toBeVisible();
    const title = second.getByTestId('project-title-input');
    await title.fill('Модель во второй вкладке');
    await title.press('Enter');
    await second.getByTestId('save-project-button').click();
    await expect(second.getByTestId('save-status-label')).toHaveText('Сохранено локально');
    await page.reload();
    await expect(page.getByTestId('toolbar-project-title')).toHaveText('Модель во второй вкладке');
    assertSecondClean();
    assertClean();
  });

  test('switches local projects and keeps pending changes', async ({ page }) => {
    const assertClean = trackRuntimeErrors(page);
    await page.goto('/editor/');
    const title = page.getByTestId('project-title-input');
    const toolbarTitle = page.getByTestId('toolbar-project-title');
    await title.fill('Первый проект');
    await title.press('Enter');
    await fileAction(page, 'new-project-button');
    await expect(toolbarTitle).toHaveText('Новая модель процессов');

    await title.fill('Второй проект');
    await title.press('Enter');
    await page.getByTestId('file-actions-button').click();
    const projects = page.getByTestId(/^open-saved-/);
    await projects.filter({ hasText: 'Первый проект' }).click();
    await expect(toolbarTitle).toHaveText('Первый проект');
    await page.getByTestId('file-actions-button').click();
    await projects.filter({ hasText: 'Второй проект' }).click();
    await expect(toolbarTitle).toHaveText('Второй проект');
    await page.reload();
    await expect(toolbarTitle).toHaveText('Второй проект');
    assertClean();
  });

  test('shows the next step for a new model and makes diagram commands discoverable', async ({ page }) => {
    const assertClean = trackRuntimeErrors(page);
    await page.goto('/editor/');
    const help = page.getByTestId('help-menu');
    await help.press('ArrowDown');
    await expect(page.getByTestId('quick-start-command')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('quick-start-dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('quick-start-dialog')).toBeHidden();
    await expect(help).toBeFocused();

    await expect(page.getByTestId('start-open-sample')).toBeVisible();
    const decompose = page.getByTestId('start-decompose-menu');
    await decompose.press('ArrowDown');
    await expect(page.getByTestId('start-decompose-idef0')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('diagram-path')).toContainText('A0');
    await expect(decompose).toBeHidden();
    await expect(page.getByTestId('add-node-button')).toHaveText('Блок');
    await expect(page.getByTestId('connect-tool')).toHaveText('Стрелка');
    await page.getByTestId('empty-diagram-add-button').click();
    await expect(page.getByTestId('canvas-root')).toHaveAttribute('data-tool', 'addActivity');
    await page.keyboard.press('Escape');

    await page.getByTestId('goto-parent-button').click();
    await expect(page.getByTestId('canvas-node-nod_a0')).toBeInViewport();
    await page.getByTestId('diagram-menu').click();
    await expect(page.getByTestId('diagram-menu')).toHaveAttribute('aria-expanded', 'true');
    await page.getByTestId('toolbar-project-title').click();
    await expect(page.getByTestId('diagram-menu')).toHaveAttribute('aria-expanded', 'false');
    assertClean();
  });
});
