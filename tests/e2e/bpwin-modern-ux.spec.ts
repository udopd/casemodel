import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

test.describe('Modern Figma-like UX & Live Manipulation E2E', () => {
  test('supports single-key tool shortcuts across notations without interfering with typing', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto('./editor/?demo=1');
    await expect(page.getByTestId('bpwin-workbench')).toBeVisible();

    // IDEF0 single-key shortcuts
    await page.keyboard.press('KeyR');
    await expect(page.getByTestId('tool-activity')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('status-active-tool')).toContainText('(R)');

    await page.keyboard.press('KeyA');
    await expect(page.getByTestId('tool-arrow')).toHaveAttribute('aria-pressed', 'true');

    await page.keyboard.press('KeyT');
    await expect(page.getByTestId('tool-note')).toHaveAttribute('aria-pressed', 'true');

    await page.keyboard.press('KeyS');
    await expect(page.getByTestId('tool-squiggle')).toHaveAttribute('aria-pressed', 'true');

    await page.keyboard.press('KeyV');
    await expect(page.getByTestId('tool-select')).toHaveAttribute('aria-pressed', 'true');

    // Typing inside F2 inline editor must NOT switch tools
    const actNode = page.locator('.react-flow__node').filter({ hasText: 'Обработать заказ клиента' }).first();
    await actNode.click();
    await page.keyboard.press('F2');
    const inlineEditor = page.getByTestId('inline-node-editor');
    await expect(inlineEditor).toBeVisible();
    await inlineEditor.fill('Обработка v2 r a t');
    await expect(page.getByTestId('tool-select')).toHaveAttribute('aria-pressed', 'true');
    await inlineEditor.press('Escape');
    await expect(inlineEditor).toHaveCount(0);

    // Switch to DFD and test notation-specific shortcuts
    await page.getByTestId('explorer-tab-diagrams').click();
    await page.locator('[data-testid^="explorer-diag-"]').filter({ hasText: 'DFD' }).first().click();
    await page.keyboard.press('KeyE');
    await expect(page.getByTestId('tool-external')).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.press('KeyD');
    await expect(page.getByTestId('tool-store')).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.press('KeyR');
    await expect(page.getByTestId('tool-process')).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.press('KeyV');
    await expect(page.getByTestId('tool-select')).toHaveAttribute('aria-pressed', 'true');

    // Switch to IDEF3 and test notation-specific shortcuts
    await page.locator('[data-testid^="explorer-diag-"]').filter({ hasText: '(IDEF3)' }).first().click();
    await page.keyboard.press('KeyJ');
    await expect(page.getByTestId('tool-junction')).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.press('KeyF');
    await expect(page.getByTestId('tool-referent')).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.press('KeyV');
    await expect(page.getByTestId('tool-select')).toHaveAttribute('aria-pressed', 'true');

    expect(pageErrors).toEqual([]);
  });

  test('renders real-time node drag, resize, and arrow label drag with atomic Ctrl+Z undo/redo', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto('./editor/?demo=1');
    const canvas = page.locator('[data-testid^="canvas-"]').first();
    const actNode = canvas.locator('.react-flow__node').filter({ hasText: 'Обработать заказ клиента' }).first();
    const edgePath = canvas.locator('.react-flow__edge-path').first();
    await expect(actNode).toBeVisible();
    await expect(edgePath).toBeAttached();

    // 1. Live node drag updates both node and connected edge path BEFORE mouse.up()
    const beforeNodeBox = (await actNode.boundingBox())!;
    const beforeEdgeD = await edgePath.getAttribute('d');
    await page.mouse.move(beforeNodeBox.x + beforeNodeBox.width / 2, beforeNodeBox.y + beforeNodeBox.height / 2);
    await page.mouse.down();
    await page.mouse.move(
      beforeNodeBox.x + beforeNodeBox.width / 2 + 120,
      beforeNodeBox.y + beforeNodeBox.height / 2 + 60,
      { steps: 8 },
    );

    await expect.poll(async () => Math.round((await actNode.boundingBox())!.x)).toBeGreaterThan(
      Math.round(beforeNodeBox.x) + 40,
    );
    await expect.poll(async () => await edgePath.getAttribute('d')).not.toBe(beforeEdgeD);

    await page.mouse.up();
    const draggedNodeBox = (await actNode.boundingBox())!;
    expect(draggedNodeBox.x).toBeGreaterThan(beforeNodeBox.x + 40);

    // 1-step atomic Undo & Redo
    await page.keyboard.press('Control+KeyZ');
    await expect.poll(async () => Math.round((await actNode.boundingBox())!.x)).toBeCloseTo(
      Math.round(beforeNodeBox.x),
      -1,
    );
    await page.keyboard.press('Control+Shift+KeyZ');
    await expect.poll(async () => Math.round((await actNode.boundingBox())!.x)).toBeCloseTo(
      Math.round(draggedNodeBox.x),
      -1,
    );
    await page.keyboard.press('Control+KeyZ');

    // 2. Live NodeResizer resize updates dimensions BEFORE mouse.up()
    await actNode.click();
    const brHandle = actNode.locator('.react-flow__resize-control.handle.bottom.right');
    await expect(brHandle).toBeVisible();
    const preResizeBox = (await actNode.boundingBox())!;
    const handleBox = (await brHandle.boundingBox())!;
    await page.mouse.move(handleBox.x + handleBox.width / 2, handleBox.y + handleBox.height / 2);
    await page.mouse.down();
    await page.mouse.move(handleBox.x + 80, handleBox.y + 45, { steps: 6 });

    await expect.poll(async () => Math.round((await actNode.boundingBox())!.width)).toBeGreaterThan(
      Math.round(preResizeBox.width) + 30,
    );

    await page.mouse.up();
    await page.keyboard.press('Control+KeyZ');
    await expect.poll(async () => Math.round((await actNode.boundingBox())!.width)).toBeCloseTo(
      Math.round(preResizeBox.width),
      -1,
    );

    // 3. Live arrow label drag updates position BEFORE mouse.up()
    const saveStatus = page.getByTestId('status-save-pill');
    await expect(saveStatus).toContainText(/rev \d+/);
    const revision = Number((await saveStatus.textContent())?.match(/rev (\d+)/)?.[1]);
    const label = canvas.locator('[data-canvas-relation]').filter({ hasText: 'Регламент продаж' }).first();
    const preLabelBox = (await label.boundingBox())!;
    await page.mouse.move(preLabelBox.x + preLabelBox.width / 2, preLabelBox.y + preLabelBox.height / 2);
    await page.mouse.down();
    await page.mouse.move(
      preLabelBox.x + preLabelBox.width / 2 + 70,
      preLabelBox.y + preLabelBox.height / 2 + 35,
      { steps: 6 },
    );

    await expect.poll(async () => Math.round((await label.boundingBox())!.x)).toBeGreaterThan(
      Math.round(preLabelBox.x) + 25,
    );

    await page.mouse.up();
    await expect(saveStatus).toContainText(`(rev ${revision + 1})`);
    await page.keyboard.press('Control+KeyZ');
    await expect(saveStatus).toContainText(`(rev ${revision + 2})`);
    await expect.poll(async () => Math.round((await label.boundingBox())!.x)).toBeCloseTo(
      Math.round(preLabelBox.x),
      -1,
    );

    expect(pageErrors).toEqual([]);
  });

  test('supports duplicate, nudge, cut/paste, select-all, zoom shortcuts and shortcuts dialog', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto('./editor/?demo=1');
    const canvas = page.locator('[data-testid^="canvas-"]').first();
    const nodes = canvas.locator('.react-flow__node');
    const actNode = nodes.filter({ hasText: 'Обработать заказ клиента' }).first();
    await expect(actNode).toBeVisible();
    const initialCount = await nodes.count();
    await actNode.click();

    // Duplicate with Ctrl+D
    await page.keyboard.press('Control+KeyD');
    await expect(nodes).toHaveCount(initialCount + 1);

    // Nudge duplicated node with ArrowRight and undo with Ctrl+Z
    const dupNode = nodes.filter({ hasText: 'Обработать заказ клиента' }).nth(1);
    const beforeNudge = (await dupNode.boundingBox())!;
    await page.keyboard.press('Shift+ArrowRight');
    await expect.poll(async () => Math.round((await dupNode.boundingBox())!.x)).toBeGreaterThan(
      Math.round(beforeNudge.x) + 10,
    );
    await page.keyboard.press('Control+KeyZ');
    await expect.poll(async () => Math.round((await dupNode.boundingBox())!.x)).toBeCloseTo(
      Math.round(beforeNudge.x),
      -1,
    );

    // Cut & Paste with Ctrl+X / Ctrl+V
    await page.keyboard.press('Control+KeyX');
    await expect(nodes).toHaveCount(initialCount);
    await page.keyboard.press('Control+KeyV');
    await expect(nodes).toHaveCount(initialCount + 1);

    // Select all with Ctrl+A
    await page.keyboard.press('Control+KeyA');
    await expect(page.getByTestId('status-selection-count')).toContainText('2');

    // Zoom shortcuts: Ctrl+=, Ctrl+-, Ctrl+0, Shift+1
    const zoomSelect = page.getByTestId('toolbar-zoom');
    await page.keyboard.press('Control+Digit0');
    await expect(zoomSelect).toHaveValue('100');
    await page.keyboard.press('Control+Equal');
    await expect(zoomSelect).toHaveValue('125');
    await page.keyboard.press('Control+Minus');
    await expect(zoomSelect).toHaveValue('100');
    await page.keyboard.press('Shift+Digit1');
    await expect(zoomSelect).not.toHaveValue('100');

    // Shortcuts dialog via Shift+? and Escape close
    await page.keyboard.press('Shift+Slash');
    const dialog = page.getByTestId('dialog-shortcuts');
    await expect(dialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);

    // Verify the binary download exposed through the File menu.
    await page.getByTestId('menubar-file').click();
    const exportBp1 = page.getByTestId('menu-export-bp1');
    await expect(exportBp1).toContainText('BPwin 4.1 (.bp1)');
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      exportBp1.click(),
    ]);
    expect(download.suggestedFilename()).toMatch(/\.bp1$/);
    const dlPath = await download.path();
    expect(dlPath).toBeTruthy();
    const bytes = readFileSync(dlPath!);
    expect(bytes.length).toBeGreaterThan(3000);
    expect(bytes.subarray(0, 6).toString('ascii')).toBe('BPwin\0');
    expect(bytes.readUInt16LE(6)).toBe(77);

    expect(pageErrors).toEqual([]);
  });
});
