'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createDemoBpwinProject } from '../../core/engine/factory';
import { exportProjectToBpx, importBpxToProject } from '../../core/generators/bpx';
import {
  exportActivitiesCsv,
  exportArrowsCsv,
  exportDictionaryCsv,
  exportNodeTreeText,
  generateWebPublisherHtml,
  parseActivityCostsCsv,
} from '../../core/generators/bpwin-reports';
import { exportProjectToIdl, importIdlToProject } from '../../core/generators/idl';
import { exportProjectToPmxml, importPmxmlToProject } from '../../core/generators/pmxml';
import { buildDrawingScene } from '../../core/generators/scene';
import { renderSceneToSvg } from '../../core/generators/svg';
import { deriveDisplayCodes } from '../../core/schema/process/display-codes';
import { CATALOG } from '../../i18n/catalog';
import { useWorkbenchRuntime, useWorkbenchSelector } from './WorkbenchContext';

type MenuKey =
  | 'file'
  | 'edit'
  | 'view'
  | 'diagram'
  | 'dictionary'
  | 'model'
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
  isImportIdlBpx?: boolean;
  isImportCostsCsv?: boolean;
}

export function MenuBar() {
  const router = useRouter();
  const rt = useWorkbenchRuntime();
  const { store } = rt;
  const locale = useWorkbenchSelector((s) => s.locale);
  const doc = useWorkbenchSelector((s) => s.doc);
  const activeWindowId = useWorkbenchSelector((s) => s.activeWindowId);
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
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const idlBpxInputRef = useRef<HTMLInputElement | null>(null);
  const costsCsvInputRef = useRef<HTMLInputElement | null>(null);

  const t = CATALOG[locale];
  const model = doc.models[0];
  const activeDiagram = model.diagrams.find((d) => d.id === activeWindowId);
  const page = doc.presentation.pages[activeWindowId];
  const codes = deriveDisplayCodes(model);

  useEffect(() => {
    const onDocClick = (ev: MouseEvent) => {
      if (barRef.current && !barRef.current.contains(ev.target as Node)) {
        setOpenMenu(null);
      }
    };
    window.addEventListener('mousedown', onDocClick);
    return () => window.removeEventListener('mousedown', onDocClick);
  }, []);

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
          label: t.fileMenu.newModel,
          testId: 'menu-file-new',
          onClick: () => store.getState().setActiveDialog({ kind: 'newModel' }),
        },
        {
          label: t.fileMenu.openDemo,
          testId: 'menu-file-demo',
          onClick: () => {
            const demo = createDemoBpwinProject(rt.clock.nowIso(), rt.ids, locale);
            store.getState().replaceProject(demo, null);
          },
        },
        {
          label: t.fileMenu.openJson,
          testId: 'menu-file-import',
          isImportFile: true,
          onClick: () => {},
        },
        {
          label: locale === 'ru' ? 'Импорт IDL / BPX / PMXML…' : 'Import .idl / .bpx / PMXML…',
          testId: 'menu-file-import-idl',
          isImportIdlBpx: true,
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
          dividerBefore: true,
          testId: 'menu-file-save',
          onClick: () => void rt.triggerSaveNow(),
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
          onClick: () => router.push('/'),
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
          label: t.viewMenu.explorer,
          checked: showExplorer,
          onClick: () => store.getState().togglePanel('explorer'),
        },
        {
          label: t.viewMenu.toolbox,
          checked: showToolbox,
          onClick: () => store.getState().togglePanel('toolbox'),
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
      ],
    },
    {
      key: 'help',
      label: t.menus.help,
      items: [
        {
          label: t.helpMenu.about,
          onClick: () => store.getState().setActiveDialog({ kind: 'about' }),
        },
      ],
    },
  ];

  const diagCode = codes.diagramCodes[activeWindowId] ?? '';

  return (
    <div
      ref={barRef}
      className="relative z-50 select-none bg-[#D4D0C8] border-b border-[#808080]"
    >
      {/* Classic Window Titlebar */}
      <div className="bpwin-titlebar-active px-2 py-0.5 flex items-center justify-between text-xs">
        <div className="flex items-center gap-2 font-semibold">
          <span className="inline-block w-3.5 h-3.5 bg-amber-300 border border-white text-[9px] text-slate-900 text-center leading-[12px] font-bold">
            B
          </span>
          <span>
            {t.appName} — [{model.title}] — {diagCode} {activeDiagram?.title ?? ''}
          </span>
        </div>
        <button
          type="button"
          data-testid="lang-toggle"
          onClick={() => store.getState().setLocale(locale === 'ru' ? 'en' : 'ru')}
          className="px-2 py-0.5 text-[11px] font-semibold bg-[#D4D0C8] text-slate-900 border border-white hover:bg-[#ECE9D8]"
        >
          {locale === 'ru' ? 'RU / EN' : 'EN / RU'}
        </button>
      </div>

      {/* 9-Menu Bar */}
      <div className="flex items-center px-1 py-0.5 text-xs">
        {menus.map((m) => (
          <div key={m.key} className="relative">
            <button
              type="button"
              data-testid={`menubar-${m.key}`}
              onClick={() => setOpenMenu((prev) => (prev === m.key ? null : m.key))}
              onMouseEnter={() => {
                if (openMenu && openMenu !== m.key) setOpenMenu(m.key);
              }}
              className={`px-2 py-0.5 border ${
                openMenu === m.key
                  ? 'bg-[#0A246A] text-white border-[#0A246A]'
                  : 'border-transparent hover:border-t-white hover:border-l-white hover:border-r-[#808080] hover:border-b-[#808080]'
              }`}
            >
              {m.label}
            </button>

            {openMenu === m.key && (
              <div className="absolute left-0 top-full bpwin-raised py-1 min-w-[240px] shadow-md z-50">
                {m.items.map((item, idx) => (
                  <div key={`${m.key}-${idx}`}>
                    {item.dividerBefore && (
                      <div className="my-1 border-t border-[#808080] border-b border-b-white" />
                    )}
                    <button
                      type="button"
                      disabled={item.disabled}
                      data-testid={item.testId}
                      onClick={() => {
                        setOpenMenu(null);
                        if (item.isImportFile) {
                          fileInputRef.current?.click();
                        } else if (item.isImportIdlBpx) {
                          idlBpxInputRef.current?.click();
                        } else if (item.isImportCostsCsv) {
                          costsCsvInputRef.current?.click();
                        } else {
                          item.onClick();
                        }
                      }}
                      className={`w-full text-left px-3 py-1 flex items-center justify-between text-xs ${
                        item.disabled
                          ? 'text-[#808080] cursor-not-allowed'
                          : 'hover:bg-[#0A246A] hover:text-white'
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        <span className="w-3 inline-block text-center">
                          {item.checked ? '✓' : ''}
                        </span>
                        <span>{item.label}</span>
                      </span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept=".json,.bpw.json,application/json"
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
        ref={idlBpxInputRef}
        type="file"
        accept=".idl,.bpx,.xml"
        className="hidden"
        onChange={async (ev) => {
          const file = ev.target.files?.[0];
          if (!file) return;
          const text = await file.text();
          const low = file.name.toLowerCase();
          const imported = low.endsWith('.idl')
            ? importIdlToProject(text, rt.ids, rt.clock.nowIso())
            : text.includes('<PMModel') || low.endsWith('.xml')
              ? importPmxmlToProject(text, rt.ids, rt.clock.nowIso()) ??
                importBpxToProject(text, rt.ids, rt.clock.nowIso())
              : importBpxToProject(text, rt.ids, rt.clock.nowIso());
          if (imported) {
            store.getState().replaceProject(imported, null);
          } else {
            store
              .getState()
              .setLastError(
                locale === 'ru'
                  ? 'Не удалось разобрать файл IDL/BPX.'
                  : 'Failed to parse IDL/BPX file.',
              );
          }
          ev.target.value = '';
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
