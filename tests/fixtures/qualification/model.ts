import type { z } from "zod";
import { decodeProject } from "../../../src/core/schema/decode-project.ts";
import { PROJECT_FORMAT, SCHEMA_VERSION, type ProjectDocument } from "../../../src/core/schema/project.ts";
import type { Diagram, Endpoint, Relation, Side } from "../../../src/core/schema/process/diagram.ts";
import type { Decomposition } from "../../../src/core/schema/process/decomposition.ts";

type Input = z.input<typeof ProjectDocument>;
type ModelInput = Input["models"][number];
type DiagramInput = z.input<typeof Diagram>;
type Attachment = z.input<typeof Endpoint>;
type Link = z.input<typeof Relation>;
type Split = z.input<typeof Decomposition>;
type WithoutId<T> = T extends { id: string } ? Omit<T, "id"> : never;

const title = "Разработка компьютерной игры";
const date = "2026-12-02T12:00:00Z";
const spec = {
  lifecycle: ["Подготовить план:plan", "Произвести игру:production", "Провести тестирование:testing", "Подготовить релиз:release", "Поддерживать игру:support"],
  plan: ["Исследовать рынок:market", "Согласовать объём и бюджет:scope", "Запланировать производство и контрольные точки"],
  scope: ["Собрать требования", "Оценить трудоёмкость и зависимости", "Согласовать бюджет и сроки"],
  production: ["Утвердить технический дизайн", "Собрать механику и игровой цикл:gameplay", "Подготовить графику и звук:art", "Интегрировать контент и инструменты:pipeline", "Собрать тестовую версию"],
  gameplay: ["Проверить прототип ключевой механики", "Реализовать основной игровой цикл", "Настроить сложность и прогрессию"],
  art: ["Подготовить визуальное направление", "Произвести игровые ассеты и звуковые эффекты", "Проверить согласованность ассетов"],
  pipeline: ["Настроить импорт и проверку ресурсов", "Собрать игровой контент", "Проверить воспроизводимость сборки"],
  testing: ["Проверить игровой процесс:qa", "Измерить производительность:performance", "Приоритизировать исправления"],
  qa: ["Спланировать покрытие игровых сценариев", "Проверить прохождение и сохранение прогресса", "Повторить проверки после исправлений"],
  performance: ["Выбрать эталонные устройства", "Измерить время кадра в насыщенных игровых сценах", "Проверить результат после оптимизации"],
  release: ["Проверить комплект поставки:package", "Провести подготовку публикации:launch", "Зафиксировать опубликованную версию"],
  package: ["Собрать релизный пакет", "Проверить лицензии сторонних материалов", "Подписать контрольный лист поставки"],
  support: ["Обработать отзывы и телеметрию:telemetry", "Выпустить обновление:patches", "Подвести итоги цикла поддержки"],
  patches: ["Отобрать исправления", "Подготовить и проверить обновление", "Опубликовать список изменений"],
} as const;

type Idef0Key = keyof typeof spec;
const idef0Keys: ReadonlySet<string> = new Set(Object.keys(spec));
function isIdef0Key(key: string): key is Idef0Key {
  return idef0Keys.has(key);
}

const icom = { left: "I", top: "C", right: "O", bottom: "M" } as const;
function item<T>(value: T | undefined): T {
  if (value === undefined) throw new Error("Incomplete qualification fixture specification");
  return value;
}

const at = (node: string, side: Side): Attachment => ({ node, side });

export function makeQualificationProject(variant: "baseline" | "draft" = "baseline"): ProjectDocument {
  const model: ModelInput = {
    kind: "process", id: "q-model", title, root: "q-context",
    purpose: "Проследить путь от гипотезы до поддержки опубликованной игры.\nПроверить декомпозицию и обмен данными между этапами.",
    viewpoint: "Руководитель игровой команды", author: "Учебный пример CASEMODEL",
    diagrams: [], decompositions: [], dictionary: [],
  };

  const presentation: Input["presentation"] = {
    nodes: {}, anchors: {}, endOffsets: {}, relations: {}, styles: {}, pages: {},
  };
  const concepts = new Set<string>();
  function concept(key: string, name: string, kind: "flow" | "external" | "store" = "flow") {
    const id = `q-concept-${key}`;
    if (!concepts.has(id)) {
      const definition = "Согласованное понятие учебной модели.\nИмя используется в связанных диаграммах.";
      model.dictionary.push(kind === "flow" ? { id, name, definition, kind, parts: [] } : { id, name, definition, kind });
      concepts.add(id);
    }
    return id;
  }
  const input = concept("idea", "Замысел и исходные требования проекта");
  const control = concept("policy", "Ограничения бюджета, сроков и площадки");
  const output = concept("game", "Опубликованная игра и результаты поддержки");
  const mechanism = concept("team", "Команда разработки и инструменты сборки");
  const nodeId = (diagram: DiagramInput, key: string | number) => `${diagram.id}-n-${key}`;

  function diagram(key: string, notation: DiagramInput["notation"], name: string) {
    const item: DiagramInput = { id: `q-${key}`, notation, title: name, nodes: [], relations: [], boundaries: [], networks: [] };
    model.diagrams.push(item);
    presentation.pages[item.id] = {
      bounds: { x: 0, y: 0, width: 1450, height: 760 }, showFrame: true,
      frame: { usedAt: "Учебная модель", author: model.author, date: "02.12.2026", revision: "1",
        lifecycleStatus: "Учебный пример", template: "ru", notes: ["Ручные позиции и связи\nсохраняются при повторном открытии."],
        node: key === "context" ? "A-0" : key === "lifecycle" ? "A0" : "", title: name, number: "" },
    };
    return item;
  }

  function node(d: DiagramInput, key: string | number, fields: WithoutId<DiagramInput["nodes"][number]>) {
    const id = nodeId(d, key);
    const i = d.nodes.length;
    d.nodes.push({ id, ...fields });
    presentation.nodes[id] = {
      bounds: { x: 125 + (i % 5) * 245, y: 155 + Math.floor(i / 5) * 255 + (i % 3) * 72, width: 175, height: 78 },
      pinned: i === 0 || i === 3,
    };
    return id;
  }

  function connect(d: DiagramInput, key: string, from: Attachment, to: Attachment, flow: string, network?: string) {
    const id = `${d.id}-r-${key}`;
    const ends = { id, from: { id: `${id}-from`, at: from, order: 0 }, to: { id: `${id}-to`, at: to, order: 0 } };
    let relation: Link;
    if (d.notation === "IDEF0") {
      const networkId = network ?? `${id}-network`;
      if (!network) d.networks.push({ id: networkId, vertices: [] });
      relation = { ...ends, kind: "segment", network: networkId, concept: flow };
    } else if (d.notation === "DFD") {
      relation = { ...ends, kind: "dataFlow", concept: flow };
    } else {
      relation = { ...ends, kind: key === "reference" ? "relational" : "precedence", label: flow };
    }
    d.relations.push(relation);
    return relation;
  }

  function boundary(d: DiagramInput, key: string, side: Side, flow: string, order: number) {
    const id = `${d.id}-b-${key}`;
    const slot = d.boundaries.filter((item) => item.side === side).length;
    const points = { left: { x: 35, y: 155 + slot * 35 }, right: { x: 1410, y: 280 + slot * 35 },
      top: { x: 260 + slot * 80, y: 75 }, bottom: { x: 360 + slot * 80, y: 585 } };
    presentation.anchors[id] = points[side];
    // Explicitly positioned boundary occurrences are authored.
    d.boundaries.push({ id, side, concept: flow, order, origin: "authored" });
    return { boundary: id };
  }

  function bind(parent: DiagramInput, id: string, child: DiagramInput, policy: Split["policy"]) {
    const split: Split = { id: `${child.id}-split`, parentNode: id, child: child.id, policy, bindings: [] };
    model.decompositions.push(split);
    if (policy === "scenario") return;
    for (const relation of parent.relations) {
      if (!("concept" in relation)) continue;
      for (const direction of ["from", "to"] as const) {
        const end = relation[direction];
        if (!("node" in end.at) || end.at.node !== id || (policy === "icom" && end.tunnelBelow)) continue;
        const role = parent.notation === "DFD" ? (direction === "from" ? "out" : "in") : icom[end.at.side];
        const binding = { id: `${child.id}-binding-${end.id}`, parent: end.id, role, order: end.order } as const;
        if (policy !== "icom" && (role === "M" || role === "C")) {
          split.bindings.push({ ...binding, state: "excluded", reason: "Управление или ресурс остаётся на родительском уровне." });
          continue;
        }
        const outgoing = direction === "from";
        const isOperation = ({ kind }: DiagramInput["nodes"][number]) => kind === "activity" || kind === "process" || kind === "uow";
        const targetNode = outgoing ? child.nodes.findLast(isOperation) : child.nodes.find(isOperation);
        if (!targetNode) throw new Error(`Missing operation on ${child.id}`);
        const side = policy === "icom" ? end.at.side : outgoing ? "right" : "left";
        if (policy === "toIdef3") {
          split.bindings.push({ ...binding, state: "bound", targets: [{ node: targetNode.id }] });
        } else {
          const edge = boundary(child, end.id, side, relation.concept, end.order);
          split.bindings.push({ ...binding, state: "bound", targets: [edge] });
          const port = at(targetNode.id, side);
          const link = connect(child, end.id, outgoing ? port : edge, outgoing ? edge : port, relation.concept);
          link[outgoing ? "from" : "to"].order = end.order;
        }
      }
    }
  }

  function dfd(key: string, name: string, parent: DiagramInput, owner: string) {
    const d = diagram(key, "DFD", name);
    const isMarket = key === "market";
    const external = node(d, "external", { kind: "external", concept: concept("players", "Игроки и сообщество", "external") });
    const first = node(d, "capture", { kind: "process", name: isMarket ? "Собрать отзывы и открытые данные о рынке" : "Собрать и очистить входные данные" });
    const store = node(d, "store", { kind: "store", concept: concept("observations", "База наблюдений и отзывов", "store") });
    const last = node(d, "report", { kind: "process", name: "Сопоставить наблюдения и подготовить рекомендации" });
    const archive = node(d, "archive", { kind: "store", concept: concept("archive", "Архив проверенных сводок", "store") });
    const observations = concept("feedback", "Отзывы игроков и наблюдения");
    const report = concept("report", "Проверенные рекомендации для команды");
    for (const [a, b, flow] of [
      [external, first, observations], [first, store, observations], [store, last, observations],
      [last, archive, report], [archive, first, report], [first, external, report],
    ] as const) connect(d, `data-${d.relations.length}`, at(a, "right"), at(b, "left"), flow);
    bind(parent, owner, d, parent.notation === "DFD" ? "balance" : "toDfd");
    if (isMarket) {
      if (variant === "draft") connect(d, "draft-store", at(store, "right"), at(archive, "left"), observations);
      dfd("samples", "Проверка источников рыночных данных", d, last);
    }
  }

  function scenario(key: string, name: string, parent: DiagramInput, owner: string) {
    const d = diagram(key, "IDEF3", name);
    const actions = key === "launch"
      ? ["Принять решение о готовности к публикации", "Подготовить страницу магазина", "Согласовать объявление и материалы для сообщества", "Подтвердить дату и опубликовать игру"]
      : ["Проверить описание и локализации", "Согласовать скриншоты и трейлер", "Подтвердить материалы страницы"];
    const ids = actions.map((name, index) => node(d, index, {
      kind: "uow", name, context: "Публикация в магазине", elaboration: "Проверить данные перед передачей.\nЗадокументировать принятое решение.",
    }));
    const step = (id: string, from: string, to: string) => connect(d, id, at(from, "right"), at(to, "left"), "");
    if (key === "launch") {
      const fork = node(d, "fork", { kind: "junction", op: "andAsync", intent: "out" });
      const join = node(d, "join", { kind: "junction", op: "andAsync", intent: "in" });
      for (const [i, [from, to]] of ([[item(ids[0]), fork], [fork, item(ids[1])], [fork, item(ids[2])], [item(ids[1]), join], [item(ids[2]), join], [join, item(ids[3])]] as const).entries()) {
        step(`step-${i}`, from, to);
      }
      const referent = node(d, "referent", { kind: "referent", name: "Комплект поставки", target: { diagram: "q-package" } });
      step("reference", item(ids[0]), referent);
      if (variant === "draft") step("draft-branch", item(ids[0]), item(ids[2]));
      scenario("store-page", "Проверка материалов страницы магазина", d, item(ids[1]));
    } else {
      ids.slice(1).forEach((id, index) => step(`step-${index}`, item(ids[index]), id));
    }
    bind(parent, owner, d, parent.notation === "IDEF3" ? "scenario" : "toIdef3");
  }

  function idef0(key: Idef0Key, name: string, parent: DiagramInput, owner: string) {
    const d = diagram(key, "IDEF0", name);
    const tasks = spec[key].map((item) => item.split(":"));
    const ids = tasks.map(([task = ""], i) => node(d, i, { kind: "activity", name: task }));
    if (key === "production") {
      const network = `${d.id}-network-fork-join`;
      const branch = `${network}-branch`;
      const join = `${network}-join`;
      d.networks.push({ id: network, vertices: [{ id: branch, kind: "branch" }, { id: join, kind: "join" }] });
      presentation.anchors[branch] = { x: 335, y: 195 };
      presentation.anchors[join] = { x: 825, y: 325 };
      const brief = concept("production-brief", "Утверждённый технический дизайн");
      const assets = concept("assets", "Готовые игровые ассеты и механика");
      const branches: [Attachment, Attachment, string][] = [
        [at(item(ids[0]), "right"), { vertex: branch }, brief],
        [{ vertex: branch }, at(item(ids[1]), "left"), brief],
        [{ vertex: branch }, at(item(ids[2]), "left"), brief],
        [at(item(ids[1]), "right"), { vertex: join }, concept("mechanics", "Реализованная механика")],
        [at(item(ids[2]), "right"), { vertex: join }, concept("art", "Графические и звуковые ресурсы")],
        [{ vertex: join }, at(item(ids[3]), "left"), assets],
      ];
      branches.forEach(([from, to, flow], i) => connect(d, `topology-${i}`, from, to, flow, network));
      connect(d, "assembly", at(item(ids[3]), "right"), at(item(ids[4]), "left"), assets);
    } else {
      ids.slice(1).forEach((id, i) => {
        const flow = concept(`${key}-result-${i}`, `Результат этапа «${item(tasks[i])[0]}»`);
        const source = variant === "draft" && key === "qa" && i === 0 ? "left" : "right";
        connect(d, `sequence-${i}`, at(item(ids[i]), source), at(id, "left"), flow);
      });
    }

    bind(parent, owner, d, "icom");
    if (key === "lifecycle") {
      const interfaceEnd = boundary(d, "tooling", "bottom", mechanism, 0);
      const lastBoundary = item(d.boundaries.at(-1));
      lastBoundary.tunnelAbove = true;
      connect(d, "local-tooling", interfaceEnd, at(item(ids[1]), "bottom"), mechanism);
      const edited = item(d.relations[0]);
      presentation.endOffsets[edited.from.id] = 0.42;
      presentation.relations[edited.id] = { waypoints: [{ x: 335, y: 195 }, { x: 335, y: 266 }], labelAt: { x: 349, y: 225 } };
      presentation.styles[edited.id] = { stroke: "#3155A4", lineWidth: 2 };
    }
    tasks.forEach(([task = "", child = ""], i) => {
      if (isIdef0Key(child)) idef0(child, task, d, item(ids[i]));
      else if (child === "market" || child === "telemetry") dfd(child, task, d, item(ids[i]));
      else if (child === "launch") scenario(child, task, d, item(ids[i]));
    });
  }

  const root = diagram("context", "IDEF0", title);
  const main = node(root, "a0", { kind: "activity", name: title });
  const contextFlows: [Side, string][] = [["left", input], ["top", control], ["right", output], ["bottom", mechanism]];
  for (const [side, flow] of contextFlows) {
    const edge = boundary(root, side, side, flow, 0);
    const port = at(main, side);
    const relation = connect(root, side, side === "right" ? port : edge, side === "right" ? edge : port, flow);
    if (side === "bottom") relation.to.tunnelBelow = true;
  }
  idef0("lifecycle", "Жизненный цикл разработки компьютерной игры", root, main);

  const raw: Input = {
    format: PROJECT_FORMAT, schemaVersion: SCHEMA_VERSION, appVersion: "0.1.0",
    id: variant === "draft" ? "q-project-draft" : "q-project-baseline", revision: 0,
    meta: { title: variant === "draft" ? `${title} — нарушения нотации` : title, createdAt: date, updatedAt: date },
    models: [model], presentation,
  };
  const result = decodeProject(raw);
  if (!result.ok) throw new Error(`Qualification fixture failed v1 decoding: ${JSON.stringify(result.error)}`);
  return result.value;
}
