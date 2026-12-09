import type { Locale } from '../../core/schema/common/primitives';
import type { Notation } from '../../core/schema/process/diagram';
import { CATALOG } from '../../i18n/catalog';
import type { CanvasTool } from '../../store/workbench-store';

export const TOOL_SHORTCUTS: Partial<Record<CanvasTool, string>> = {
  select: 'V',
  activity: 'R',
  process: 'R',
  uow: 'R',
  objectState: 'R',
  orgUnit: 'R',
  arrow: 'A',
  dataFlow: 'A',
  precedence: 'A',
  stateTransition: 'A',
  orgLink: 'A',
  note: 'T',
  squiggle: 'S',
  external: 'E',
  store: 'D',
  junction: 'J',
  referent: 'F',
  tunnel: 'U',
  borderArrow: 'I',
  objectFlow: 'O',
  dataFlowBidirectional: 'O',
  relational: 'K',
};

export const ZOOM_STEPS = [25, 50, 75, 100, 125, 150, 175, 200] as const;

export function stepZoomPercent(current: number, direction: 1 | -1): number {
  if (direction === 1) {
    for (const step of ZOOM_STEPS) {
      if (step > current) return step;
    }
    return ZOOM_STEPS[ZOOM_STEPS.length - 1] ?? 200;
  }
  for (let i = ZOOM_STEPS.length - 1; i >= 0; i -= 1) {
    if (ZOOM_STEPS[i]! < current) return ZOOM_STEPS[i]!;
  }
  return ZOOM_STEPS[0];
}

export function formatToolTitle(label: string, tool: CanvasTool): string {
  const key = TOOL_SHORTCUTS[tool];
  return key ? `${label} (${key})` : label;
}

export function resolveToolForKeyCode(code: string, notation: Notation): CanvasTool | null {
  if (code === 'KeyV') return 'select';
  if (notation === 'NODE_TREE' || notation === 'TEXT_ONLY') return null;

  if (notation === 'IDEF0' || notation === 'FEO') {
    switch (code) {
      case 'KeyR':
        return 'activity';
      case 'KeyA':
      case 'KeyL':
        return 'arrow';
      case 'KeyS':
        return 'squiggle';
      case 'KeyT':
        return 'note';
      case 'KeyU':
        return 'tunnel';
      case 'KeyI':
        return 'borderArrow';
      default:
        return null;
    }
  }

  if (notation === 'DFD') {
    switch (code) {
      case 'KeyR':
        return 'process';
      case 'KeyA':
      case 'KeyL':
        return 'dataFlow';
      case 'KeyS':
        return 'squiggle';
      case 'KeyE':
        return 'external';
      case 'KeyD':
        return 'store';
      case 'KeyT':
        return 'note';
      case 'KeyO':
        return 'dataFlowBidirectional';
      case 'KeyU':
        return 'tunnel';
      case 'KeyI':
        return 'borderArrow';
      default:
        return null;
    }
  }

  if (notation === 'IDEF3') {
    switch (code) {
      case 'KeyR':
        return 'uow';
      case 'KeyA':
      case 'KeyL':
        return 'precedence';
      case 'KeyS':
        return 'squiggle';
      case 'KeyF':
        return 'referent';
      case 'KeyJ':
        return 'junction';
      case 'KeyT':
        return 'note';
      case 'KeyO':
        return 'objectFlow';
      case 'KeyK':
        return 'relational';
      default:
        return null;
    }
  }

  if (notation === 'IDEF3_OSTN') {
    switch (code) {
      case 'KeyR':
        return 'objectState';
      case 'KeyJ':
        return 'junction';
      case 'KeyF':
        return 'referent';
      case 'KeyA':
      case 'KeyL':
        return 'stateTransition';
      case 'KeyK':
        return 'relational';
      case 'KeyS':
        return 'squiggle';
      case 'KeyT':
        return 'note';
      default:
        return null;
    }
  }

  if (notation === 'ORG_CHART') {
    switch (code) {
      case 'KeyR':
        return 'orgUnit';
      case 'KeyA':
      case 'KeyL':
        return 'orgLink';
      case 'KeyT':
        return 'note';
      default:
        return null;
    }
  }

  return null;
}

export function getToolDisplayLabel(tool: CanvasTool, locale: Locale): string {
  const t = CATALOG[locale].toolbox;
  switch (tool) {
    case 'select':
      return t.select;
    case 'activity':
      return t.activity;
    case 'arrow':
      return t.arrow;
    case 'borderArrow':
      return t.borderArrow;
    case 'tunnel':
      return t.tunnel;
    case 'squiggle':
      return t.squiggle;
    case 'branch':
      return t.branch;
    case 'join':
      return t.join;
    case 'note':
      return t.note;
    case 'process':
      return t.process;
    case 'external':
      return t.external;
    case 'store':
      return t.store;
    case 'dataFlow':
      return t.dataFlow;
    case 'dataFlowBidirectional':
      return t.dataFlowBidirectional;
    case 'uow':
      return t.uow;
    case 'junction':
      return t.junction;
    case 'referent':
      return t.referent;
    case 'objectState':
      return t.objectState;
    case 'precedence':
      return t.precedence;
    case 'relational':
      return t.relational;
    case 'objectFlow':
      return t.objectFlow;
    case 'stateTransition':
      return t.stateTransition;
    case 'orgUnit':
      return locale === 'ru' ? 'Подразделение' : 'Org Unit';
    case 'orgLink':
      return locale === 'ru' ? 'Подчинение' : 'Org Link';
  }
}

export interface ShortcutEntry {
  keys: string;
  ru: string;
  en: string;
}

export interface ShortcutGroup {
  id: string;
  titleRu: string;
  titleEn: string;
  items: readonly ShortcutEntry[];
}

export const SHORTCUT_GROUPS: readonly ShortcutGroup[] = [
  {
    id: 'tools',
    titleRu: 'Инструменты (работают на любой раскладке)',
    titleEn: 'Tools (Layout-Independent)',
    items: [
      { keys: 'V', ru: 'Режим выбора / перемещения', en: 'Select / Move tool' },
      { keys: 'R', ru: 'Работа / Процесс / UOW / Состояние / Подразделение', en: 'Activity / Process / UOW / State / Org Unit' },
      { keys: 'A / L', ru: 'Стрелка / Поток / Связь', en: 'Arrow / Flow / Link' },
      { keys: 'T', ru: 'Текст / Заметка', en: 'Text / Note' },
      { keys: 'S', ru: 'Волнистая выноска (Squiggle)', en: 'Squiggle tool' },
      { keys: 'E / D', ru: 'Внешняя ссылка / Хранилище (DFD)', en: 'External Reference / Data Store (DFD)' },
      { keys: 'J / F', ru: 'Перекрёсток / Референт (IDEF3)', en: 'Junction / Referent (IDEF3)' },
      { keys: 'I / U', ru: 'Граничная стрелка / Туннель', en: 'Border Arrow / Tunnel' },
      { keys: 'O / K', ru: 'Двунаправленный/объектный поток / Реляционная связь', en: 'Bidirectional/Object Flow / Relational Link' },
      { keys: 'Esc', ru: 'Отмена рисования, сброс выделения, возврат в Выбор', en: 'Cancel drawing, clear selection, return to Select' },
    ],
  },
  {
    id: 'edit',
    titleRu: 'Правка и история',
    titleEn: 'Edit & History',
    items: [
      { keys: 'Ctrl+Z', ru: 'Отменить последнее действие', en: 'Undo last action' },
      { keys: 'Ctrl+Shift+Z / Ctrl+Y', ru: 'Повторить отменённое действие', en: 'Redo undone action' },
      { keys: 'Ctrl+C / Ctrl+X / Ctrl+V', ru: 'Копировать / Вырезать / Вставить узлы', en: 'Copy / Cut / Paste nodes' },
      { keys: 'Ctrl+D', ru: 'Дублировать выделенные узлы', en: 'Duplicate selected nodes' },
      { keys: 'Ctrl+A', ru: 'Выделить все узлы на диаграмме', en: 'Select all nodes on diagram' },
      { keys: 'F2', ru: 'Переименовать выделенный узел на месте', en: 'Inline rename selected node' },
      { keys: 'Alt+Enter', ru: 'Открыть свойства выделенного объекта', en: 'Open properties of selected object' },
      { keys: 'Del / Backspace', ru: 'Удалить выделенные объекты', en: 'Delete selected objects' },
    ],
  },
  {
    id: 'canvas',
    titleRu: 'Холст и навигация',
    titleEn: 'Canvas & Navigation',
    items: [
      { keys: 'Space + Drag', ru: 'Панорамирование холста (инструмент «Рука»)', en: 'Pan canvas (Hand tool hold)' },
      { keys: 'Shift + Drag', ru: 'Рамочное выделение нескольких узлов', en: 'Marquee box selection' },
      { keys: 'Arrows / Shift+Arrows', ru: 'Сдвиг выделенных узлов (мелкий / крупный шаг)', en: 'Nudge selected nodes (fine / coarse)' },
      { keys: 'Ctrl++ / Ctrl+-', ru: 'Увеличить / Уменьшить масштаб', en: 'Zoom in / Zoom out' },
      { keys: 'Ctrl+0', ru: 'Сбросить масштаб к 100%', en: 'Reset zoom to 100%' },
      { keys: 'Shift+1 / Ctrl+1', ru: 'Показать лист целиком (Fit Page)', en: 'Fit diagram page to view' },
      { keys: "Shift+G / Ctrl+'", ru: 'Показать / скрыть сетку диаграммы', en: 'Toggle diagram grid' },
    ],
  },
  {
    id: 'project',
    titleRu: 'Проект и проверка',
    titleEn: 'Project & Inspection',
    items: [
      { keys: 'Ctrl+N / Ctrl+O / Ctrl+S', ru: 'Создать / Открыть / Сохранить модель', en: 'New / Open / Save model' },
      { keys: 'Ctrl+P', ru: 'Предпросмотр печати (тайлинг)', en: 'Print Preview (tiling)' },
      { keys: 'Ctrl+G', ru: 'Перейти к активности…', en: 'Go To Activity…' },
      { keys: 'F7 / F12', ru: 'Проверка орфографии / Проверка всей модели', en: 'Spell Check / Check Whole Model' },
      { keys: 'Shift+? / F1', ru: 'Показать эту справку по клавишам', en: 'Show this shortcuts reference' },
    ],
  },
];
