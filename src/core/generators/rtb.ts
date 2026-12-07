import { computeAbcRollup } from '../engine/abc-rollup';
import type { Diagnostic } from '../schema/common/diagnostics';
import type { Locale } from '../schema/common/primitives';
import { deriveDisplayCodes } from '../schema/process/display-codes';
import type { ProjectDocument } from '../schema/project';
import { buildReportPlan } from './report-plan';

export interface RtbSectionConfig {
  overview: boolean;
  nodeTree: boolean;
  activities: boolean;
  dictionary: boolean;
  abc: boolean;
  roles: boolean;
  udps: boolean;
  elaborations: boolean;
  diagnostics: boolean;
}

export const DEFAULT_RTB_CONFIG: RtbSectionConfig = {
  overview: true,
  nodeTree: true,
  activities: true,
  dictionary: true,
  abc: true,
  roles: true,
  udps: true,
  elaborations: true,
  diagnostics: true,
};

function escHtml(s: string): string {
  return s
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function toRtfUnicode(text: string): string {
  let out = '';
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    if (code === 10) {
      out += '\\par\n';
    } else if (code === 92 || code === 123 || code === 125) {
      out += `\\${text[i]}`;
    } else if (code < 128) {
      out += text[i];
    } else {
      const signed = code > 32767 ? code - 65536 : code;
      out += `\\u${signed}?`;
    }
  }
  return out;
}

export function generateRtbHtml(
  doc: ProjectDocument,
  diagnostics: Diagnostic[],
  cfg: RtbSectionConfig,
  locale: Locale,
): string {
  const model = doc.models[0];
  const codes = deriveDisplayCodes(model);
  const plan = buildReportPlan(doc, diagnostics);
  const abc = computeAbcRollup(model);
  const roleMap = new Map((model.roles ?? []).map((r) => [r.id, r.name]));
  const isRu = locale === 'ru';

  const sections: string[] = [];

  if (cfg.overview) {
    sections.push(
      `<h1>${escHtml(plan.modelTitle)}</h1>` +
        `<p><strong>${isRu ? 'Автор' : 'Author'}:</strong> ${escHtml(plan.author)} | ` +
        `<strong>${isRu ? 'Ревизия' : 'Revision'}:</strong> ${plan.revision}</p>` +
        `<p><strong>${isRu ? 'Цель' : 'Purpose'}:</strong> ${escHtml(plan.purpose)}</p>` +
        `<p><strong>${isRu ? 'Точка зрения' : 'Viewpoint'}:</strong> ${escHtml(plan.viewpoint)}</p>`,
    );
  }

  if (cfg.nodeTree) {
    const rows = plan.nodeTree
      .map(
        (r) =>
          `<tr><td><code>${escHtml(r.code)}</code></td><td style="padding-left:${r.depth * 18 + 6}px">${escHtml(r.title)}</td><td>${escHtml(r.notation)}</td></tr>`,
      )
      .join('');
    sections.push(
      `<h2>${isRu ? 'Иерархия диаграмм (Node Tree)' : 'Diagram Hierarchy (Node Tree)'}</h2>` +
        `<table><thead><tr><th>${isRu ? 'Код' : 'Code'}</th><th>${isRu ? 'Название' : 'Title'}</th><th>${isRu ? 'Нотация' : 'Notation'}</th></tr></thead><tbody>${rows}</tbody></table>`,
    );
  }

  if (cfg.activities) {
    const rows = model.diagrams
      .flatMap((d) =>
        d.nodes
          .filter((n) => n.kind === 'activity' || n.kind === 'process' || n.kind === 'uow')
          .map(
            (n) =>
              `<tr><td><code>${escHtml(codes.nodeCodes[n.id] ?? '')}</code></td><td>${escHtml('name' in n ? n.name : '')}</td><td>${escHtml('roleId' in n && n.roleId ? roleMap.get(n.roleId) ?? n.roleId : '-')}</td><td>${escHtml('definition' in n ? n.definition ?? '' : '')}</td></tr>`,
          ),
      )
      .join('');
    sections.push(
      `<h2>${isRu ? 'Работы и процессы' : 'Activities & Processes'}</h2>` +
        `<table><thead><tr><th>${isRu ? 'Номер' : 'Number'}</th><th>${isRu ? 'Имя' : 'Name'}</th><th>${isRu ? 'Роль' : 'Role'}</th><th>${isRu ? 'Определение' : 'Definition'}</th></tr></thead><tbody>${rows}</tbody></table>`,
    );
  }

  if (cfg.dictionary) {
    const rows = plan.dictionary
      .map(
        (d) =>
          `<tr><td>${escHtml(d.kind)}</td><td>${escHtml(d.name)}</td><td>${escHtml(d.definition)}</td><td>${escHtml(d.occurrences.join(', '))}</td></tr>`,
      )
      .join('');
    sections.push(
      `<h2>${isRu ? 'Словарь стрелок и объектов' : 'Arrow & Object Dictionary'}</h2>` +
        `<table><thead><tr><th>${isRu ? 'Тип' : 'Kind'}</th><th>${isRu ? 'Имя' : 'Name'}</th><th>${isRu ? 'Определение' : 'Definition'}</th><th>${isRu ? 'Вхождения' : 'Occurrences'}</th></tr></thead><tbody>${rows}</tbody></table>`,
    );
  }

  if (cfg.abc) {
    const rows = abc.rows
      .map(
        (r) =>
          `<tr><td><code>${escHtml(r.code)}</code></td><td>${escHtml(r.name)}</td><td>${r.frequency}</td><td>${r.rolledDuration.toFixed(1)} ${abc.durationUnit}</td><td><strong>${r.rolledTotalCost.toFixed(2)} ${escHtml(abc.currency)}</strong></td></tr>`,
      )
      .join('');
    sections.push(
      `<h2>${isRu ? 'Функционально-стоимостной анализ (ABC)' : 'Activity-Based Costing (ABC)'}</h2>` +
        `<p><strong>${isRu ? 'Итого по модели' : 'Model Total'}:</strong> ${abc.totalModelCost.toFixed(2)} ${escHtml(abc.currency)}</p>` +
        `<table><thead><tr><th>${isRu ? 'Код' : 'Code'}</th><th>${isRu ? 'Работа' : 'Activity'}</th><th>${isRu ? 'Частота' : 'Freq'}</th><th>${isRu ? 'Длит.' : 'Duration'}</th><th>${isRu ? 'Суммарная стоимость' : 'Rolled Cost'}</th></tr></thead><tbody>${rows}</tbody></table>`,
    );
  }

  if (cfg.roles && (model.roles ?? []).length > 0) {
    const rows = (model.roles ?? [])
      .map((r) => `<tr><td>${escHtml(r.name)}</td><td>${escHtml(r.definition)}</td></tr>`)
      .join('');
    sections.push(
      `<h2>${isRu ? 'Роли и организационные единицы' : 'Roles & Swim Lanes'}</h2>` +
        `<table><thead><tr><th>${isRu ? 'Роль' : 'Role'}</th><th>${isRu ? 'Описание' : 'Definition'}</th></tr></thead><tbody>${rows}</tbody></table>`,
    );
  }

  if (cfg.udps && (model.udpDefinitions ?? []).length > 0) {
    const defs = model.udpDefinitions ?? [];
    const rows = model.diagrams
      .flatMap((d) =>
        d.nodes
          .filter((n) => 'udps' in n && n.udps && Object.keys(n.udps).length > 0)
          .map((n) => {
            const vals = defs
              .filter((u) => 'udps' in n && n.udps?.[u.id] !== undefined)
              .map((u) => `${u.name}: ${String((n as { udps?: Record<string, unknown> }).udps?.[u.id])}`)
              .join('; ');
            return `<tr><td><code>${escHtml(codes.nodeCodes[n.id] ?? '')}</code></td><td>${escHtml('name' in n ? n.name : '')}</td><td>${escHtml(vals)}</td></tr>`;
          }),
      )
      .join('');
    sections.push(
      `<h2>${isRu ? 'Пользовательские свойства (UDP)' : 'User-Defined Properties (UDP)'}</h2>` +
        `<table><thead><tr><th>${isRu ? 'Код' : 'Code'}</th><th>${isRu ? 'Объект' : 'Object'}</th><th>UDP</th></tr></thead><tbody>${rows}</tbody></table>`,
    );
  }

  if (cfg.elaborations) {
    const uows = model.diagrams.flatMap((d) => d.nodes.filter((n) => n.kind === 'uow'));
    if (uows.length > 0) {
      const rows = uows
        .map(
          (u) =>
            `<tr><td>${escHtml(u.name)}</td><td>${escHtml(u.elaborationDetails?.objects ?? '')}</td><td>${escHtml(u.elaborationDetails?.facts ?? '')}</td><td>${escHtml(u.elaborationDetails?.constraints ?? '')}</td><td>${escHtml(u.elaborationDetails?.description ?? u.elaboration)}</td></tr>`,
        )
        .join('');
      sections.push(
        `<h2>IDEF3 UOW Elaboration</h2>` +
          `<table><thead><tr><th>UOW</th><th>Objects</th><th>Facts</th><th>Constraints</th><th>Description</th></tr></thead><tbody>${rows}</tbody></table>`,
      );
    }
  }

  if (cfg.diagnostics) {
    const rows = diagnostics
      .map(
        (d) =>
          `<tr><td>${escHtml(d.severity)}</td><td><code>${escHtml(d.ruleId)}</code></td><td>${escHtml(codes.diagramCodes[d.diagramId] ?? d.diagramId)}</td><td>${escHtml(d.messageKey)}</td></tr>`,
      )
      .join('');
    sections.push(
      `<h2>${isRu ? 'Диагностика модели' : 'Model Diagnostics'} (${diagnostics.length})</h2>` +
        `<table><thead><tr><th>${isRu ? 'Уровень' : 'Severity'}</th><th>${isRu ? 'Правило' : 'Rule'}</th><th>${isRu ? 'Диаграмма' : 'Diagram'}</th><th>${isRu ? 'Код сообщения' : 'Message'}</th></tr></thead><tbody>${rows}</tbody></table>`,
    );
  }

  return `<!DOCTYPE html>
<html lang="${locale}">
<head>
<meta charset="UTF-8"/>
<title>${escHtml(plan.modelTitle)}</title>
<style>
body{font-family:"Inter","Segoe UI",sans-serif;margin:28px;color:#0f172a;font-size:13px;line-height:1.45}
h1{color:#0a246a;border-bottom:2px solid #0a246a;padding-bottom:6px}
h2{color:#1e293b;margin-top:22px;border-bottom:1px solid #cbd5e1;padding-bottom:4px}
table{border-collapse:collapse;width:100%;margin-top:8px}
th,td{border:1px solid #cbd5e1;padding:6px 8px;text-align:left;vertical-align:top}
th{background:#ece9d8;font-weight:600}
</style>
</head>
<body>${sections.join('\n')}</body>
</html>`;
}

export function generateRtbRtf(
  doc: ProjectDocument,
  diagnostics: Diagnostic[],
  cfg: RtbSectionConfig,
  locale: Locale,
): string {
  const model = doc.models[0];
  const plan = buildReportPlan(doc, diagnostics);
  const abc = computeAbcRollup(model);
  const isRu = locale === 'ru';

  const lines: string[] = [
    '{\\rtf1\\ansi\\deff0{\\fonttbl{\\f0 Arial;}}',
    `\\fs28\\b ${toRtfUnicode(plan.modelTitle)}\\b0\\fs20\\par`,
    `${toRtfUnicode(`${isRu ? 'Автор' : 'Author'}: ${plan.author} | Rev ${plan.revision}`)}\\par\\par`,
  ];

  if (cfg.overview) {
    lines.push(`${toRtfUnicode(`${isRu ? 'Цель' : 'Purpose'}: ${plan.purpose}`)}\\par`);
    lines.push(`${toRtfUnicode(`${isRu ? 'Точка зрения' : 'Viewpoint'}: ${plan.viewpoint}`)}\\par\\par`);
  }
  if (cfg.nodeTree) {
    lines.push(`\\b ${toRtfUnicode(isRu ? 'Иерархия диаграмм' : 'Node Tree')}\\b0\\par`);
    for (const r of plan.nodeTree) {
      lines.push(`${toRtfUnicode(`${'  '.repeat(r.depth)}${r.code} - ${r.title} [${r.notation}]`)}\\par`);
    }
    lines.push('\\par');
  }
  if (cfg.abc) {
    lines.push(`\\b ${toRtfUnicode(`ABC (${abc.totalModelCost.toFixed(2)} ${abc.currency})`)}\\b0\\par`);
    for (const r of abc.rows) {
      lines.push(
        `${toRtfUnicode(`${r.code} ${r.name}: ${r.rolledTotalCost.toFixed(2)} ${abc.currency}, ${r.rolledDuration.toFixed(1)} ${abc.durationUnit}`)}\\par`,
      );
    }
    lines.push('\\par');
  }
  if (cfg.dictionary) {
    lines.push(`\\b ${toRtfUnicode(isRu ? 'Словарь' : 'Dictionary')}\\b0\\par`);
    for (const d of plan.dictionary) {
      lines.push(`${toRtfUnicode(`[${d.kind}] ${d.name}: ${d.occurrences.join(', ')}`)}\\par`);
    }
  }
  lines.push('}');
  return lines.join('\n');
}

export function generateRtbCsv(doc: ProjectDocument): string {
  const model = doc.models[0];
  const abc = computeAbcRollup(model);
  const escCsv = (v: string | number) => `"${String(v).replaceAll('"', '""')}"`;
  const headers = ['Code', 'Name', 'Frequency', 'OwnDuration', 'RolledDuration', 'OwnCost', 'RolledCost', 'Currency'];
  const rows = abc.rows.map((r) =>
    [
      escCsv(r.code),
      escCsv(r.name),
      r.frequency,
      r.ownDuration,
      r.rolledDuration,
      r.ownTotalCost,
      r.rolledTotalCost,
      escCsv(abc.currency),
    ].join(','),
  );
  return [headers.join(','), ...rows].join('\n');
}
