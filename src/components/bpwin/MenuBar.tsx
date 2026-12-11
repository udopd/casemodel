'use client';

import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import styles from './MenuBar.module.css';
import { DiagramWindowButtons } from './MdiWorkspace';
import { useRouter } from 'next/navigation';
import { createDemoBpwinProject } from '../../core/engine/factory';
import { exportProjectToBp1 } from '../../core/generators/bp1';
import { exportProjectToBpx } from '../../core/generators/bpx';
import {
  exportActivitiesCsv,
  exportArrowsCsv,
  exportDictionaryCsv,
  exportNodeTreeText,
  generateWebPublisherHtml,
  parseActivityCostsCsv,
} from '../../core/generators/bpwin-reports';
import { exportProjectToIdl } from '../../core/generators/idl';
import { exportProjectToPmxml } from '../../core/generators/pmxml';
import { buildDrawingScene } from '../../core/generators/scene';
import { renderSceneToSvg } from '../../core/generators/svg';
import { deriveDisplayCodes } from '../../core/schema/process/display-codes';
import { CATALOG } from '../../i18n/catalog';
import {
  copySelectionToClipboard,
  deleteCurrentSelection,
  duplicateSelectedNodes,
  pasteClipboardNodes,
  selectAllDiagramNodes,
} from './edit-commands';
import { useWorkbenchRuntime, useWorkbenchSelector } from './WorkbenchContext';

type MenuKey =
  | 'file'
  | 'edit'
  | 'view'
  | 'diagram'
  | 'dictionary'
  | 'model'
  | 'modelMart'
  | 'tools'
  | 'window'
  | 'help';

interface MenuItem {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  checked?: boolean;
  dividerBefore?: boolean;
  testId?: string;
  isImportFile?: boolean;
  isImportCostsCsv?: boolean;
}

function commands(bar: HTMLElement) {
  return Array.from(bar.querySelectorAll<HTMLButtonElement>('[role="menu"] button:enabled'));
}

export function MenuBar({
  showStandard,
  showFormatting,
  showModelMart,
  showExtensions,
  onToggleStandard,
  onToggleFormatting,
  onToggleModelMart,
  onToggleExtensions,
}: {
  showStandard: boolean;
  showFormatting: boolean;
  showModelMart: boolean;
  showExtensions: boolean;
  onToggleStandard: () => void;
  onToggleFormatting: () => void;
  onToggleModelMart: () => void;
  onToggleExtensions: () => void;
}) {
  const router = useRouter();
  const rt = useWorkbenchRuntime();
  const { store } = rt;
  const locale = useWorkbenchSelector((s) => s.locale);
  const doc = useWorkbenchSelector((s) => s.doc);
  const activeWindowId = useWorkbenchSelector((s) => s.activeWindowId);
  const windows = useWorkbenchSelector(s => s.openWindows);
  const activeWindow = windows.find(win => win.diagramId === activeWindowId);
  const selection = useWorkbenchSelector((s) => s.selection);
  const showExplorer = useWorkbenchSelector((s) => s.showExplorer);
  const showToolbox = useWorkbenchSelector((s) => s.showToolbox);
  const showInspector = useWorkbenchSelector((s) => s.showInspector);
  const showGrid = useWorkbenchSelector((s) => s.showGrid);
  const snapToGrid = useWorkbenchSelector((s) => s.snapToGrid);
  const showSquiggles = useWorkbenchSelector((s) => s.showSquiggles);
  const showIcomCodes = useWorkbenchSelector((s) => s.showIcomCodes);
  const showCrossingHops = useWorkbenchSelector((s) => s.showCrossingHops);
  const showAbcOverlay = useWorkbenchSelector((s) => s.showAbcOverlay);

  const [openMenu, setOpenMenu] = useState<MenuKey | null>(null);
  const barRef = useRef<HTMLDivElement | null>(null);
  const [tabStop, setTabStop] = useState<MenuKey>('file');
  const pending = useRef<number | null>(null);
  const previous = useRef<HTMLElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const costsCsvInputRef = useRef<HTMLInputElement | null>(null);

  const t = CATALOG[locale];
  const model = doc.models[0];
  const activeDiagram = model.diagrams.find((d) => d.id === activeWindowId);
  const page = doc.presentation.pages[activeWindowId];
  const codes = deriveDisplayCodes(model);

  useLayoutEffect(() => {
    const bar = barRef.current;
    const popup = bar?.querySelector<HTMLElement>('[role="menu"]');
    const trigger = bar?.querySelector<HTMLElement>('[aria-expanded="true"]');
    if (!bar || !popup || !trigger) return;
    const position = () => {
      const { left, bottom } = trigger.getBoundingClientRect();
      popup.style.left = Math.max(0, Math.min(left, window.innerWidth - popup.offsetWidth)) + 'px';
      popup.style.top = bottom + 'px';
      popup.style.maxHeight = Math.max(0, window.innerHeight - bottom) + 'px';
    };
    position();
    if (pending.current !== null) commands(bar).at(pending.current)?.focus();
    pending.current = null;
    const observer = new ResizeObserver(position);
    observer.observe(bar);
    window.addEventListener('resize', position);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', position);
    };
  }, [openMenu]);

  useEffect(() => {
    const close = () => setOpenMenu(null);
    const outside = (event: Event) => {
      if (event.target instanceof Node && !barRef.current?.contains(event.target)) close();
    };
    const activate = (event: KeyboardEvent) => {
      const bar = barRef.current;
      if (!bar || store.getState().activeDialog || event.defaultPrevented) return;
      if ((event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey &&
          event.key.toLowerCase() === 'o' &&
          !(event.target instanceof HTMLElement && event.target.closest('input, textarea, select, [contenteditable="true"]'))) {
        event.preventDefault();
        close();
        fileInputRef.current?.click();
        return;
      }
      if (event.ctrlKey || event.metaKey || event.shiftKey) return;
      const triggers = Array.from(bar.querySelectorAll<HTMLButtonElement>('[aria-haspopup="menu"]'));
      const trigger = event.key === 'F10' ? triggers[0]
        : event.altKey && triggers.find(button => button.dataset.mnemonic === event.key.toLowerCase());
      if (!trigger) return;
      event.preventDefault();
      if (!bar.contains(document.activeElement)) {
        previous.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      } else if (event.key === 'F10') {
        close();
        previous.current?.focus();
        return;
      }
      trigger.focus();
      if (event.key === 'F10') close();
      else if (trigger.getAttribute('aria-expanded') !== 'true') trigger.click();
    };
    window.addEventListener('pointerdown', outside);
    window.addEventListener('focusin', outside);
    window.addEventListener('blur', close);
    window.addEventListener('keydown', activate);
    return () => {
      window.removeEventListener('pointerdown', outside);
      window.removeEventListener('focusin', outside);
      window.removeEventListener('blur', close);
      window.removeEventListener('keydown', activate);
    };
  }, [store]);

  const firstSelectedNodeId = selection?.ids.find((id) =>
    activeDiagram?.nodes.some((n) => n.id === id),
  );
  const firstSelectedRelId = selection?.ids.find((id) =>
    activeDiagram?.relations.some((r) => r.id === id),
  );

  const parentDiagramId = (() => {
    const dec = model.decompositions.find((d) => d.child === activeWindowId);
    if (!dec) return null;
    return (
      model.diagrams.find((d) => d.nodes.some((n) => n.id === dec.parentNode))?.id ?? null
    );
  })();

  const menus: { key: MenuKey; label: string; items: MenuItem[] }[] = [
    {
      key: 'file',
      label: t.menus.file,
      items: [
        {
          label: locale === 'ru' ? 'Создать… (Ctrl+N)' : 'New… (Ctrl+N)',
          testId: 'menu-file-new',
          onClick: () => store.getState().setActiveDialog({ kind: 'newModel' }),
        },
        {
          label: locale === 'ru' ? 'Открыть… (Ctrl+O)' : 'Open… (Ctrl+O)',
          testId: 'menu-file-import',
          isImportFile: true,
          onClick: () => {},
        },
        {
          label: locale === 'ru' ? 'Импорт BP1 / IDL / BPX / PMXML…' : 'Import .bp1 / .idl / .bpx / PMXML…',
          testId: 'menu-file-import-idl',
          isImportFile: true,
          onClick: () => {},
        },
        {
          label: locale === 'ru' ? 'Импорт затрат ABC (CSV)…' : 'Import Activity Costs (.csv)…',
          testId: 'menu-import-costs-csv',
          isImportCostsCsv: true,
          onClick: () => {},
        },
        {
          label: t.fileMenu.saveNow,
          testId: 'menu-file-save',
          onClick: () => void rt.triggerSaveNow(),
        },
        {
          label: locale === 'ru' ? 'Печать… (Ctrl+P)' : 'Print… (Ctrl+P)',
          testId: 'menu-file-print',
          onClick: () => store.getState().setActiveDialog({ kind: 'printPreview' }),
        },
        {
          label: t.fileMenu.openDemo,
          dividerBefore: true,
          testId: 'menu-file-demo',
          onClick: () => {
            const demo = createDemoBpwinProject(rt.clock.nowIso(), rt.ids, locale);
            store.getState().replaceProject(demo, null);
          },
        },
        {
          label: locale === 'ru' ? 'Web Publish (HTML портал, Ctrl+W)' : 'Web Publish (HTML Portal, Ctrl+W)',
          testId: 'menu-web-publish',
          onClick: () =>
            rt.downloader.download({
              bytes: new TextEncoder().encode(generateWebPublisherHtml(doc, [], locale)),
              filename: `${(model.title || 'model').replace(/\s+/g, '_')}_web_publisher.html`,
              mimeType: 'application/json',
            }),
        },
        {
          label: t.fileMenu.exportJson,
          dividerBefore: true,
          testId: 'menu-export-json',
          onClick: () => void rt.triggerExport({ format: 'json', scope: { kind: 'project' } }),
        },
        {
          label: locale === 'ru' ? 'Экспорт BPwin 4.1 (.bp1)' : 'Export BPwin 4.1 (.bp1)',
          testId: 'menu-export-bp1',
          onClick: () =>
            rt.downloader.download({
              bytes: exportProjectToBp1(doc),
              filename: `${(model.title || 'model').replace(/\s+/g, '_')}.bp1`,
              mimeType: 'application/octet-stream',
            }),
        },
        {
          label: locale === 'ru' ? 'Экспорт PMXML (.xml)' : 'Export PMXML (.xml)',
          testId: 'menu-export-pmxml',
          onClick: () =>
            rt.downloader.download({
              bytes: new TextEncoder().encode(exportProjectToPmxml(doc)),
              filename: `${(model.title || 'model').replace(/\s+/g, '_')}_pmxml.xml`,
              mimeType: 'application/json',
            }),
        },
        {
          label: locale === 'ru' ? 'Экспорт FIPS 183 IDL (.idl)' : 'Export FIPS 183 IDL (.idl)',
          disabled: model.diagrams.find((diagram) => diagram.id === model.root)?.notation !== 'IDEF0',
          testId: 'menu-export-idl',
          onClick: () =>
            rt.downloader.download({
              bytes: new TextEncoder().encode(exportProjectToIdl(doc)),
              filename: `${(model.title || 'model').replace(/\s+/g, '_')}.idl`,
              mimeType: 'application/json',
            }),
        },
        {
          label: locale === 'ru' ? 'Экспорт BPX XML (.bpx)' : 'Export BPX XML (.bpx)',
          testId: 'menu-export-bpx',
          onClick: () =>
            rt.downloader.download({
              bytes: new TextEncoder().encode(exportProjectToBpx(doc)),
              filename: `${(model.title || 'model').replace(/\s+/g, '_')}.bpx`,
              mimeType: 'application/json',
            }),
        },
        {
          label: locale === 'ru' ? 'Экспорт CSV: Работы / Стрелки / Словарь' : 'Export CSV: Activities / Arrows / Dict',
          testId: 'menu-export-csv-bundle',
          onClick: () => {
            const base = (model.title || 'model').replace(/\s+/g, '_');
            rt.downloader.download({
              bytes: new TextEncoder().encode(exportActivitiesCsv(doc)),
              filename: `${base}_activities.csv`,
              mimeType: 'application/json',
            });
            rt.downloader.download({
              bytes: new TextEncoder().encode(exportArrowsCsv(doc)),
              filename: `${base}_arrows.csv`,
              mimeType: 'application/json',
            });
            rt.downloader.download({
              bytes: new TextEncoder().encode(exportDictionaryCsv(doc)),
              filename: `${base}_dictionary.csv`,
              mimeType: 'application/json',
            });
            rt.downloader.download({
              bytes: new TextEncoder().encode(exportNodeTreeText(doc)),
              filename: `${base}_nodetree.txt`,
              mimeType: 'application/json',
            });
          },
        },
        {
          label: t.fileMenu.exportSvg,
          testId: 'menu-export-svg',
          onClick: () =>
            void rt.triggerExport({
              format: 'svg',
              scope: { kind: 'diagram', diagramId: activeWindowId },
            }),
        },
        {
          label: t.fileMenu.exportPng,
          testId: 'menu-export-png',
          onClick: () =>
            void rt.triggerExport({
              format: 'png',
              scope: { kind: 'diagram', diagramId: activeWindowId },
            }),
        },
        {
          label: t.fileMenu.exportPdf,
          testId: 'menu-export-pdf',
          onClick: () =>
            void rt.triggerExport({
              format: 'pdf',
              scope: { kind: 'model', modelId: model.id },
            }),
        },
        {
          label: locale === 'ru' ? 'Предпросмотр печати (Print Preview)…' : 'Print Preview…',
          dividerBefore: true,
          testId: 'menu-print-preview',
          onClick: () => store.getState().setActiveDialog({ kind: 'printPreview' }),
        },
        {
          label: t.fileMenu.home,
          dividerBefore: true,
          onClick: () => router.push('/?welcome=1'),
        },
      ],
    },
    {
      key: 'edit',
      label: t.menus.edit,
      items: [
        {
          label: t.editMenu.undo,
          onClick: () => store.getState().undoDoc(),
        },
        {
          label: t.editMenu.redo,
          onClick: () => store.getState().redoDoc(),
        },
        {
          label: locale === 'ru' ? 'Вырезать (Ctrl+X)' : 'Cut (Ctrl+X)',
          dividerBefore: true,
          disabled: !selection || selection.ids.length === 0,
          onClick: () => {
            const st = store.getState();
            if (copySelectionToClipboard(st) > 0) deleteCurrentSelection(st);
          },
        },
        {
          label: t.editMenu.copy,
          disabled: !selection || selection.ids.length === 0,
          onClick: () => {
            copySelectionToClipboard(store.getState());
          },
        },
        {
          label: t.editMenu.paste,
          onClick: () => {
            pasteClipboardNodes(store.getState(), rt.ids);
          },
        },
        {
          label: locale === 'ru' ? 'Дублировать (Ctrl+D)' : 'Duplicate (Ctrl+D)',
          disabled: !selection || selection.ids.length === 0,
          onClick: () => {
            duplicateSelectedNodes(store.getState(), rt.ids);
          },
        },
        {
          label: locale === 'ru' ? 'Выделить всё (Ctrl+A)' : 'Select All (Ctrl+A)',
          onClick: () => {
            selectAllDiagramNodes(store.getState());
          },
        },
        {
          label: t.editMenu.deleteSel,
          disabled: !selection || selection.ids.length === 0,
          onClick: () => {
            deleteCurrentSelection(store.getState());
          },
        },
        {
          label: locale === 'ru' ? 'Копировать рисунок (Copy Picture)' : 'Copy Picture (SVG)',
          dividerBefore: true,
          onClick: () => {
            const svg = renderSceneToSvg(buildDrawingScene(doc, activeWindowId));
            void navigator.clipboard?.writeText(svg).catch(() => {});
          },
        },
        {
          label: locale === 'ru' ? 'Перейти к диаграмме…' : 'Go To Diagram…',
          testId: 'menu-edit-goto-diagram',
          onClick: () => store.getState().setActiveDialog({ kind: 'goToDiagram' }),
        },
        {
          label: t.editMenu.properties,
          dividerBefore: true,
          disabled: !firstSelectedNodeId && !firstSelectedRelId,
          onClick: () => {
            if (firstSelectedNodeId) {
              store.getState().setActiveDialog({
                kind: 'nodeProps',
                diagramId: activeWindowId,
                nodeId: firstSelectedNodeId as never,
              });
            } else if (firstSelectedRelId) {
              store.getState().setActiveDialog({
                kind: 'relationProps',
                diagramId: activeWindowId,
                relationId: firstSelectedRelId as never,
              });
            }
          },
        },
      ],
    },
    {
      key: 'view',
      label: t.menus.view,
      items: [
        {
          label: locale === 'ru' ? 'Стандартная панель инструментов' : 'Standard Toolbar',
          checked: showStandard,
          onClick: onToggleStandard,
        },
        {
          label: t.viewMenu.toolbox,
          checked: showToolbox,
          onClick: () => store.getState().togglePanel('toolbox'),
        },
        {
          label: locale === 'ru' ? 'Панель ModelMart' : 'ModelMart Toolbar',
          checked: showModelMart,
          onClick: onToggleModelMart,
        },
        {
          label: t.viewMenu.explorer,
          checked: showExplorer,
          onClick: () => store.getState().togglePanel('explorer'),
        },
        {
          label: locale === 'ru' ? 'Панель форматирования' : 'Formatting Toolbar',
          checked: showFormatting,
          onClick: onToggleFormatting,
        },
        {
          label: locale === 'ru' ? 'Дополнительные инструменты' : 'Additional Tools',
          checked: showExtensions,
          testId: 'menu-view-tool-extensions',
          onClick: onToggleExtensions,
        },
        {
          label: t.viewMenu.inspector,
          checked: showInspector,
          onClick: () => store.getState().togglePanel('inspector'),
        },
        {
          label: t.viewMenu.grid,
          dividerBefore: true,
          checked: showGrid,
          onClick: () => store.getState().togglePanel('grid'),
        },
        {
          label: t.viewMenu.snapToGrid,
          checked: snapToGrid,
          onClick: () => store.getState().togglePanel('snap'),
        },
        {
          label: t.viewMenu.squiggles,
          checked: showSquiggles,
          onClick: () => store.getState().togglePanel('squiggles'),
        },
        {
          label: t.viewMenu.icomCodes,
          checked: showIcomCodes,
          onClick: () => store.getState().togglePanel('icomCodes'),
        },
        {
          label: locale === 'ru' ? 'Перепрыгивания пересечений (Bridge Hops)' : 'Crossing Bridge Hops',
          checked: showCrossingHops,
          onClick: () => store.getState().togglePanel('crossingHops'),
        },
        {
          label: locale === 'ru' ? 'Показать стоимость ABC на блоках' : 'Show ABC Cost Badges',
          checked: showAbcOverlay,
          onClick: () => store.getState().togglePanel('abcOverlay'),
        },
        {
          label: t.viewMenu.kitFrame,
          checked: page?.showFrame ?? true,
          onClick: () =>
            store.getState().dispatchCommand({
              kind: 'updateDiagram',
              diagram: activeWindowId,
              patch: { showFrame: !(page?.showFrame ?? true) },
            }),
        },
        {
          label: t.viewMenu.zoomDialog,
          dividerBefore: true,
          onClick: () => store.getState().setActiveDialog({ kind: 'zoom' }),
        },
      ],
    },
    {
      key: 'diagram',
      label: t.menus.diagram,
      items: [
        {
          label: t.diagramMenu.decompose,
          disabled: !firstSelectedNodeId,
          testId: 'menu-diagram-decompose',
          onClick: () => {
            if (firstSelectedNodeId) {
              store.getState().setActiveDialog({
                kind: 'decompose',
                nodeId: firstSelectedNodeId as never,
              });
            }
          },
        },
        {
          label: t.diagramMenu.goUp,
          disabled: !parentDiagramId,
          onClick: () => {
            if (parentDiagramId) store.getState().openDiagramWindow(parentDiagramId);
          },
        },
        {
          label: t.diagramMenu.goToActivity,
          testId: 'menu-diagram-goto',
          onClick: () => store.getState().setActiveDialog({ kind: 'goToActivity' }),
        },
        {
          label: t.diagramMenu.addFeo,
          dividerBefore: true,
          testId: 'menu-diagram-feo',
          onClick: () =>
            store.getState().setActiveDialog({
              kind: 'createFeo',
              sourceDiagramId: activeWindowId,
            }),
        },
        {
          label: t.diagramMenu.addNodeTree,
          testId: 'menu-diagram-nodetree',
          onClick: () => store.getState().setActiveDialog({ kind: 'createNodeTree' }),
        },
        {
          label: locale === 'ru' ? 'Создать оргструктуру (Organization Chart)…' : 'Add Organization Chart…',
          testId: 'menu-diagram-orgchart',
          onClick: () => store.getState().setActiveDialog({ kind: 'addOrgChart' }),
        },
        {
          label: locale === 'ru' ? 'Диспетчер диаграмм (Diagram Manager)…' : 'Diagram Manager…',
          testId: 'menu-diagram-manager',
          onClick: () => store.getState().setActiveDialog({ kind: 'diagramManager' }),
        },
        {
          label: locale === 'ru' ? 'Добавить текстовую диаграмму (Text-Only)…' : 'Add Text-Only Diagram…',
          testId: 'menu-diagram-textonly',
          onClick: () => store.getState().setActiveDialog({ kind: 'addTextOnly' }),
        },
        {
          label: locale === 'ru' ? 'Дорожки и роли (Swim Lanes)…' : 'Swim Lanes & Roles…',
          dividerBefore: true,
          testId: 'menu-diagram-swimlanes',
          onClick: () => store.getState().setActiveDialog({ kind: 'rolesSwimLanes' }),
        },
        {
          label:
            activeDiagram?.dfdStyle === 'yourdon'
              ? locale === 'ru'
                ? 'Стиль DFD: Gane & Sarson'
                : 'DFD Style: Gane & Sarson'
              : locale === 'ru'
                ? 'Стиль DFD: Yourdon / DeMarco'
                : 'DFD Style: Yourdon / DeMarco',
          disabled: activeDiagram?.notation !== 'DFD',
          testId: 'menu-diagram-dfd-style',
          onClick: () =>
            store.getState().dispatchCommand({
              kind: 'setDfdStyle',
              diagram: activeWindowId,
              style: activeDiagram?.dfdStyle === 'yourdon' ? 'ganeSarson' : 'yourdon',
            }),
        },
        {
          label: t.diagramMenu.autoLayout,
          dividerBefore: true,
          onClick: () => void rt.triggerAutoLayout(activeWindowId),
        },
        {
          label: t.diagramMenu.resolveBorders,
          onClick: () =>
            store.getState().setActiveDialog({
              kind: 'borderResolve',
              diagramId: activeWindowId,
            }),
        },
        {
          label: t.diagramMenu.diagramProps,
          dividerBefore: true,
          onClick: () =>
            store.getState().setActiveDialog({
              kind: 'diagramProps',
              diagramId: activeWindowId,
            }),
        },
      ],
    },
    {
      key: 'dictionary',
      label: t.menus.dictionary,
      items: [
        {
          label: t.dictionaryMenu.arrowDict,
          testId: 'menu-dict-flow',
          onClick: () => store.getState().setActiveDialog({ kind: 'dictionary', tab: 'flow' }),
        },
        {
          label: t.dictionaryMenu.externalDict,
          onClick: () =>
            store.getState().setActiveDialog({ kind: 'dictionary', tab: 'external' }),
        },
        {
          label: t.dictionaryMenu.storeDict,
          onClick: () => store.getState().setActiveDialog({ kind: 'dictionary', tab: 'store' }),
        },
        {
          label: locale === 'ru' ? 'Центры затрат (ABC)…' : 'Cost Centers (ABC)…',
          dividerBefore: true,
          testId: 'menu-dict-abc',
          onClick: () => store.getState().setActiveDialog({ kind: 'abcCosting' }),
        },
        {
          label: locale === 'ru' ? 'Роли и подразделения…' : 'Role Dictionary…',
          testId: 'menu-dict-roles',
          onClick: () => store.getState().setActiveDialog({ kind: 'rolesSwimLanes' }),
        },
        {
          label: locale === 'ru' ? 'Пользовательские свойства (UDP)…' : 'UDP Definitions…',
          testId: 'menu-dict-udp',
          onClick: () => store.getState().setActiveDialog({ kind: 'udpEditor' }),
        },
        {
          label: locale === 'ru' ? 'Сущности и атрибуты (Entity/Attribute)…' : 'Entities & Attributes…',
          testId: 'menu-dict-entities',
          onClick: () => store.getState().setActiveDialog({ kind: 'entityEditor', tab: 'entities' }),
        },
        {
          label: locale === 'ru' ? 'Ресурсы модели…' : 'Resources Dictionary…',
          testId: 'menu-dict-resources',
          onClick: () => store.getState().setActiveDialog({ kind: 'entityEditor', tab: 'resources' }),
        },
      ],
    },
    {
      key: 'model',
      label: t.menus.model,
      items: [
        {
          label: t.modelMenu.modelProps,
          testId: 'menu-model-props',
          onClick: () => store.getState().setActiveDialog({ kind: 'modelProps' }),
        },
        {
          label: t.modelMenu.checkModel,
          onClick: () => void rt.triggerCheckModel(),
        },
        {
          label: locale === 'ru' ? 'Разделение / слияние моделей (Split / Merge)…' : 'Split / Merge Model…',
          dividerBefore: true,
          testId: 'menu-model-splitmerge',
          onClick: () => store.getState().setActiveDialog({ kind: 'splitMerge' }),
        },
        {
          label: t.modelMenu.frameRu,
          dividerBefore: true,
          checked: (page?.frameTemplate ?? 'kit-ru') === 'kit-ru',
          onClick: () =>
            store.getState().dispatchCommand({
              kind: 'updateDiagram',
              diagram: activeWindowId,
              patch: { frameTemplate: 'kit-ru' },
            }),
        },
        {
          label: t.modelMenu.frameEn,
          checked: (page?.frameTemplate ?? 'kit-ru') === 'kit-en',
          onClick: () =>
            store.getState().dispatchCommand({
              kind: 'updateDiagram',
              diagram: activeWindowId,
              patch: { frameTemplate: 'kit-en' },
            }),
        },
      ],
    },
    {
      key: 'modelMart',
      label: 'ModelMart',
      items: [
        {
          label: locale === 'ru' ? 'Подключение…' : 'Connection…',
          testId: 'menu-modelmart-connection',
          onClick: () => store.getState().setActiveDialog({ kind: 'modelMart' }),
        },
      ],
    },
    {
      key: 'tools',
      label: t.menus.tools,
      items: [
        {
          label: locale === 'ru' ? 'Конструктор отчётов (RTB)…' : 'Report Template Builder (RTB)…',
          testId: 'menu-tools-rtb',
          onClick: () => store.getState().setActiveDialog({ kind: 'rtb' }),
        },
        {
          label: locale === 'ru' ? 'Стандартные отчёты (7 видов) & Web Publish…' : 'Standard Reports (7) & Web Publish…',
          testId: 'menu-tools-reports',
          onClick: () => store.getState().setActiveDialog({ kind: 'standardReports' }),
        },
        {
          label: locale === 'ru' ? 'Визуальное сравнение моделей…' : 'Visual Diagram Compare…',
          testId: 'menu-tools-compare',
          onClick: () => store.getState().setActiveDialog({ kind: 'visualCompare' }),
        },
        {
          label: locale === 'ru' ? 'Проверка орфографии (F7)…' : 'Spelling Checker (F7)…',
          dividerBefore: true,
          testId: 'menu-tools-spelling',
          onClick: () => store.getState().setActiveDialog({ kind: 'spelling' }),
        },
        {
          label: locale === 'ru' ? 'Настройки BPwin (Preferences)…' : 'Preferences & Display Options…',
          testId: 'menu-tools-preferences',
          onClick: () => store.getState().setActiveDialog({ kind: 'preferences' }),
        },
        {
          label: t.toolsMenu.toggleLang,
          dividerBefore: true,
          onClick: () => store.getState().setLocale(locale === 'ru' ? 'en' : 'ru'),
        },
        {
          label: t.toolsMenu.recoverStorage,
          onClick: () => void rt.triggerRecover(),
        },
      ],
    },
    {
      key: 'window',
      label: t.menus.window,
      items: [
        {
          label: t.windowMenu.cascade,
          testId: 'menu-window-cascade',
          onClick: () => store.getState().arrangeWindows('cascade'),
        },
        {
          label: t.windowMenu.tileH,
          testId: 'menu-window-tileH',
          onClick: () => store.getState().arrangeWindows('tileH'),
        },
        {
          label: t.windowMenu.tileV,
          testId: 'menu-window-tileV',
          onClick: () => store.getState().arrangeWindows('tileV'),
        },
        {
          label: t.windowMenu.maximizeAll,
          dividerBefore: true,
          onClick: () => store.getState().arrangeWindows('maximize'),
        },
        ...windows.map((win, index) => ({
          label: `${index + 1}  ${codes.diagramCodes[win.diagramId] ?? ''} ${model.diagrams.find(d => d.id === win.diagramId)?.title ?? ''}`,
          dividerBefore: index === 0,
          checked: win.diagramId === activeWindowId && !win.minimized,
          testId: `menu-window-select-${win.diagramId}`,
          onClick: () => store.getState().focusWindow(win.diagramId),
        })),
      ],
    },
    {
      key: 'help',
      label: t.menus.help,
      items: [
        {
          label: locale === 'ru' ? 'Горячие клавиши… (Shift+?)' : 'Keyboard Shortcuts… (Shift+?)',
          testId: 'menu-help-shortcuts',
          onClick: () => store.getState().setActiveDialog({ kind: 'shortcuts' }),
        },
        {
          label: t.helpMenu.about,
          dividerBefore: true,
          onClick: () => store.getState().setActiveDialog({ kind: 'about' }),
        },
      ],
    },
  ];

  function navigate(event: ReactKeyboardEvent<HTMLDivElement>) {
    const bar = event.currentTarget;
    const triggers = Array.from(bar.querySelectorAll<HTMLButtonElement>('[aria-haspopup="menu"]'));
    const index = menus.findIndex(menu => menu.key === (openMenu ?? tabStop));
    const trigger = triggers[index];
    if (!trigger) return;
    const items = commands(bar);
    const current = items.findIndex(item => item === event.target);
    const key = event.key;
    if (key === 'Tab') {
      trigger.focus();
      setOpenMenu(null);
      return;
    }
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (key === 'Escape') {
      if (openMenu) trigger.focus();
      else previous.current?.focus();
      setOpenMenu(null);
    } else if (key === 'ArrowLeft' || key === 'ArrowRight') {
      const next = (index + (key === 'ArrowLeft' ? -1 : 1) + menus.length) % menus.length;
      triggers[next]?.focus();
      if (openMenu) setOpenMenu(menus[next]?.key ?? null);
    } else if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(key) ||
               (current < 0 && (key === 'Enter' || key === ' '))) {
      const last = key === 'End' || key === 'ArrowUp';
      if (!openMenu) {
        pending.current = last ? -1 : 0;
        setOpenMenu(tabStop);
      } else if (current < 0 || key === 'Home' || key === 'End') {
        items.at(last ? -1 : 0)?.focus();
      } else {
        items[(current + (last ? -1 : 1) + items.length) % items.length]?.focus();
      }
    } else if (key.length === 1 && key !== ' ') {
      const letter = key.toLowerCase();
      if (openMenu) {
        [...items.slice(current + 1), ...items.slice(0, current + 1)]
          .find(item => item.dataset.label?.toLowerCase().startsWith(letter))?.focus();
      } else {
        triggers.find(button => button.dataset.mnemonic === letter)?.click();
      }
    } else return;
    event.preventDefault();
    event.stopPropagation();
  }

  const diagCode = codes.diagramCodes[activeWindowId] ?? '';

  return (
    <div
      className="relative z-50 shrink-0 select-none"
    >
      <div className="workspace-heading">
        <div className="flex min-w-0 items-center gap-1">
          <span className={styles.appIcon} aria-hidden="true" />
          <span className="shrink-0">Computer Associates BPwin</span>
          {activeDiagram && (
            <span className="truncate">[({diagCode}) {model.title}]</span>
          )}
        </div>
        <button
          type="button"
          data-testid="lang-toggle"
          onClick={() => store.getState().setLocale(locale === 'ru' ? 'en' : 'ru')}
          className="workspace-language"
        >
          {locale === 'ru' ? 'RU / EN' : 'EN / RU'}
        </button>
      </div>

      <div className={styles.menuBand}>
      {activeWindow?.maximized && !activeWindow.minimized && (
        <span className={styles.documentIcon} aria-hidden="true" />
      )}
      <div ref={barRef} role="menubar" aria-label={locale === 'ru' ? 'Главное меню' : 'Main menu'}
        className={`${styles.bar} flex-1 min-w-0`} onKeyDown={navigate}>
        {menus.map(m => {
          const mark = m.key === 'dictionary' ? 1 : 0;
          const expanded = openMenu === m.key;
          return (
            <div key={m.key} role="none">
              <button type="button" role="menuitem" aria-haspopup="menu" aria-expanded={expanded}
                data-mnemonic={m.label.charAt(mark).toLowerCase()} tabIndex={tabStop === m.key ? 0 : -1}
                className={styles.trigger} data-testid={`menubar-${m.key}`}
                onFocus={() => setTabStop(m.key)}
                onClick={event => {
                  event.currentTarget.focus();
                  setOpenMenu(expanded ? null : m.key);
                }}
                onPointerEnter={event => {
                  if (event.pointerType === 'mouse' && openMenu && !expanded) {
                    event.currentTarget.focus();
                    setOpenMenu(m.key);
                  }
                }}>
                {m.label.slice(0, mark)}<u>{m.label[mark]}</u>{m.label.slice(mark + 1)}
              </button>
              {expanded && (
                <div role="menu" aria-label={m.label} className={styles.popup}>
                  {m.items.map((item, idx) => {
                    const shortcut = item.label.match(/ \((Ctrl\+(?:Shift\+)?[A-Z0-9+\-']|Shift\+[?0-9]|Alt\+Enter|Del|F\d+)\)/);
                    return (
                      <div key={idx} role="none">
                        {item.dividerBefore && <div role="separator" className={styles.separator} />}
                        <button type="button" tabIndex={-1} disabled={item.disabled}
                          role={item.checked === undefined ? 'menuitem' : 'menuitemcheckbox'}
                          aria-checked={item.checked} data-testid={item.testId} data-label={item.label}
                          className={styles.command}
                          onPointerEnter={event => {
                            if (event.pointerType === 'mouse') event.currentTarget.focus({ preventScroll: true });
                          }}
                          onClick={() => {
                            barRef.current?.querySelector<HTMLButtonElement>('[aria-expanded="true"]')?.focus();
                            setOpenMenu(null);
                            if (item.isImportFile) fileInputRef.current?.click();
                            else if (item.isImportCostsCsv) costsCsvInputRef.current?.click();
                            else item.onClick();
                          }}>
                          <span aria-hidden="true">{item.checked ? '✓' : ''}</span>
                          <span>{shortcut ? item.label.replace(shortcut[0], '') : item.label}</span>
                          {shortcut && <span>{shortcut[1]}</span>}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>

        {activeWindow?.maximized && !activeWindow.minimized && (
          <DiagramWindowButtons diagramId={activeWindowId} maximized />
        )}
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept=".json,.bpw.json,.bp1,.idl,.bpx,.xml"
        className="hidden"
        onChange={(ev) => {
          const file = ev.target.files?.[0];
          if (file) {
            void rt.triggerImportFile(file);
            ev.target.value = '';
          }
        }}
      />
      <input
        ref={costsCsvInputRef}
        type="file"
        accept=".csv,text/csv"
        className="hidden"
        onChange={async (ev) => {
          const file = ev.target.files?.[0];
          if (!file) return;
          const text = await file.text();
          const updates = parseActivityCostsCsv(text, model);
          if (updates.length > 0) {
            store.getState().dispatchCommand({ kind: 'importActivityCostsCsv', updates });
          }
          ev.target.value = '';
        }}
      />
    </div>
  );
}
