import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';

test('desktop dialogs preserve drafts, move, cancel and accept from a text field', async ({ page }) => {
  await page.goto('./editor/?demo=1');
  const open = async () => {
    await page.getByTestId('menubar-file').click();
    await page.getByTestId('menu-file-new').click();
  };
  await open();
  const dialog = page.getByTestId('dialog-new-model');
  const name = dialog.getByLabel('Название модели');
  await expect(name).toBeFocused();
  await name.fill('Черновик');
  await page.mouse.click(3, 3);
  await expect(name).toHaveValue('Черновик');

  const caption = await dialog.getByRole('heading').boundingBox();
  if (!caption) throw new Error('Missing dialog caption');
  await page.mouse.move(caption.x + 8, caption.y + 6);
  await page.mouse.down();
  await page.mouse.move(caption.x + 88, caption.y + 46);
  await page.mouse.up();
  const moved = await dialog.getByRole('heading').boundingBox();
  expect(moved?.x).toBeCloseTo(caption.x + 80, 0);
  await page.setViewportSize({ width: 360, height: 400 });
  await expect.poll(async () => {
    const box = await dialog.boundingBox();
    return box && box.x >= 0 && box.y >= 0 && box.x + box.width <= 360 && box.y + box.height <= 400;
  }).toBe(true);
  await name.press('Escape');
  await expect(dialog).toHaveCount(0);

  await page.setViewportSize({ width: 1440, height: 900 });
  await open();
  await expect(name).not.toHaveValue('Черновик');
  await name.fill('Проверка ввода');
  await name.press('Enter');
  await expect(dialog).toHaveCount(0);
  const properties = page.getByTestId('dialog-new-model-properties');
  await expect(properties.getByRole('textbox', { name: 'Автор' })).toBeFocused();
  await properties.getByRole('button', { name: 'ОК', exact: true }).click();
  await expect(page.getByTestId('bpwin-workbench')).toContainText('Проверка ввода');
});

test('startup remembers visibility and reopens a named local model', async ({ page }) => {
  await page.goto('./');
  const startup = page.getByTestId('startup-dialog');
  await startup.getByLabel('Показывать при запуске').uncheck();
  await startup.getByRole('textbox').fill('Заявки');
  await page.getByTestId('launch-new-model').click();
  await page.getByTestId('startup-model-properties').getByRole('textbox', { name: 'Автор' }).fill('Анна');
  await page.getByTestId('startup-confirm-new-model').click();
  await expect(page.getByTestId('status-validation-btn')).toContainText('Модель корректна');
  await page.goto('./');
  await expect(page.getByRole('button', { name: 'Создать или открыть модель…' })).toBeVisible();
  await page.goto('./?welcome=1');
  await startup.getByLabel('Открыть модель', { exact: true }).check();
  await startup.getByRole('combobox').selectOption({ label: 'Заявки' });
  await page.getByTestId('launch-import-btn').click();
  await expect(page.getByTestId('status-validation-btn')).toContainText('Модель корректна');
  await page.getByTestId('menubar-model').click();
  await page.getByTestId('menu-model-props').click();
  await expect(page.getByTestId('dialog-model-props').locator('input').first()).toHaveValue('Заявки');
});

test('creates a standalone DFD at startup and a standalone IDEF3 through the File menu', async ({ page }) => {
  await page.goto('./');
  const dfdTitle = 'Движение документов';
  const idef3Title = 'Обработка заявок';
  const startup = page.getByTestId('startup-dialog');
  await startup.getByRole('textbox').fill(dfdTitle);
  await startup.getByRole('radio', { name: /DFD/ }).check();
  await page.getByTestId('launch-new-model').click();
  await page.getByTestId('startup-confirm-new-model').click();
  await expect(page.getByTestId('tool-process')).toBeVisible();
  await expect(page.getByTestId('tool-external')).toBeVisible();
  await expect(page.locator('.react-flow__node')).toHaveCount(1);
  await expect(page.getByTestId('bpwin-workbench')).toContainText(dfdTitle);

  await page.getByTestId('menubar-file').click();
  await page.getByTestId('menu-file-new').click();
  const dialog = page.getByTestId('dialog-new-model');
  await dialog.getByLabel('Название модели').fill(idef3Title);
  await dialog.getByRole('radio', { name: /IDEF3/ }).check();
  await dialog.getByRole('button', { name: 'ОК', exact: true }).click();
  await page.getByTestId('dialog-new-model-properties').getByRole('button', { name: 'ОК', exact: true }).click();
  await expect(page.getByTestId('tool-uow')).toBeVisible();
  await expect(page.locator('.react-flow__node')).toHaveCount(1);
  await expect(page.getByTestId('bpwin-workbench')).toContainText(idef3Title);

  await page.getByTestId('menubar-file').click();
  const download = page.waitForEvent('download');
  await page.getByTestId('menu-export-pmxml').click();
  const xmlPath = await (await download).path();
  if (!xmlPath) throw new Error('Missing PMXML download');
  await page.goto('./?welcome=1');
  await startup.getByLabel('Открыть модель', { exact: true }).check();
  await startup.locator('input[type=file]').setInputFiles({
    name: 'model.xml',
    mimeType: 'application/xml',
    buffer: await readFile(xmlPath),
  });
  await expect(page.getByTestId('tool-uow')).toBeVisible();
  await expect(page.getByTestId('bpwin-workbench')).toContainText(idef3Title);
});

test('down arrow supports DFD to IDEF3 to IDEF0 on nested work', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('./editor/?demo=1');
  await page.getByTestId('menubar-file').click();
  await page.getByTestId('menu-file-new').click();
  const dialog = page.getByTestId('dialog-new-model');
  await dialog.getByLabel('Название модели').fill('Декомпозиция процесса');
  await dialog.getByRole('radio', { name: /DFD/ }).check();
  await dialog.getByRole('button', { name: 'ОК', exact: true }).click();
  await page.getByTestId('dialog-new-model-properties').getByRole('button', { name: 'ОК', exact: true }).click();
  for (const [policy, tool] of [['toIdef3', 'uow'], ['icom', 'activity']] as const) {
    await page.getByTestId(/^rf__node-/).filter({ visible: true }).first().click();
    await page.getByTestId('tool-go-child').click();
    await expect(page.getByTestId('dialog-decompose').getByTestId(/^decompose-(?!confirm)/)).toHaveCount(3);
    await page.getByTestId('decompose-' + policy).check();
    await page.getByTestId('decompose-confirm').click();
    await expect(page.getByTestId('tool-' + tool)).toBeVisible();
  }
  expect(errors).toEqual([]);
});

test('opens the local native BPwin reference and saves it without changes', async ({ page }) => {
  const sample = process.env.BP1_GAME_SAMPLE;
  test.skip(!sample, 'Set BP1_GAME_SAMPLE to a local BPwin reference');
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('./?welcome=1');
  await page.getByTestId('startup-dialog').getByLabel('Открыть модель', { exact: true }).check();
  const input = page.getByTestId('startup-import-file');
  await expect(input).toHaveAttribute('accept', /\.bp1/);
  await input.setInputFiles({ name: 'Игра.BP1', mimeType: 'application/octet-stream', buffer: await readFile(sample!) });
  await expect(page.getByTestId('bpwin-workbench')).toContainText('Разработка компьютерной игры');
  await page.getByTestId('menubar-file').click();
  const download = page.waitForEvent('download');
  await page.getByTestId('menu-export-bp1').click();
  const saved = await readFile(await (await download).path());
  expect(saved.equals(await readFile(sample!))).toBe(true);
  expect(errors).toEqual([]);
});
