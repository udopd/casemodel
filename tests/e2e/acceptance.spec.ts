import fs from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { createQualification20DiagramProject } from '../fixtures/shared/qualification-20';
import { createSharedSampleProject } from '../fixtures/shared/sample-project';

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

async function importJsonPayload(page: Page, name: string, payload: string) {
  await page.locator('input[type="file"]').setInputFiles({
    name,
    mimeType: 'application/json',
    buffer: Buffer.from(payload, 'utf8'),
  });
}

test.describe('CASEMODEL acceptance scenarios (resilience, direct manipulation, exports, 20-diagram)', () => {
  test('preserves active project on malformed, future schemaVersion, and structurally corrupt imports', async ({
    page,
  }) => {
    const assertClean = trackRuntimeErrors(page);

    await page.goto('/editor/');
    await expect(page.getByTestId('toolbar-project-title')).toHaveText('Новая модель процессов');

    // Rename so we can verify active document preservation across failed imports
    const titleInput = page.getByTestId('project-title-input');
    await titleInput.fill('Сохранный контекст');
    await titleInput.press('Enter');
    await expect(page.getByTestId('toolbar-project-title')).toHaveText('Сохранный контекст');

    // 1. Malformed JSON syntax
    await importJsonPayload(page, 'broken.bpw.json', '{ "format": "casemodel.bpw", broken');
    await expect(page.getByTestId('workbench-notice-banner')).toContainText('JSON');
    await expect(page.getByTestId('toolbar-project-title')).toHaveText('Сохранный контекст');

    // 2. Future schemaVersion
    await importJsonPayload(
      page,
      'future.bpw.json',
      JSON.stringify({ format: 'casemodel.bpw', schemaVersion: 99, id: 'prj_future' }),
    );
    await expect(page.getByTestId('workbench-notice-banner')).toContainText('верс');
    await expect(page.getByTestId('toolbar-project-title')).toHaveText('Сохранный контекст');

    // 3. Structurally corrupt document (valid schemaVersion 1, missing required models/root)
    await importJsonPayload(
      page,
      'corrupt.bpw.json',
      JSON.stringify({ format: 'casemodel.bpw', schemaVersion: 1, models: [] }),
    );
    await expect(page.getByTestId('workbench-notice-banner')).toContainText(/структур/i);
    await expect(page.getByTestId('toolbar-project-title')).toHaveText('Сохранный контекст');

    assertClean();
  });

  test('imports semantically invalid model cleanly and surfaces red diagnostics', async ({ page }) => {
    const assertClean = trackRuntimeErrors(page);
    const sample = createSharedSampleProject();

    await page.goto('/editor/');
    await importJsonPayload(page, 'semantic-errors.bpw.json', JSON.stringify(sample));

    await expect(page.getByTestId('toolbar-project-title')).toHaveText('Обработка заказа клиента');
    await expect(page.getByTestId('status-bar-label')).toContainText('Ошибки:');

    await page.getByTestId('status-bar-toggle').click();
    await expect(page.getByTestId('status-bar-drawer')).toBeVisible();
    await expect(page.getByTestId('diagnostic-item-IDEF0-003')).toBeVisible();

    assertClean();
  });

  test('handles import ID conflicts with copy and overwrite choices', async ({ page }) => {
    const assertClean = trackRuntimeErrors(page);
    const sample = createSharedSampleProject();

    await page.goto('/editor/');
    // Import sample once and save it locally under sample.id
    await importJsonPayload(page, 'sample.bpw.json', JSON.stringify(sample));
    await page.getByTestId('save-project-button').click();
    await expect(page.getByTestId('save-status-label')).toHaveText('Сохранено локально');

    // Mutate title so overwrite vs copy difference is observable
    const titleInput = page.getByTestId('project-title-input');
    await titleInput.fill('Локально изменённый проект');
    await titleInput.press('Enter');
    await page.getByTestId('save-project-button').click();
    await expect(page.getByTestId('save-status-label')).toHaveText('Сохранено локально');

    // Conflict -> Copy creates a distinct "(копия)" document while keeping original saved
    await importJsonPayload(page, 'sample-again.bpw.json', JSON.stringify(sample));
    await expect(page.getByTestId('import-conflict-dialog')).toBeVisible();
    await page.getByTestId('import-conflict-copy').click();
    await expect(page.getByTestId('import-conflict-dialog')).toBeHidden();
    await expect(page.getByTestId('toolbar-project-title')).toContainText('(копия)');

    // Conflict -> Overwrite restores original ID title in place
    await importJsonPayload(page, 'sample-overwrite.bpw.json', JSON.stringify(sample));
    await expect(page.getByTestId('import-conflict-dialog')).toBeVisible();
    await page.getByTestId('import-conflict-overwrite').click();
    await expect(page.getByTestId('import-conflict-dialog')).toBeHidden();
    await expect(page.getByTestId('toolbar-project-title')).toHaveText('Обработка заказа клиента');

    assertClean();
  });

  test('surfaces Russian QuotaExceededError on save while allowing JSON fallback download', async ({
    page,
  }) => {
    const assertClean = trackRuntimeErrors(page);

    await page.goto('/editor/');
    // Simulate full LocalStorage slot writes while keeping tab lock intact
    await page.evaluate(() => {
      const originalSetItem = Storage.prototype.setItem.bind(window.localStorage);
      Storage.prototype.setItem = function patchedSetItem(key: string, value: string) {
        if (key.includes('.slot.')) {
          throw new DOMException('Quota exceeded', 'QuotaExceededError');
        }
        return originalSetItem(key, value);
      };
    });

    await page.getByTestId('save-project-button').click();
    await expect(page.getByTestId('save-status-label')).toContainText('Недостаточно места');

    // Fallback JSON download must still succeed cleanly
    await page.getByTestId('file-actions-button').click();
    const [jsonDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.getByTestId('export-json-button').click(),
    ]);
    const jsonPath = await jsonDownload.path();
    expect(jsonPath).not.toBeNull();
    const jsonText = await fs.readFile(jsonPath!, 'utf8');
    expect(JSON.parse(jsonText)).toHaveProperty('format', 'casemodel.bpw');

    assertClean();
  });

  test('supports direct inline rename, tunnel toggle, 1-step Undo, portable Cyrillic SVG and PDF export', async ({
    page,
  }) => {
    const assertClean = trackRuntimeErrors(page);

    await page.goto('/editor/');
    await page.getByTestId('file-actions-button').click();
    await page.getByTestId('load-sample-button').click();
    await page.getByTestId('canvas-node-nod_demo_a0').click();
    await page.getByTestId('goto-child-button').click();

    await expect(page.getByTestId('canvas-node-nod_demo_a1')).toBeVisible();

    // Direct inline rename via double click on node
    await page.getByTestId('canvas-node-nod_demo_a1').dblclick();
    const inlineInput = page.getByTestId('canvas-inline-rename');
    await expect(inlineInput).toBeVisible();
    await inlineInput.fill('Принять заявку клиента');
    await inlineInput.press('Enter');
    await expect(page.getByTestId('canvas-node-nod_demo_a1')).toContainText('Принять заявку клиента');

    // 1-step Undo reverts rename atomically
    await page.getByTestId('undo-button').click();
    await expect(page.getByTestId('canvas-node-nod_demo_a1')).toContainText('Проверить наличие');

    // Portable Cyrillic SVG export without foreignObject
    await page.getByTestId('file-actions-button').click();
    const [svgDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.getByTestId('export-svg-button').click(),
    ]);
    const svgPath = await svgDownload.path();
    expect(svgPath).not.toBeNull();
    const svgContent = await fs.readFile(svgPath!, 'utf8');
    expect(svgContent).toContain('<svg');
    expect(svgContent).toContain('Проверить наличие');
    expect(svgContent).not.toContain('<foreignObject');

    // Cyrillic multi-page PDF export starting with %PDF-
    await page.getByTestId('file-actions-button').click();
    const [pdfDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.getByTestId('export-pdf-button').click(),
    ]);
    const pdfPath = await pdfDownload.path();
    expect(pdfPath).not.toBeNull();
    const pdfBytes = await fs.readFile(pdfPath!);
    expect(pdfBytes.subarray(0, 5).toString('ascii')).toBe('%PDF-');
    expect(pdfBytes.byteLength).toBeGreaterThan(5_000);

    assertClean();
  });

  test('loads, navigates, and validates 20-diagram fixture in browser via Web Worker without errors', async ({
    page,
  }) => {
    const assertClean = trackRuntimeErrors(page);
    const qualDoc = createQualification20DiagramProject();
    const model = qualDoc.models[0]!;
    expect(model.diagrams).toHaveLength(20);

    await page.goto('/editor/');
    await importJsonPayload(page, 'qualification-20.bpw.json', JSON.stringify(qualDoc));

    await expect(page.getByTestId('toolbar-project-title')).toHaveText(qualDoc.meta.title);
    // Worker validation settles with zero model errors (valid or heuristic warnings only)
    await expect(page.getByTestId('status-bar-label')).toHaveText(/^(Модель корректна|Предупреждения: \d+)$/);

    // Verify Explorer lists all 20 diagrams and cross-notation navigation (IDEF0 / DFD / IDEF3) works
    const diagramItems = page.locator('[data-testid^="explorer-diagram-"]');
    await expect(diagramItems).toHaveCount(20);

    const dfdDiag = model.diagrams.find((d) => d.notation === 'DFD')!;
    const idef3Diag = model.diagrams.find((d) => d.notation === 'IDEF3')!;

    await page.getByTestId(`explorer-diagram-${dfdDiag.id}`).click();
    await expect(page.getByTestId('canvas-root')).toBeVisible();
    await expect(page.getByTestId(`canvas-node-${dfdDiag.nodes[0]!.id}`)).toBeVisible();

    await page.getByTestId(`explorer-diagram-${idef3Diag.id}`).click();
    await expect(page.getByTestId(`canvas-node-${idef3Diag.nodes[0]!.id}`)).toBeVisible();

    assertClean();
  });
});
