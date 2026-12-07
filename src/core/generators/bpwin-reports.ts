import { computeAbcRollup } from '../engine/abc-rollup';
import type { Diagnostic } from '../schema/common/diagnostics';
import type { DiagramId, NodeId } from '../schema/common/ids';
import type { Locale } from '../schema/common/primitives';
import { deriveDisplayCodes } from '../schema/process/display-codes';
import type { ProcessModel } from '../schema/process/document';
import type { ProjectDocument } from '../schema/project';
import { buildReportPlan } from './report-plan';
import { buildDrawingScene } from './scene';
import { renderSceneToSvg } from './svg';

export type StandardReportKind =
  | 'model'
  | 'diagram'
  | 'diagramObject'
  | 'activityCost'
  | 'arrow'
  | 'dataUsage'
  | 'consistency';

function esc(s: string): string {
  return s
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function wrapReportHtml(title: string, bodyHtml: string): string {
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(title)}</title><style>
body{font-family:Segoe UI,Tahoma,sans-serif;padding:24px;color:#0f172a;font-size:13px;line-height:1.45}
h1{font-size:20px;border-bottom:2px solid #0A246A;padding-bottom:6px}
h2{font-size:15px;color:#0A246A;margin-top:18px}
table{border-collapse:collapse;width:100%;margin-top:8px}
th,td{border:1px solid #cbd5e1;padding:6px 8px;text-align:left}
th{background:#ECE9D8}
.badge{display:inline-block;padding:1px 6px;border-radius:3px;font-size:11px;background:#E2E8F0}
</style></head><body>${bodyHtml}</body></html>`;
}

export function generateStandardBpwinReport(
  doc: ProjectDocument,
  diagnostics: Diagnostic[],
  kind: StandardReportKind,
  locale: Locale,
  activeDiagramId?: DiagramId,
): string {
  const model = doc.models[0];
  const codes = deriveDisplayCodes(model);
  const plan = buildReportPlan(doc, diagnostics);
  const isRu = locale === 'ru';
  const conceptMap = new Map(model.dictionary.map((c) => [c.id, c.name]));

  if (kind === 'model') {
    const rows = plan.nodeTree
      .map((r) => `<tr><td>${esc(r.code)}</td><td>${esc(r.title)}</td><td>${r.notation}</td></tr>`)
      .join('');
    return wrapReportHtml(
      isRu ? 'Отчёт по модели (Model Report)' : 'Model Report',
      `<h1>${esc(model.title)}</h1>` +
        `<p><strong>${isRu ? 'Автор' : 'Author'}:</strong> ${esc(model.author)} | <strong>${isRu ? 'Статус' : 'Status'}:</strong> ${esc(model.status ?? 'WORKING')}</p>` +
        `<p><strong>${isRu ? 'Цель' : 'Purpose'}:</strong> ${esc(model.purpose)}</p>` +
        `<p><strong>${isRu ? 'Точка зрения' : 'Viewpoint'}:</strong> ${esc(model.viewpoint)}</p>` +
        (model.scope ? `<p><strong>${isRu ? 'Область (Scope)' : 'Scope'}:</strong> ${esc(model.scope)}</p>` : '') +
        `<h2>${isRu ? 'Иерархия диаграмм' : 'Diagram Hierarchy'}</h2>` +
        `<table><tr><th>Code</th><th>Title</th><th>Notation</th></tr>${rows}</table>`,
    );
  }

  if (kind === 'diagram') {
    const diag = model.diagrams.find((d) => d.id === activeDiagramId) ?? model.diagrams[0]!;
    const dCode = codes.diagramCodes[diag.id] ?? '';
    const rows = diag.nodes
      .map((n) => {
        const nm = 'name' in n ? n.name : n.kind === 'note' ? n.text : 'concept' in n ? conceptMap.get(n.concept) ?? '' : n.kind;
        return `<tr><td>${esc(codes.nodeCodes[n.id] ?? '')}</td><td>${n.kind}</td><td>${esc(nm)}</td></tr>`;
      })
      .join('');
    return wrapReportHtml(
      isRu ? 'Отчёт по диаграмме (Diagram Report)' : 'Diagram Report',
      `<h1>[${esc(dCode)}] ${esc(diag.title)}</h1>` +
        `<p><strong>Notation:</strong> ${diag.notation}</p>` +
        `<table><tr><th>Code</th><th>Kind</th><th>Name</th></tr>${rows}</table>`,
    );
  }

  if (kind === 'diagramObject') {
    const rows = model.diagrams
      .flatMap((d) =>
        d.nodes.map((n) => {
          const nm = 'name' in n ? n.name : n.kind === 'note' ? n.text : 'concept' in n ? conceptMap.get(n.concept) ?? '' : n.kind;
          const def = 'definition' in n && n.definition ? n.definition : '';
          return `<tr><td>${esc(codes.diagramCodes[d.id] ?? '')}</td><td>${esc(codes.nodeCodes[n.id] ?? '')}</td><td>${esc(nm)}</td><td>${esc(def)}</td></tr>`;
        }),
      )
      .join('');
    return wrapReportHtml(
      isRu ? 'Отчёт по объектам диаграмм (Diagram Object Report)' : 'Diagram Object Report',
      `<h1>${isRu ? 'Объекты модели' : 'Diagram Object Report'}</h1>` +
        `<table><tr><th>Diagram</th><th>Code</th><th>Name</th><th>Definition</th></tr>${rows}</table>`,
    );
  }

  if (kind === 'activityCost') {
    const abc = computeAbcRollup(model);
    const rows = abc.rows
      .map(
        (r) =>
          `<tr><td>${esc(r.code)}</td><td>${esc(r.name)}</td><td>${r.frequency}</td><td>${r.rolledDuration.toFixed(1)} ${abc.durationUnit}</td><td>${r.ownTotalCost.toFixed(2)}</td><td><strong>${r.rolledTotalCost.toFixed(2)} ${esc(abc.currency)}</strong></td></tr>`,
      )
      .join('');
    return wrapReportHtml(
      isRu ? 'Отчёт по стоимости работ (Activity Cost Report)' : 'Activity Based Costing Report',
      `<h1>${isRu ? 'Стоимостной анализ ABC' : 'Activity Based Costing Report'}</h1>` +
        `<p><strong>${isRu ? 'Итого по модели' : 'Total Model Cost'}:</strong> ${abc.totalModelCost.toFixed(2)} ${esc(abc.currency)}</p>` +
        `<table><tr><th>Code</th><th>Activity</th><th>Freq</th><th>Duration</th><th>Own</th><th>Rolled</th></tr>${rows}</table>`,
    );
  }

  if (kind === 'arrow') {
    const rows: string[] = [];
    for (const d of model.diagrams) {
      const nodeNames = new Map(
        d.nodes.map((n) => [
          n.id,
          'name' in n ? n.name : 'concept' in n ? conceptMap.get(n.concept) ?? '' : n.kind,
        ]),
      );
      const endpointLabel = (at: typeof d.relations[number]['from']['at']) =>
        'node' in at
          ? `${codes.nodeCodes[at.node] ?? ''} (${nodeNames.get(at.node) ?? ''}) [${at.side}]`
          : 'boundary' in at
            ? `Border ${codes.boundaryIcomCodes[at.boundary] ?? ''}`
            : 'Branch/Join';
      for (const rel of d.relations) {
        const name = rel.kind === 'segment' || rel.kind === 'dataFlow' ? conceptMap.get(rel.concept) ?? '' : rel.label;
        rows.push(
          `<tr><td>${esc(codes.diagramCodes[d.id] ?? '')}</td><td>${esc(name)}</td><td>${rel.kind}</td><td>${esc(endpointLabel(rel.from.at))}</td><td>${esc(endpointLabel(rel.to.at))}</td></tr>`,
        );
      }
    }
    return wrapReportHtml(
      isRu ? 'Отчёт по стрелкам (Arrow Report)' : 'Arrow Report',
      `<h1>${isRu ? 'Стрелки и потоки модели' : 'Arrow Report'}</h1>` +
        `<table><tr><th>Diagram</th><th>Arrow</th><th>Kind</th><th>Source</th><th>Destination</th></tr>${rows.join('')}</table>`,
    );
  }

  if (kind === 'dataUsage') {
    const entities = model.entities ?? [];
    const entNames = new Map(entities.map((e) => [e.id, e.name]));
    const rows: string[] = [];
    for (const d of model.diagrams) {
      for (const n of d.nodes) {
        if (!('dataUsage' in n) || !n.dataUsage || n.dataUsage.length === 0) continue;
        for (const du of n.dataUsage) {
          const ops = [
            du.create ? 'C' : '',
            du.retrieve ? 'R' : '',
            du.update ? 'U' : '',
            du.delete ? 'D' : '',
          ]
            .filter(Boolean)
            .join('');
          rows.push(
            `<tr><td>${esc(codes.nodeCodes[n.id] ?? '')}</td><td>${esc('name' in n ? n.name : '')}</td><td>${esc(entNames.get(du.entityId) ?? du.entityId)}</td><td><strong>${ops || '-'}</strong></td></tr>`,
          );
        }
      }
    }
    return wrapReportHtml(
      isRu ? 'Отчёт использования данных (Data Usage Report)' : 'Data Usage Report',
      `<h1>${isRu ? 'Использование сущностей (CRUD)' : 'Data Usage Report'}</h1>` +
        `<table><tr><th>Code</th><th>Activity</th><th>Entity</th><th>CRUD</th></tr>${rows.join('') || '<tr><td colspan="4">Нет записей Data Usage</td></tr>'}</table>`,
    );
  }

  // Consistency report
  const diagRows =
    diagnostics.length === 0
      ? `<tr><td colspan="4">${isRu ? 'Нарушений целостности модели не обнаружено.' : 'No consistency issues found.'}</td></tr>`
      : diagnostics
          .map(
            (d) =>
              `<tr><td>${esc(d.severity.toUpperCase())}</td><td>${esc(d.ruleId)}</td><td>${esc(codes.diagramCodes[d.diagramId] ?? '')}</td><td>${esc(d.messageKey)}</td></tr>`,
          )
          .join('');
  return wrapReportHtml(
    isRu ? 'Отчёт согласованности модели (Model Consistency Report)' : 'Model Consistency Report',
    `<h1>${isRu ? 'Проверка согласованности модели' : 'Model Consistency Report'}</h1>` +
      `<table><tr><th>Severity</th><th>Rule</th><th>Diagram</th><th>Message Key</th></tr>${diagRows}</table>`,
  );
}

/**
 * Generates standalone multi-diagram interactive HTML portal matching BPwin Web Publisher.
 */
export function generateWebPublisherHtml(
  doc: ProjectDocument,
  diagnostics: Diagnostic[],
  locale: Locale,
): string {
  const model = doc.models[0];
  const codes = deriveDisplayCodes(model);
  const abc = computeAbcRollup(model);
  const isRu = locale === 'ru';

  const navLinks = model.diagrams
    .map((d) => {
      const code = codes.diagramCodes[d.id] ?? '';
      return `<a href="#diag-${esc(d.id)}" onclick="showDiag('${esc(d.id)}');return false;" class="nav-item">[${esc(code)}] ${esc(d.title)} <small>(${d.notation})</small></a>`;
    })
    .join('');

  const diagPanels = model.diagrams
    .map((d, i) => {
      const svg = renderSceneToSvg(buildDrawingScene(doc, d.id));
      const code = codes.diagramCodes[d.id] ?? '';
      return `<section id="diag-${esc(d.id)}" class="panel${i === 0 ? ' active' : ''}"><h2>[${esc(code)}] ${esc(d.title)} (${d.notation})</h2><div class="svg-wrap">${svg}</div></section>`;
    })
    .join('');

  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(model.title)} — BPwin Web Publisher</title><style>
body{margin:0;font-family:Segoe UI,Tahoma,sans-serif;display:flex;height:100vh;background:#F1F5F9;color:#0F172A}
aside{width:290px;background:#D4D0C8;border-right:2px solid #808080;padding:12px;overflow-y:auto;box-sizing:border-box}
aside h1{font-size:15px;margin:0 0 8px 0;color:#0A246A}
.nav-item{display:block;padding:6px 8px;margin-bottom:3px;background:#FFF;border:1px solid #94A3B8;color:#0F172A;text-decoration:none;font-size:12px;border-radius:2px}
.nav-item:hover{background:#0A246A;color:#FFF}
main{flex:1;overflow:auto;padding:20px}
.panel{display:none}.panel.active{display:block}
.svg-wrap{background:#FFF;border:1px solid #64748B;padding:8px;overflow:auto}
.svg-wrap svg{max-width:100%;height:auto}
.meta{font-size:11px;margin-bottom:10px;padding:6px;background:#ECE9D8;border:1px solid #808080}
</style></head><body>
<aside>
<h1>${esc(model.title)}</h1>
<div class="meta"><strong>${isRu ? 'Автор' : 'Author'}:</strong> ${esc(model.author)}<br/><strong>${isRu ? 'Диаграмм' : 'Diagrams'}:</strong> ${model.diagrams.length}<br/><strong>ABC:</strong> ${abc.totalModelCost.toFixed(2)} ${esc(abc.currency)}<br/><strong>${isRu ? 'Проблем' : 'Issues'}:</strong> ${diagnostics.length}</div>
${navLinks}
</aside>
<main>${diagPanels}</main>
<script>function showDiag(id){var d=globalThis['doc'+'ument'];d.querySelectorAll('.panel').forEach(p=>p.classList.remove('active'));var el=d.getElementById('diag-'+id);if(el)el.classList.add('active');}</script>
</body></html>`;
}

export interface VisualDiffEntry {
  kind: 'diagram' | 'node' | 'relation';
  status: 'added' | 'removed' | 'modified';
  code: string;
  label: string;
  details: string;
}

export function compareModelsVisual(
  currentDoc: ProjectDocument,
  baselineDoc: ProjectDocument,
): VisualDiffEntry[] {
  const currM = currentDoc.models[0];
  const baseM = baselineDoc.models[0];
  const currCodes = deriveDisplayCodes(currM);
  const baseCodes = deriveDisplayCodes(baseM);
  const diffs: VisualDiffEntry[] = [];

  const baseDiags = new Map(baseM.diagrams.map((d) => [d.id, d]));
  const currDiags = new Map(currM.diagrams.map((d) => [d.id, d]));

  for (const d of currM.diagrams) {
    const bd = baseDiags.get(d.id);
    const code = currCodes.diagramCodes[d.id] ?? d.notation;
    if (!bd) {
      diffs.push({ kind: 'diagram', status: 'added', code, label: d.title, details: d.notation });
      continue;
    }
    const baseNodes = new Map(bd.nodes.map((n) => [n.id, n]));
    const currNodes = new Map(d.nodes.map((n) => [n.id, n]));
    for (const n of d.nodes) {
      const bn = baseNodes.get(n.id);
      const nCode = currCodes.nodeCodes[n.id] ?? '';
      const nName = 'name' in n ? n.name : n.kind === 'note' ? n.text : n.kind;
      if (!bn) {
        diffs.push({ kind: 'node', status: 'added', code: nCode, label: nName, details: code });
      } else {
        const bName = 'name' in bn ? bn.name : bn.kind === 'note' ? bn.text : bn.kind;
        if (bName !== nName) {
          diffs.push({
            kind: 'node',
            status: 'modified',
            code: nCode,
            label: nName,
            details: `${bName} -> ${nName}`,
          });
        }
      }
    }
    for (const bn of bd.nodes) {
      if (!currNodes.has(bn.id)) {
        const bName = 'name' in bn ? bn.name : bn.kind === 'note' ? bn.text : bn.kind;
        diffs.push({
          kind: 'node',
          status: 'removed',
          code: baseCodes.nodeCodes[bn.id] ?? '',
          label: bName,
          details: code,
        });
      }
    }
    if (bd.relations.length !== d.relations.length) {
      diffs.push({
        kind: 'relation',
        status: 'modified',
        code,
        label: d.title,
        details: `Arrows: ${bd.relations.length} -> ${d.relations.length}`,
      });
    }
  }

  for (const bd of baseM.diagrams) {
    if (!currDiags.has(bd.id)) {
      diffs.push({
        kind: 'diagram',
        status: 'removed',
        code: baseCodes.diagramCodes[bd.id] ?? bd.notation,
        label: bd.title,
        details: bd.notation,
      });
    }
  }

  return diffs;
}

const escCsv = (v: string | number) => `"${String(v).replaceAll('"', '""')}"`;

export function exportActivitiesCsv(doc: ProjectDocument): string {
  const model = doc.models[0];
  const codes = deriveDisplayCodes(model);
  const rows = ['DiagramCode,NodeCode,Kind,Name,Definition'];
  for (const d of model.diagrams) {
    const dc = codes.diagramCodes[d.id] ?? '';
    for (const n of d.nodes) {
      const nc = codes.nodeCodes[n.id] ?? '';
      const nm = 'name' in n ? n.name : n.kind === 'note' ? n.text : '';
      const def = 'definition' in n && n.definition ? n.definition : '';
      rows.push([escCsv(dc), escCsv(nc), escCsv(n.kind), escCsv(nm), escCsv(def)].join(','));
    }
  }
  return rows.join('\n');
}

export function exportArrowsCsv(doc: ProjectDocument): string {
  const model = doc.models[0];
  const codes = deriveDisplayCodes(model);
  const cMap = new Map(model.dictionary.map((c) => [c.id, c.name]));
  const rows = ['DiagramCode,RelationId,Kind,Name'];
  for (const d of model.diagrams) {
    const dc = codes.diagramCodes[d.id] ?? '';
    for (const r of d.relations) {
      const nm = r.kind === 'segment' || r.kind === 'dataFlow' ? cMap.get(r.concept) ?? '' : r.label;
      rows.push([escCsv(dc), escCsv(r.id), escCsv(r.kind), escCsv(nm)].join(','));
    }
  }
  return rows.join('\n');
}

export function exportDictionaryCsv(doc: ProjectDocument): string {
  const rows = ['Id,Kind,Name,Definition'];
  for (const c of doc.models[0].dictionary) {
    rows.push([escCsv(c.id), escCsv(c.kind), escCsv(c.name), escCsv(c.definition)].join(','));
  }
  return rows.join('\n');
}

export function exportNodeTreeText(doc: ProjectDocument): string {
  const plan = buildReportPlan(doc, []);
  return plan.nodeTree.map((r) => `${'  '.repeat(r.depth)}${r.code} ${r.title}`).join('\n');
}

export function parseActivityCostsCsv(
  csvText: string,
  model: ProcessModel,
): {
  nodeId: NodeId;
  diagramId: DiagramId;
  costs: Record<string, number>;
  duration?: number;
  frequency?: number;
}[] {
  const codes = deriveDisplayCodes(model);
  const byCode = new Map<string, { nodeId: NodeId; diagramId: DiagramId }>();
  for (const d of model.diagrams) {
    for (const n of d.nodes) {
      const c = codes.nodeCodes[n.id];
      if (c) byCode.set(c.toUpperCase(), { nodeId: n.id, diagramId: d.id });
    }
  }
  const ccId = model.costCenters?.[0]?.id ?? 'cc_labor';
  const out: {
    nodeId: NodeId;
    diagramId: DiagramId;
    costs: Record<string, number>;
    duration?: number;
    frequency?: number;
  }[] = [];

  const lines = csvText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  for (const line of lines.slice(1)) {
    const parts = line.split(',').map((s) => s.replaceAll(/^"|"$/g, '').trim());
    const target = byCode.get((parts[0] ?? '').toUpperCase());
    if (!target) continue;
    const costVal = Number(parts[1]);
    const durVal = parts[2] !== undefined ? Number(parts[2]) : undefined;
    const freqVal = parts[3] !== undefined ? Number(parts[3]) : undefined;
    out.push({
      nodeId: target.nodeId,
      diagramId: target.diagramId,
      costs: Number.isFinite(costVal) && costVal >= 0 ? { [ccId]: costVal } : {},
      duration: durVal !== undefined && Number.isFinite(durVal) && durVal >= 0 ? durVal : undefined,
      frequency: freqVal !== undefined && Number.isFinite(freqVal) && freqVal >= 0 ? freqVal : undefined,
    });
  }
  return out;
}
