import type { Diagnostic } from '../core/schema/common/diagnostics';
import type { EditError } from '../core/schema/commands/actions';
import type { OpenFileError, RepositoryError } from '../core/schema/persistence/repository';
import type { Locale } from '../core/schema/common/primitives';

export interface UiStrings {
  appName: string;
  menus: {
    file: string;
    edit: string;
    view: string;
    diagram: string;
    dictionary: string;
    model: string;
    tools: string;
    window: string;
    help: string;
  };
  fileMenu: {
    newModel: string;
    openDemo: string;
    openJson: string;
    saveNow: string;
    exportJson: string;
    exportSvg: string;
    exportPng: string;
    exportPdf: string;
    home: string;
  };
  editMenu: {
    undo: string;
    redo: string;
    copy: string;
    paste: string;
    deleteSel: string;
    properties: string;
  };
  viewMenu: {
    explorer: string;
    toolbox: string;
    inspector: string;
    grid: string;
    snapToGrid: string;
    squiggles: string;
    icomCodes: string;
    kitFrame: string;
    zoomIn: string;
    zoomOut: string;
    zoomFit: string;
    zoomDialog: string;
  };
  diagramMenu: {
    decompose: string;
    goUp: string;
    goToActivity: string;
    addFeo: string;
    addNodeTree: string;
    autoLayout: string;
    resolveBorders: string;
    diagramProps: string;
  };
  dictionaryMenu: {
    arrowDict: string;
    externalDict: string;
    storeDict: string;
  };
  modelMenu: {
    modelProps: string;
    checkModel: string;
    frameRu: string;
    frameEn: string;
  };
  toolsMenu: {
    toggleLang: string;
    recoverStorage: string;
  };
  windowMenu: {
    cascade: string;
    tileH: string;
    tileV: string;
    maximizeAll: string;
  };
  helpMenu: {
    about: string;
  };
  explorer: {
    title: string;
    diagramsTab: string;
    objectsTab: string;
    activitiesGroup: string;
    arrowsGroup: string;
    externalsGroup: string;
    storesGroup: string;
    feoGroup: string;
    nodeTreesGroup: string;
  };
  toolbox: {
    title: string;
    select: string;
    activity: string;
    arrow: string;
    borderArrow: string;
    tunnel: string;
    squiggle: string;
    branch: string;
    join: string;
    note: string;
    process: string;
    external: string;
    store: string;
    dataFlow: string;
    dataFlowBidirectional: string;
    uow: string;
    junction: string;
    referent: string;
    objectState: string;
    precedence: string;
    relational: string;
    objectFlow: string;
    stateTransition: string;
    goParent: string;
    goChild: string;
  };
  status: {
    checking: string;
    valid: string;
    warnings: (n: number) => string;
    errors: (n: number) => string;
    failed: string;
    retry: string;
    readOnly: string;
    saved: string;
    saving: string;
    changed: string;
    saveFailed: string;
    idle: string;
    diagnosticsTitle: string;
    allSeverities: string;
    errorsOnly: string;
    warningsOnly: string;
    allDiagrams: string;
    noIssues: string;
  };
  common: {
    ok: string;
    cancel: string;
    apply: string;
    close: string;
    delete: string;
    add: string;
    rename: string;
    name: string;
    definition: string;
    notation: string;
    save: string;
    generalTab: string;
    styleTab: string;
    decompositionTab: string;
    icomTab: string;
    udpTab: string;
  };
}

export const CATALOG: Record<Locale, UiStrings> = {
  ru: {
    appName: 'AllFusion Process Modeler (Веб)',
    menus: {
      file: 'Файл',
      edit: 'Правка',
      view: 'Вид',
      diagram: 'Диаграмма',
      dictionary: 'Словарь',
      model: 'Модель',
      tools: 'Инструменты',
      window: 'Окно',
      help: 'Справка',
    },
    fileMenu: {
      newModel: 'Создать модель…',
      openDemo: 'Открыть учебный пример',
      openJson: 'Импорт .bpw.json…',
      saveNow: 'Сохранить в браузере (Ctrl+S)',
      exportJson: 'Экспорт в .bpw.json',
      exportSvg: 'Экспорт активной диаграммы в SVG',
      exportPng: 'Экспорт активной диаграммы в PNG (2x)',
      exportPdf: 'Отчёт модели в PDF (A4 альбом)',
      home: 'На стартовый экран',
    },
    editMenu: {
      undo: 'Отменить (Ctrl+Z)',
      redo: 'Повторить (Ctrl+Y)',
      copy: 'Копировать (Ctrl+C)',
      paste: 'Вставить (Ctrl+V)',
      deleteSel: 'Удалить выделенное (Del)',
      properties: 'Свойства объекта…',
    },
    viewMenu: {
      explorer: 'Навигатор модели (Model Explorer)',
      toolbox: 'Палитра инструментов (Tool Palette)',
      inspector: 'Быстрый инспектор',
      grid: 'Сетка диаграммы',
      snapToGrid: 'Привязка к сетке',
      squiggles: 'Волнистые выноски (Squiggles)',
      icomCodes: 'Коды ICOM на границах',
      kitFrame: 'Рамка Р 50.1.028 / KIT',
      zoomIn: 'Увеличить (+)',
      zoomOut: 'Уменьшить (-)',
      zoomFit: 'По размеру окна',
      zoomDialog: 'Масштаб…',
    },
    diagramMenu: {
      decompose: 'Декомпозировать блок…',
      goUp: 'На уровень вверх (Parent)',
      goToActivity: 'Перейти к активности (Ctrl+G)…',
      addFeo: 'Создать диаграмму FEO…',
      addNodeTree: 'Создать дерево узлов (Node Tree)…',
      autoLayout: 'Авторазмещение (ELK / Лесенка)',
      resolveBorders: 'Разрешить граничные стрелки…',
      diagramProps: 'Свойства диаграммы и рамки…',
    },
    dictionaryMenu: {
      arrowDict: 'Словарь стрелок и потоков…',
      externalDict: 'Словарь внешних сущностей…',
      storeDict: 'Словарь хранилищ данных…',
    },
    modelMenu: {
      modelProps: 'Свойства модели (Model Properties)…',
      checkModel: 'Проверить всю модель',
      frameRu: 'Шаблон рамки: ГОСТ / Р 50.1.028 (RU)',
      frameEn: 'Шаблон рамки: FIPS 183 / KIT (EN)',
    },
    toolsMenu: {
      toggleLang: 'Язык интерфейса: RU / EN',
      recoverStorage: 'Восстановить резервную копию',
    },
    windowMenu: {
      cascade: 'Каскадом (Cascade)',
      tileH: 'Сверху вниз (Tile Horizontal)',
      tileV: 'Слева направо (Tile Vertical)',
      maximizeAll: 'Развернуть активное окно',
    },
    helpMenu: {
      about: 'О программе AllFusion Process Modeler Web…',
    },
    explorer: {
      title: 'Навигатор модели',
      diagramsTab: 'Диаграммы',
      objectsTab: 'Объекты',
      activitiesGroup: 'Работы и процессы',
      arrowsGroup: 'Стрелки и потоки',
      externalsGroup: 'Внешние ссылки (DFD)',
      storesGroup: 'Хранилища данных (DFD)',
      feoGroup: 'Диаграммы FEO',
      nodeTreesGroup: 'Деревья узлов',
    },
    toolbox: {
      title: 'Инструменты',
      select: 'Выбор',
      activity: 'Работа (IDEF0)',
      arrow: 'Стрелка',
      borderArrow: 'Граничная',
      tunnel: 'Туннель',
      squiggle: 'Выноска (Squiggle)',
      branch: 'Ветвление',
      join: 'Слияние',
      note: 'Текст / Заметка',
      process: 'Процесс (DFD)',
      external: 'Внеш. ссылка',
      store: 'Хранилище',
      dataFlow: 'Поток данных',
      dataFlowBidirectional: 'Двуст. поток',
      uow: 'Работа (UOW)',
      junction: 'Перекрёсток',
      referent: 'Референт',
      objectState: 'Состояние (OSTN)',
      precedence: 'Предшеств.',
      relational: 'Отношение',
      objectFlow: 'Поток объект.',
      stateTransition: 'Переход сост.',
      goParent: 'К родителю',
      goChild: 'К дочерней',
    },
    status: {
      checking: 'Проверка модели…',
      valid: 'Модель корректна',
      warnings: (n) => `Предупреждения: ${n}`,
      errors: (n) => `Ошибки: ${n}`,
      failed: 'Не удалось проверить модель',
      retry: 'Повторить',
      readOnly: 'Только чтение (открыто в другой вкладке)',
      saved: 'Сохранено',
      saving: 'Сохранение…',
      changed: 'Есть несохранённые изменения',
      saveFailed: 'Ошибка сохранения',
      idle: 'Готово',
      diagnosticsTitle: 'Диагностика всей модели',
      allSeverities: 'Все уровни',
      errorsOnly: 'Только ошибки',
      warningsOnly: 'Только предупреждения',
      allDiagrams: 'Все диаграммы',
      noIssues: 'Нарушений по правилам нотаций не обнаружено.',
    },
    common: {
      ok: 'ОК',
      cancel: 'Отмена',
      apply: 'Применить',
      close: 'Закрыть',
      delete: 'Удалить',
      add: 'Добавить',
      rename: 'Переименовать',
      name: 'Имя',
      definition: 'Определение',
      notation: 'Нотация',
      save: 'Сохранить',
      generalTab: 'Общие',
      styleTab: 'Стиль и шрифт',
      decompositionTab: 'Декомпозиция',
      icomTab: 'ICOM / Интерфейсы',
      udpTab: 'Дополнительно',
    },
  },
  en: {
    appName: 'AllFusion Process Modeler (Web)',
    menus: {
      file: 'File',
      edit: 'Edit',
      view: 'View',
      diagram: 'Diagram',
      dictionary: 'Dictionary',
      model: 'Model',
      tools: 'Tools',
      window: 'Window',
      help: 'Help',
    },
    fileMenu: {
      newModel: 'New Model…',
      openDemo: 'Open Sample Fulfillment Model',
      openJson: 'Open / Import .bpw.json…',
      saveNow: 'Save to Browser (Ctrl+S)',
      exportJson: 'Export .bpw.json',
      exportSvg: 'Export Active Diagram as SVG',
      exportPng: 'Export Active Diagram as PNG (2x)',
      exportPdf: 'Model Report PDF (Landscape A4)',
      home: 'Return to Start Screen',
    },
    editMenu: {
      undo: 'Undo (Ctrl+Z)',
      redo: 'Redo (Ctrl+Y)',
      copy: 'Copy (Ctrl+C)',
      paste: 'Paste (Ctrl+V)',
      deleteSel: 'Delete Selected (Del)',
      properties: 'Object Properties…',
    },
    viewMenu: {
      explorer: 'Model Explorer',
      toolbox: 'Tool Palette',
      inspector: 'Quick Inspector',
      grid: 'Diagram Grid',
      snapToGrid: 'Snap to Grid',
      squiggles: 'Arrow Squiggles',
      icomCodes: 'Border ICOM Codes',
      kitFrame: 'KIT Frame Template',
      zoomIn: 'Zoom In (+)',
      zoomOut: 'Zoom Out (-)',
      zoomFit: 'Fit Diagram in Window',
      zoomDialog: 'Zoom…',
    },
    diagramMenu: {
      decompose: 'Decompose Activity…',
      goUp: 'Go to Parent Diagram',
      goToActivity: 'Go To Activity (Ctrl+G)…',
      addFeo: 'Add FEO Diagram…',
      addNodeTree: 'Add Node Tree Diagram…',
      autoLayout: 'Auto-Layout (ELK / Staircase)',
      resolveBorders: 'Resolve Border Arrows…',
      diagramProps: 'Diagram & KIT Frame Properties…',
    },
    dictionaryMenu: {
      arrowDict: 'Arrow Dictionary…',
      externalDict: 'External Reference Dictionary…',
      storeDict: 'Data Store Dictionary…',
    },
    modelMenu: {
      modelProps: 'Model Properties…',
      checkModel: 'Check Whole Model',
      frameRu: 'Frame Template: R 50.1.028 (RU)',
      frameEn: 'Frame Template: FIPS 183 KIT (EN)',
    },
    toolsMenu: {
      toggleLang: 'Switch UI Language: RU / EN',
      recoverStorage: 'Recover Backup Revision',
    },
    windowMenu: {
      cascade: 'Cascade',
      tileH: 'Tile Horizontal',
      tileV: 'Tile Vertical',
      maximizeAll: 'Maximize Active Window',
    },
    helpMenu: {
      about: 'About AllFusion Process Modeler Web…',
    },
    explorer: {
      title: 'Model Explorer',
      diagramsTab: 'Diagrams',
      objectsTab: 'Objects',
      activitiesGroup: 'Activities / Processes',
      arrowsGroup: 'Arrows / Data Flows',
      externalsGroup: 'External References',
      storesGroup: 'Data Stores',
      feoGroup: 'FEO Diagrams',
      nodeTreesGroup: 'Node Trees',
    },
    toolbox: {
      title: 'Tool Palette',
      select: 'Pointer',
      activity: 'Activity',
      arrow: 'Arrow',
      borderArrow: 'Border Arrow',
      tunnel: 'Tunnel',
      squiggle: 'Squiggle',
      branch: 'Branch',
      join: 'Join',
      note: 'Text Block',
      process: 'DFD Process',
      external: 'External Ref',
      store: 'Data Store',
      dataFlow: 'Data Flow',
      dataFlowBidirectional: 'Bidir. Flow',
      uow: 'UOW',
      junction: 'Junction',
      referent: 'Referent',
      objectState: 'Object State',
      precedence: 'Precedence',
      relational: 'Relational',
      objectFlow: 'Object Flow',
      stateTransition: 'Transition',
      goParent: 'Go Parent',
      goChild: 'Go Child',
    },
    status: {
      checking: 'Checking model…',
      valid: 'Model valid',
      warnings: (n) => `Warnings: ${n}`,
      errors: (n) => `Errors: ${n}`,
      failed: 'Model check failed',
      retry: 'Retry',
      readOnly: 'Read-only (open in another tab)',
      saved: 'Saved',
      saving: 'Saving…',
      changed: 'Unsaved changes',
      saveFailed: 'Save failed',
      idle: 'Ready',
      diagnosticsTitle: 'Whole-Model Diagnostics',
      allSeverities: 'All Severities',
      errorsOnly: 'Errors Only',
      warningsOnly: 'Warnings Only',
      allDiagrams: 'All Diagrams',
      noIssues: 'No notation issues detected.',
    },
    common: {
      ok: 'OK',
      cancel: 'Cancel',
      apply: 'Apply',
      close: 'Close',
      delete: 'Delete',
      add: 'Add',
      rename: 'Rename',
      name: 'Name',
      definition: 'Definition',
      notation: 'Notation',
      save: 'Save',
      generalTab: 'General',
      styleTab: 'Style & Font',
      decompositionTab: 'Decomposition',
      icomTab: 'ICOM / Bindings',
      udpTab: 'Details',
    },
  },
};

export function formatDiagnostic(diag: Diagnostic, locale: Locale): string {
  const p = diag.params;
  if (locale === 'en') {
    switch (diag.messageKey) {
      case 'diag.idef0.contextActivityCount':
        return `Context diagram A-0 must contain 1 activity (found ${p.count}).`;
      case 'diag.idef0.decompositionActivityCount':
        return `IDEF0 decomposition recommends 3–6 activities (found ${p.count}).`;
      case 'diag.idef0.invalidSourceSide':
        return `Arrow "${p.arrow}" exits an activity from the ${p.side} side instead of Output (right) or Call (bottom).`;
      case 'diag.idef0.invalidTargetSide':
        return `Arrow "${p.arrow}" enters an activity on the Output (right) side.`;
      case 'diag.idef0.invalidBoundarySource':
        return `Boundary arrow "${p.arrow}" originates from the ${p.side} border.`;
      case 'diag.idef0.invalidBoundaryTarget':
        return `Boundary arrow "${p.arrow}" terminates on the ${p.side} border instead of Output/Mechanism.`;
      case 'diag.idef0.incompleteBranch':
        return `Branch vertex requires 1 incoming and ≥2 outgoing segments (${p.incoming}/${p.outgoing}).`;
      case 'diag.idef0.incompleteJoin':
        return `Join vertex requires ≥2 incoming and 1 outgoing segment (${p.incoming}/${p.outgoing}).`;
      case 'diag.idef0.orphanBinding':
        return `Orphaned boundary binding (${p.role}${Number(p.order) + 1}): parent end was removed.`;
      case 'diag.idef0.pendingBinding':
        return `Unresolved boundary binding (${p.role}${Number(p.order) + 1}) requires confirmation.`;
      case 'diag.idef0.unconnectedBoundary':
        return `Border arrow "${p.name}" is not connected to any child activity.`;
      case 'diag.dfd.externalToExternal':
        return `DFD error: direct flow "${p.flow}" between two External References.`;
      case 'diag.dfd.externalToStore':
        return `DFD error: direct flow "${p.flow}" between External Reference and Data Store.`;
      case 'diag.dfd.storeToStore':
        return `DFD error: direct flow "${p.flow}" between two Data Stores without a Process.`;
      case 'diag.dfd.blackHole':
        return `Process "${p.name}" has inputs but no outputs (Black Hole).`;
      case 'diag.dfd.miracle':
        return `Process "${p.name}" has outputs but no inputs (Miracle).`;
      case 'diag.dfd.unbalancedStore':
        return `Data Store "${p.name}" is missing a ${p.direction === 'read' ? 'read' : 'write'} data flow.`;
      case 'diag.dfd.orphanBinding':
        return `Orphaned DFD mapping (${p.role}${Number(p.order) + 1}).`;
      case 'diag.dfd.pendingBinding':
        return `Pending IDEF0→DFD interface mapping (${p.role}${Number(p.order) + 1}).`;
      case 'diag.idef3.directUowBranching':
        return `UOW "${p.name}" branches/merges directly (${p.incoming} in, ${p.outgoing} out); use a Junction.`;
      case 'diag.idef3.invalidJunctionDegree':
        return `Junction (${p.op}, ${p.intent}) has invalid degree (${p.incoming} in, ${p.outgoing} out).`;
      case 'diag.idef3.unresolvedReferent':
        return `Referent "${p.name}" points to a deleted or unresolved target (${p.formerTarget}).`;
      case 'diag.idef3.disconnectedObjectState':
        return `Object state "${p.name}" has no state transitions.`;
      default:
        return diag.messageKey;
    }
  }

  switch (diag.messageKey) {
    case 'diag.idef0.contextActivityCount':
      return `Контекстная диаграмма A-0 должна содержать ровно 1 работу (сейчас: ${p.count}).`;
    case 'diag.idef0.decompositionActivityCount':
      return `На диаграмме декомпозиции IDEF0 рекомендуется от 3 до 6 работ (сейчас: ${p.count}).`;
    case 'diag.idef0.invalidSourceSide':
      return `Стрелка «${p.arrow}» выходит из блока через грань ${p.side} вместо правой (Output) или вызова (Call).`;
    case 'diag.idef0.invalidTargetSide':
      return `Стрелка «${p.arrow}» входит в блок через правую грань выхода (Output).`;
    case 'diag.idef0.invalidBoundarySource':
      return `Граничная стрелка «${p.arrow}» начинается на грани ${p.side}.`;
    case 'diag.idef0.invalidBoundaryTarget':
      return `Граничная стрелка «${p.arrow}» оканчивается на грани ${p.side} вместо выхода/механизма.`;
    case 'diag.idef0.incompleteBranch':
      return `Узел ветвления (Branch) должен иметь 1 вход и ≥2 выхода (сейчас ${p.incoming}/${p.outgoing}).`;
    case 'diag.idef0.incompleteJoin':
      return `Узел слияния (Join) должен иметь ≥2 входа и 1 выход (сейчас ${p.incoming}/${p.outgoing}).`;
    case 'diag.idef0.orphanBinding':
      return `Осиротевшая граничная связь (${p.role}${Number(p.order) + 1}): родительский конец удалён.`;
    case 'diag.idef0.pendingBinding':
      return `Неподтверждённая граничная связь (${p.role}${Number(p.order) + 1}) требует разрешения.`;
    case 'diag.idef0.unconnectedBoundary':
      return `Граничная стрелка «${p.name}» не подключена ни к одной дочерней работе.`;
    case 'diag.dfd.externalToExternal':
      return `Ошибка DFD: прямой поток «${p.flow}» между внешними сущностями.`;
    case 'diag.dfd.externalToStore':
      return `Ошибка DFD: прямой поток «${p.flow}» между внешней сущностью и хранилищем.`;
    case 'diag.dfd.storeToStore':
      return `Ошибка DFD: поток «${p.flow}» соединяет два хранилища без процесса.`;
    case 'diag.dfd.blackHole':
      return `Процесс «${p.name}» имеет входы, но не имеет выходов («чёрная дыра»).`;
    case 'diag.dfd.miracle':
      return `Процесс «${p.name}» порождает выходы без входов («чудо»).`;
    case 'diag.dfd.unbalancedStore':
      return `Хранилище «${p.name}» не имеет ${p.direction === 'read' ? 'чтения' : 'записи'}.`;
    case 'diag.dfd.orphanBinding':
      return `Осиротевшее сопоставление DFD (${p.role}${Number(p.order) + 1}).`;
    case 'diag.dfd.pendingBinding':
      return `Ожидает подтверждения маппинг IDEF0→DFD (${p.role}${Number(p.order) + 1}).`;
    case 'diag.idef3.directUowBranching':
      return `Прямое ветвление/слияние на работе UOW «${p.name}» (${p.incoming}/${p.outgoing}); используйте перекрёсток.`;
    case 'diag.idef3.invalidJunctionDegree':
      return `Неполный перекрёсток (${p.op}, ${p.intent}): ${p.incoming} вх. / ${p.outgoing} вых.`;
    case 'diag.idef3.unresolvedReferent':
      return `Референт «${p.name}» ссылается на удалённый объект (${p.formerTarget}).`;
    case 'diag.idef3.disconnectedObjectState':
      return `Состояние объекта «${p.name}» не имеет переходов OSTN.`;
    default:
      return diag.messageKey;
  }
}

export function formatOpenFileError(code: OpenFileError, locale: Locale): string {
  if (locale === 'en') {
    switch (code) {
      case 'tooLarge':
        return 'File exceeds the maximum allowed size (10 MB).';
      case 'invalidJson':
        return 'Invalid JSON file.';
      case 'unsupportedFormat':
        return 'Unsupported file format (expected casemodel.bpw).';
      case 'unsupportedVersion':
        return 'Unsupported or future schema version.';
      case 'invalidStructure':
        return 'File has structural reference corruption and cannot be opened.';
    }
  }
  switch (code) {
    case 'tooLarge':
      return 'Размер файла превышает допустимый предел (10 МБ).';
    case 'invalidJson':
      return 'Файл не является корректным документом JSON.';
    case 'unsupportedFormat':
      return 'Неподдерживаемый формат файла (ожидается casemodel.bpw).';
    case 'unsupportedVersion':
      return 'Неподдерживаемая или более новая версия схемы документа.';
    case 'invalidStructure':
      return 'Файл содержит структурное повреждение ссылок и не может быть открыт.';
  }
}

export function formatEditError(err: EditError | 'readOnly', locale: Locale): string {
  if (err === 'readOnly') {
    return locale === 'ru'
      ? 'Модель открыта в режиме только чтения, так как активна в другой вкладке.'
      : 'Model is read-only because another tab holds the writer lock.';
  }
  if (locale === 'en') {
    switch (err.code) {
      case 'stale':
        return 'Revision conflict: please retry.';
      case 'missing':
        return 'Target object was not found.';
      case 'conflict':
        return 'Operation conflicts with existing hierarchy or decomposition.';
      case 'invalidStructure':
        return 'Operation would break structural integrity.';
      case 'inUse':
        return `Dictionary concept is still referenced by ${err.referrers.length} object(s).`;
    }
  }
  switch (err.code) {
    case 'stale':
      return 'Конфликт ревизии документа. Повторите действие.';
    case 'missing':
      return 'Целевой объект не найден.';
    case 'conflict':
      return 'Действие конфликтует с существующей декомпозицией.';
    case 'invalidStructure':
      return 'Действие нарушает структурную целостность модели.';
    case 'inUse':
      return `Понятие словаря используется (${err.referrers.length} ссылок) и не может быть удалено.`;
  }
}

export function formatRepoError(err: RepositoryError, locale: Locale): string {
  if (locale === 'en') return `Storage error: ${err}`;
  switch (err) {
    case 'quota':
      return 'Превышена квота LocalStorage браузера. Экспортируйте проект в .bpw.json.';
    case 'readOnly':
      return 'Вкладка работает в режиме только чтения.';
    case 'conflict':
      return 'Обнаружена более новая ревизия в хранилище.';
    case 'corrupt':
      return 'Повреждённые данные в хранилище; используйте восстановление.';
    case 'missing':
      return 'Проект не найден в хранилище.';
    case 'unavailable':
      return 'Локальное хранилище браузера недоступно.';
  }
}
