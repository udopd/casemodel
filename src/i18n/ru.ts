import type {
  Diagnostic,
  EditError,
  JunctionOp,
  LifecycleStatus,
  ModelValidationState,
  Notation,
  OpenFileError,
  RepositoryError,
  SaveStatus,
  Side,
} from '@/core/schema';

export const NOTATION_LABELS_RU: Record<Notation, string> = {
  IDEF0: 'IDEF0',
  DFD: 'DFD (Гейн — Сарсон)',
  IDEF3: 'IDEF3 (поток процессов)',
};

export const LIFECYCLE_LABELS_RU: Record<LifecycleStatus, string> = {
  working: 'В работе',
  draft: 'Черновик',
  recommended: 'Рекомендована',
  publication: 'Утверждена',
};

export const SIDE_LABELS_RU: Record<Side, string> = {
  left: 'левая грань (Вход)',
  top: 'верхняя грань (Управление)',
  right: 'правая грань (Выход)',
  bottom: 'нижняя грань (Механизм)',
};

export const JUNCTION_OP_LABELS_RU: Record<JunctionOp, string> = {
  andAsync: 'И асинхронный (&)',
  andSync: 'И синхронный (||&)',
  orAsync: 'ИЛИ асинхронный (O)',
  orSync: 'ИЛИ синхронный (||O)',
  xor: 'Исключающее ИЛИ (X)',
};

export const WORKBENCH_COPY_RU = {
  appName: 'CASEMODEL',
  appTagline: 'Локальная веб-среда процессного моделирования IDEF0, DFD и IDEF3',
  defaultProjectTitle: 'Новая модель процессов',
  defaultContextActivityName: 'Основная деятельность предприятия',
  defaultAuthor: 'Аналитик',
  landing: {
    heading: 'CASEMODEL — локальная среда моделирования процессов',
    subtitle:
      'Инструмент моделирования IDEF0, DFD и IDEF3, работающий полностью в браузере без серверного хранения.',
    openEditor: 'Открыть рабочую область',
    stageBadge: 'Локальная CASE-среда Фазы 1 (IDEF0 / DFD / IDEF3)',
    principlesTitle: 'Архитектурные основы платформы',
    principles: [
      'Каждая процессная модель начинается с контекстной диаграммы IDEF0 (A-0 / A0).',
      'Нотации DFD и IDEF3 создаются через декомпозицию внутри иерархии IDEF0.',
      'Редактор сохраняет связи с нарушениями нотации и выводит сквозную диагностику в строке состояния.',
      'Все вычисления, хранение и экспорт (.bpw.json, SVG, PNG, PDF) работают локально без облака и ИИ.',
    ],
  },
  toolbar: {
    openHome: 'На главную',
    explorerToggle: 'Навигатор модели',
    inspectorToggle: 'Инспектор',
    undo: 'Отменить',
    redo: 'Повторить',
    addNode: 'Добавить блок',
    addProcess: 'Процесс DFD',
    addExternal: 'Внешняя сущность',
    addStore: 'Хранилище',
    addUow: 'Единица работы (UOW)',
    addJunction: 'Перекрёсток',
    addReferent: 'Референт',
    addBoundary: 'Граничная стрелка',
    splitBranch: 'Разветвить стрелку',
    autoLayout: 'Автокомпоновка',
    decompose: 'Декомпозировать',
    frameToggle: 'Рамка KIT',
    validate: 'Проверить модель',
    saveLocal: 'Сохранить',
    loadSample: 'Учебный пример',
    newProject: 'Новый проект',
    importJson: 'Открыть .bpw.json',
    exportJson: 'Экспорт .bpw.json',
    exportSvg: 'Экспорт SVG',
    exportPng: 'Экспорт PNG',
    exportPdf: 'Отчёт PDF',
    files: 'Файл',
    downloads: 'Экспорт',
    savedProjects: 'Локальные проекты',
    deleteProject: 'Удалить локальный проект',
    projectListFailed: 'Не удалось прочитать список проектов.',
    openProjectFailed: 'Не удалось открыть выбранный проект.',
    deleteProjectFailed: 'Не удалось удалить проект: он открыт или заблокирован.',
    readFileFailed: 'Не удалось прочитать файл.',
    importConflictTitle: 'Проект с таким идентификатором уже сохранён',
    importConflictBody: 'Выберите, заменить ли существующий локальный проект или открыть импортируемый файл как новую независимую копию.',
    importConflictExisting: 'Локальный проект',
    importConflictImported: 'Импортируемый файл',
    importConflictCopy: 'Открыть как копию (новый ID)',
    importConflictOverwrite: 'Заменить существующий',
    importConflictCancel: 'Отмена',
    selectTool: 'Выбор и перемещение',
    connectTool: 'Соединить элементы',
    tunnelTool: 'Туннель стрелки',
    goToParent: 'Родительская диаграмма',
    goToChild: 'Дочерняя диаграмма',
    goToSibling: 'Соседняя диаграмма',
    diagramPath: 'Путь к диаграмме',
    closePanel: 'Закрыть панель',
    primaryTool: 'Инструменты диаграммы',
    place: 'Щёлкните на холсте, чтобы разместить элемент',
    placeAutomatically: 'Разместить автоматически',
    cancelTool: 'Отменить действие (Esc)',
    connect: 'Выберите начальную и конечную точки связи или перетащите между ними',
    fit: 'Показать всю диаграмму',
    zoomIn: 'Увеличить',
    zoomOut: 'Уменьшить',
  },
  bpwin: {
    menus: {
      dictionary: 'Словарь',
      model: 'Модель',
      tools: 'Инструменты',
      copy: 'Копировать',
      paste: 'Вставить',
      goToActivity: 'Перейти к работе…',
      diagramManager: 'Диспетчер диаграмм…',
      nodeTree: 'Дерево узлов',
      decomposeWizard: 'Мастер декомпозиции…',
      diagramProperties: 'Свойства диаграммы…',
      modelProperties: 'Свойства модели…',
      consistencyReport: 'Отчёт согласованности модели…',
      zoom: 'Масштаб…',
      zoomToBorder: 'По рамке KIT',
      standardToolbar: 'Стандартная панель',
      toolbox: 'Палитра инструментов',
      statusBar: 'Строка состояния',
      redraw: 'Перерисовать диаграмму',
      defaultArrowType: 'Тип стрелки IDEF3 по умолчанию',
      dictFlows: 'Стрелки и потоки…',
      dictStores: 'Хранилища данных…',
      dictExternals: 'Внешние ссылки…',
      dictActivities: 'Работы…',
      dictOther: 'Перекрёстки и референты…',
    },
    stdToolbarLabel: 'Стандартная панель BPwin',
    palette: {
      tunnel: 'Туннель',
      sibling: 'Соседняя',
      dictionary: 'Словарь',
      junctionPicker: 'Выбрать перекрёсток…',
      idef3ArrowDefault: 'Связь IDEF3',
    },
    nodeTree: {
      title: 'Дерево узлов модели',
      subtitle: 'Иерархическая схема декомпозиции (щёлкните узел, чтобы открыть диаграмму)',
      backToDiagram: 'Вернуться к диаграмме',
      boxesLabel: 'узлов',
    },
    dialogs: {
      ok: 'ОК',
      cancel: 'Отмена',
      close: 'Закрыть',
      apply: 'Применить',
      goTo: 'Перейти',
      deleteAction: 'Удалить',
      addAction: 'Добавить',
      purgeUnused: 'Удалить неиспользуемые',
      decomposeTitle: 'Мастер декомпозиции (Число блоков)',
      decomposeParent: 'Родительский блок',
      decomposeNotation: 'Нотация дочерней диаграммы',
      decomposeBoxCount: 'Количество работ на дочерней диаграмме (0–8)',
      decomposeSubmit: 'Создать диаграмму',
      goToActivityTitle: 'Перейти к работе (Ctrl+G)',
      goToActivityFilter: 'Поиск по коду или названию работы',
      diagramManagerTitle: 'Диспетчер диаграмм',
      zoomTitle: 'Масштаб просмотра',
      junctionTitle: 'Выбрать тип перекрёстка IDEF3',
      tunnelTitle: 'Разрешение туннеля стрелки',
      tunnelResolveBorder: 'Связать с границей (снять круглый туннель)',
      tunnelMakeRounded: 'Преобразовать в круглый туннель ()',
      tunnelEndBelow: 'Скрыть на дочерней диаграмме (квадратный туннель)',
      tunnelEndPassThrough: 'Пропускать на дочернюю диаграмму',
      consistencyTitle: 'Отчёт согласованности модели',
      modelPropsTitle: 'Свойства модели',
      diagramPropsTitle: 'Свойства диаграммы',
      dictionaryTitle: 'Редактор словаря модели',
      objectPropsTitle: 'Свойства объекта',
    },
  },
  search: {
    title: 'Поиск по модели',
    placeholder: 'Название, код или нотация',
    close: 'Закрыть поиск',
    empty: 'По этому запросу ничего не найдено.',
    kinds: { diagram: 'Диаграмма', node: 'Узел', relation: 'Связь', boundary: 'Граничная стрелка' },
  },
  palette: {
    select: 'Указатель',
    arrow: 'Стрелка',
    activity: 'Блок',
    process: 'Процесс',
    external: 'Внешняя сущность',
    store: 'Хранилище',
    uow: 'Действие',
    junction: 'Перекрёсток',
    referent: 'Референт',
    junctionType: 'Тип перекрёстка IDEF3',
    boundary: 'Граница',
    layout: 'Компоновка',
  },
  menus: {
    label: 'Команды редактора',
    edit: 'Правка',
    view: 'Вид',
    diagram: 'Диаграмма',
    help: 'Справка',
    quickStart: 'Как работать',
    startHint: 'Начните с контекстного блока A0',
    emptyDiagram: 'Диаграмма пуста',
    createChild: 'Создать дочернюю диаграмму',
    chooseBlock: 'Выберите блок для декомпозиции',
    quickStartSteps: [
      'Откройте «Файл → Учебный пример», чтобы увидеть готовую модель, или начните с блока A0.',
      'Чтобы раскрыть процесс, выделите блок и выберите «Диаграмма → Создать дочернюю диаграмму».',
      'Выберите «Блок» на палитре и щёлкните на свободном месте. Для связи выберите «Стрелка» и укажите две точки.',
      'Меняйте свойства выделенного объекта в инспекторе. Дважды щёлкните по декомпозированному блоку, чтобы открыть его диаграмму.',
      'Откройте «Замечания» внизу, чтобы найти ошибки модели. Сохраните проект через «Файл» или Ctrl+S.',
    ],
  },
  explorer: {
    title: 'Навигатор модели',
    tabDiagrams: 'Диаграммы',
    tabTree: 'Дерево узлов',
    tabDictionary: 'Словарь',
    diagramsSection: 'Иерархия диаграмм',
    nodesSection: 'Узлы активной диаграммы',
    dictionaryFlows: 'Стрелки и потоки',
    dictionaryActors: 'Внешние сущности и хранилища',
    addFromDictionary: 'Вставить на диаграмму',
    contextBadge: 'Контекст',
    collapse: 'Свернуть навигатор',
  },
  inspector: {
    title: 'Инспектор',
    projectSection: 'Свойства модели и проекта',
    kitSection: 'Реквизиты рамки KIT / ГОСТ',
    diagramSection: 'Активная диаграмма',
    bindingsSection: 'Сопоставление границ (декомпозиция)',
    selectionSection: 'Выделенный элемент',
    decomposeSection: 'Декомпозиция блока',
    projectTitleLabel: 'Название проекта',
    projectAuthorLabel: 'Автор',
    purposeLabel: 'Цель моделирования (Purpose)',
    viewpointLabel: 'Точка зрения (Viewpoint)',
    usedAtLabel: 'Поле USED AT',
    dateLabel: 'Дата',
    lifecycleLabel: 'Статус жизненного цикла',
    revisionLabel: 'Ревизия документа',
    diagramCodeLabel: 'Код диаграммы',
    diagramTitleLabel: 'Название диаграммы',
    diagramNotationLabel: 'Нотация',
    schemaVersionLabel: 'Версия схемы',
    frameAuthorLabel: 'Автор рамки',
    frameNumberLabel: 'Номер листа',
    frameNotesLabel: 'Примечания (Notes 1–10)',
    deleteSelected: 'Удалить выделенное',
    decomposeIdef0: 'В IDEF0',
    decomposeDfd: 'В DFD',
    decomposeIdef3: 'В IDEF3',
    openChildDiagram: 'Открыть дочернюю диаграмму',
    replaceDecomposition: 'Сменить нотацию дочерней диаграммы',
    deleteDecomposition: 'Удалить дочернюю диаграмму',
    confirmReplaceDecomposition: 'Текущая дочерняя диаграмма и все её вложенные элементы будут заменены пустой диаграммой выбранной нотации. Действие можно отменить через Ctrl+Z.',
    confirmDeleteDecomposition: 'Удалить дочернюю диаграмму и все её вложенные элементы? Родительский блок сохранится.',
    collapse: 'Свернуть инспектор',
  },
  canvas: {
    regionLabel: 'Рабочий холст диаграммы',
    frameStandardLabel: 'Рамка Р 50.1.028-2001 / KIT',
    frameHiddenLabel: 'Рамка скрыта',
    localFirstBadge: 'Локально в браузере',
    overlapRevertedNotice: 'Перемещение отменено: блоки на диаграмме не должны накладываться.',
    placementOccupied: 'Здесь блок перекроет другой элемент. Выберите свободное место на холсте.',
    permissiveHint:
      'Перетаскивайте блоки или соединяйте грани — нарушения нотации сохраняются и выводятся в диагностике.',
  },
  statusBar: {
    regionLabel: 'Строка состояния модели',
    drawerTitle: 'Диагностика по всей модели',
    emptyDiagnostics: 'Нарушений по всем диаграммам модели не обнаружено.',
    retryValidation: 'Повторить проверку',
    toggleDetails: 'Показать список проверок',
    hideDetails: 'Скрыть список проверок',
    detailsShort: 'Замечания',
    revisionPrefix: 'Ревизия',
    scopeNote: 'Область проверки: вся активная процессная модель',
    filterAll: 'Все',
    filterErrors: 'Ошибки',
    filterWarnings: 'Предупреждения',
    allNotations: 'Все нотации',
    allDiagrams: 'Все диаграммы',
    filterNotation: 'Фильтр по нотации',
    filterDiagram: 'Фильтр по диаграмме',
    noMatchingIssues: 'Нет замечаний по выбранным фильтрам.',
  },
  banners: {
    readOnlyOtherTab: 'Модель открыта для записи в другой вкладке браузера (режим только чтение).',
    takeOverLock: 'Перехватить запись',
    recoveredBackup: 'Активный слот LocalStorage был повреждён — модель восстановлена из резервного слота.',
    pdfExporting: 'Формирование многостраничного отчёта PDF…',
    cancelExport: 'Отменить',
  },
} as const;

export function formatValidationStatusRu(
  state: ModelValidationState,
  errorCount: number,
  warningCount: number,
): string {
  switch (state) {
    case 'checking':
      return 'Проверка модели…';
    case 'errors':
      return `Ошибки: ${errorCount}`;
    case 'warnings':
      return `Предупреждения: ${warningCount}`;
    case 'valid':
      return 'Модель корректна';
    case 'failed':
      return 'Не удалось проверить модель';
  }
}

export function formatSaveStatusRu(status: SaveStatus, error: RepositoryError | null): string {
  if (status === 'saving') return 'Сохранение…';
  if (status === 'saved') return 'Сохранено локально';
  if (status === 'error') {
    switch (error) {
      case 'quota':
        return 'Недостаточно места в LocalStorage';
      case 'readOnly':
        return 'Только чтение (открыто в другой вкладке)';
      case 'conflict':
        return 'Конфликт ревизии при сохранении';
      default:
        return 'Ошибка локального сохранения';
    }
  }
  return 'Есть несохранённые изменения';
}

export function formatDiagnosticMessageRu(diagnostic: Diagnostic): string {
  switch (diagnostic.messageKey) {
    case 'idef0.root.context-box-count':
      return `Контекстная диаграмма A-0 должна содержать ровно один блок (сейчас: ${String(diagnostic.params.count ?? 0)}).`;
    case 'idef0.diagram.box-count-range':
      return `На диаграмме IDEF0 рекомендуется от 3 до 6 блоков (сейчас: ${String(diagnostic.params.count ?? 0)}).`;
    case 'idef0.segment.invalid-source-side': {
      const side = diagnostic.params.side as Side | undefined;
      return `Стрелка IDEF0 выходит из блока через недопустимую сторону: ${side ? SIDE_LABELS_RU[side] : String(diagnostic.params.side ?? '')}.`;
    }
    case 'idef0.segment.invalid-target-side':
      return 'Стрелка IDEF0 не может входить в правую грань (Выход) функционального блока.';
    case 'idef0.vertex.incomplete':
      return 'Точка ветвления или слияния IDEF0 имеет неполное число входящих или исходящих сегментов.';
    case 'idef0.boundary.missing-parent-counterpart':
      return 'Граничная стрелка дочерней диаграммы не связана с родительской границей и не отмечена как туннель.';
    case 'dfd.flow.external-to-external':
      return 'Поток DFD соединяет две внешние сущности напрямую без процесса.';
    case 'dfd.flow.external-store':
      return 'Поток DFD соединяет внешнюю сущность и хранилище данных напрямую без процесса.';
    case 'dfd.flow.store-to-store':
      return 'Поток DFD соединяет два хранилища данных без участия процесса.';
    case 'dfd.process.black-hole':
      return 'Процесс DFD имеет входящие потоки, но не формирует ни одного исходящего потока.';
    case 'dfd.process.miracle':
      return 'Процесс DFD формирует исходящие потоки без входящих данных.';
    case 'dfd.store.unbalanced-io':
      return 'Хранилище данных используется только на чтение или только на запись.';
    case 'dfd.balance.parent-mismatch':
      return 'Связанная граница DFD не сбалансирована по составу понятий с родительской диаграммой.';
    case 'idef3.uow.direct-branch':
      return 'Прямое ветвление или слияние потока выполнения на UOW запрещено — используйте перекрёсток.';
    case 'idef3.junction.incomplete':
      return 'Перекрёсток IDEF3 имеет неполный состав входящих или исходящих потоков выполнения.';
    case 'idef3.referent.unresolved':
      return 'Референт IDEF3 ссылается на отсутствующий или удалённый объект.';
    case 'model.binding.orphan':
      return 'Граничная связь потеряла родительскую стрелку и требует проверки.';
    case 'model.binding.pending':
      return 'Связь декомпозиции ожидает подтверждения или сопоставления на дочерней диаграмме.';
    default:
      return `Диагностика ${diagnostic.ruleId}`;
  }
}

export function formatOpenFileErrorRu(error: OpenFileError): string {
  switch (error) {
    case 'tooLarge':
      return 'Файл слишком велик или пуст для импорта.';
    case 'invalidJson':
      return 'Некорректный JSON-файл проекта.';
    case 'unsupportedFormat':
      return 'Неподдерживаемый формат файла (ожидается .bpw.json версии casemodel.bpw).';
    case 'unsupportedVersion':
      return 'Неподдерживаемая или более новая версия схемы файла.';
    case 'invalidStructure':
      return 'Структура файла повреждена и не прошла проверку целостности.';
  }
}

export function formatEditErrorRu(error: EditError): string {
  switch (error.code) {
    case 'stale':
      return 'Операция устарела относительно текущей ревизии документа (или открыто только для чтения).';
    case 'missing':
      return 'Целевой элемент не найден в активной модели.';
    case 'conflict':
      return 'Удаление заблокировано: у выбранного блока есть дочерняя декомпозиция.';
    case 'invalidStructure':
      return 'Команда нарушает структурную целостность модели.';
    case 'inUse':
      return 'Элемент словаря используется на диаграммах и не может быть удалён.';
  }
}
