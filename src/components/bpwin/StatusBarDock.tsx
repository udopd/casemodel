'use client';

import { useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Loader2,
  XCircle,
} from 'lucide-react';
import { deriveDisplayCodes } from '../../core/schema/process/display-codes';
import { CATALOG, formatDiagnostic, formatRepoError } from '../../i18n/catalog';
import { formatToolTitle, getToolDisplayLabel } from './shortcuts';
import { useWorkbenchRuntime, useWorkbenchSelector } from './WorkbenchContext';

export function StatusBarDock() {
  const rt = useWorkbenchRuntime();
  const { store } = rt;
  const locale = useWorkbenchSelector((s) => s.locale);
  const doc = useWorkbenchSelector((s) => s.doc);
  const validationState = useWorkbenchSelector((s) => s.validationState);
  const diagnosticsExpanded = useWorkbenchSelector((s) => s.diagnosticsExpanded);
  const saveStatus = useWorkbenchSelector((s) => s.saveStatus);
  const readOnlyMode = useWorkbenchSelector((s) => s.readOnlyMode);
  const lastError = useWorkbenchSelector((s) => s.lastError);
  const activeTool = useWorkbenchSelector((s) => s.activeTool);
  const selection = useWorkbenchSelector((s) => s.selection);

  const [severityFilter, setSeverityFilter] = useState<'all' | 'error' | 'warning'>('all');
  const [diagramFilter, setDiagramFilter] = useState<string>('all');

  const t = CATALOG[locale].status;
  const model = doc.models[0];
  const codes = useMemo(() => deriveDisplayCodes(model), [model]);

  const issues = useMemo(() => {
    if (validationState.status === 'errors' || validationState.status === 'warnings') {
      return validationState.issues;
    }
    return [];
  }, [validationState]);

  const filteredIssues = useMemo(
    () =>
      issues.filter((iss) => {
        if (severityFilter !== 'all' && iss.severity !== severityFilter) return false;
        if (diagramFilter !== 'all' && iss.diagramId !== diagramFilter) return false;
        return true;
      }),
    [diagramFilter, issues, severityFilter],
  );

  const errCount = issues.filter((i) => i.severity === 'error').length;
  const warnCount = issues.filter((i) => i.severity === 'warning').length;

  const isCheckingCurrent =
    validationState.status === 'checking' || validationState.revision !== doc.revision;

  return (
    <div className="desktop-status border-t border-white select-none">
      {/* Expandable Whole-Model Diagnostics Drawer */}
      {diagnosticsExpanded && (
        <div
          data-testid="diagnostics-drawer"
          className="border-t border-[#808080] bg-[#D4D0C8] p-1.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 mb-1 text-xs">
            <span className="font-semibold">
              {t.diagnosticsTitle} ({filteredIssues.length})
            </span>
            <div className="flex items-center gap-2">
              <select
                value={severityFilter}
                onChange={(e) => setSeverityFilter(e.target.value as 'all' | 'error' | 'warning')}
                className="bpwin-sunken px-1.5 py-0.5 text-xs bg-white"
              >
                <option value="all">{t.allSeverities}</option>
                <option value="error">{t.errorsOnly}</option>
                <option value="warning">{t.warningsOnly}</option>
              </select>
              <select
                value={diagramFilter}
                onChange={(e) => setDiagramFilter(e.target.value)}
                className="bpwin-sunken px-1.5 py-0.5 text-xs bg-white"
              >
                <option value="all">{t.allDiagrams}</option>
                {model.diagrams.map((d) => (
                  <option key={d.id} value={d.id}>
                    {codes.diagramCodes[d.id]} — {d.title}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="bpwin-sunken bg-white max-h-[160px] overflow-y-auto divide-y divide-slate-200">
            {filteredIssues.length === 0 ? (
              <div className="px-3 py-2 text-xs text-slate-600">{t.noIssues}</div>
            ) : (
              filteredIssues.map((iss, idx) => {
                const diagCode = codes.diagramCodes[iss.diagramId] ?? iss.diagramId;
                return (
                  <button
                    key={`${iss.ruleId}-${iss.subject}-${idx}`}
                    type="button"
                    data-testid={`diag-item-${iss.ruleId}`}
                    onClick={() =>
                      store.getState().navigateToSubject(iss.diagramId, iss.subject)
                    }
                    className="w-full text-left px-2 py-1 hover:bg-blue-50 flex items-center gap-2 text-xs"
                  >
                    {iss.severity === 'error' ? (
                      <AlertCircle className="w-3.5 h-3.5 text-red-600 shrink-0" />
                    ) : (
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                    )}
                    <span className="bpwin-mono text-[11px] font-semibold text-slate-700 shrink-0">
                      {iss.ruleId}
                    </span>
                    <span className="bpwin-mono text-[11px] text-blue-900 shrink-0">
                      [{diagCode}]
                    </span>
                    <span className="flex-1 truncate">{formatDiagnostic(iss, locale)}</span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* Persistent Status Bar */}
      <div
        data-testid="model-status-bar"
        className="px-1.5 py-0.5 flex items-center justify-between gap-2 text-xs"
      >
        {/* Validation Status Pill */}
        <button
          type="button"
          data-testid="status-validation-btn"
          onClick={() => store.getState().togglePanel('diagnostics')}
          className="bpwin-sunken px-2 py-0.5 bg-[#ECE9D8] flex items-center gap-1.5 min-w-[210px] text-left cursor-pointer"
        >
          {isCheckingCurrent ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-700 shrink-0" />
              <span>{t.checking}</span>
            </>
          ) : validationState.status === 'failed' ? (
            <>
              <XCircle className="w-3.5 h-3.5 text-red-700 shrink-0" />
              <span className="text-red-800 font-semibold">{t.failed}</span>
              <span
                onClick={(ev) => {
                  ev.stopPropagation();
                  void rt.triggerCheckModel();
                }}
                className="underline text-blue-800 ml-1"
              >
                {t.retry}
              </span>
            </>
          ) : errCount > 0 ? (
            <>
              <AlertCircle className="w-3.5 h-3.5 text-red-600 shrink-0" />
              <span className="text-red-700 font-semibold">
                {t.errors(errCount)}
                {warnCount > 0 ? ` · ${t.warnings(warnCount)}` : ''}
              </span>
            </>
          ) : warnCount > 0 ? (
            <>
              <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
              <span className="text-amber-800 font-semibold">{t.warnings(warnCount)}</span>
            </>
          ) : (
            <>
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
              <span className="text-emerald-800 font-semibold">{t.valid}</span>
            </>
          )}
          <span className="ml-auto">
            {diagnosticsExpanded ? (
              <ChevronDown className="w-3 h-3" />
            ) : (
              <ChevronUp className="w-3 h-3" />
            )}
          </span>
        </button>

        {/* Last Error Banner if any */}
        {lastError && (
          <div className="bpwin-sunken px-2 py-0.5 bg-red-50 text-red-800 truncate flex-1">
            {lastError}
          </div>
        )}

        {/* Save / Tab Lock / Revision */}
        <div className="ml-auto flex items-center gap-1.5">
          {selection && selection.ids.length > 0 && (
            <span
              data-testid="status-selection-count"
              className="hidden sm:inline bpwin-sunken px-2 py-0.5 bg-[#ECE9D8]"
            >
              {locale === 'ru' ? `Выбрано: ${selection.ids.length}` : `Selected: ${selection.ids.length}`}
            </span>
          )}
          <span
            data-testid="status-active-tool"
            className="hidden md:inline bpwin-sunken px-2 py-0.5 bg-[#ECE9D8]"
          >
            {formatToolTitle(getToolDisplayLabel(activeTool, locale), activeTool)}
          </span>
          {readOnlyMode && (
            <span className="bpwin-sunken px-2 py-0.5 bg-amber-100 text-amber-900 font-semibold">
              {t.readOnly}
            </span>
          )}
          <span
            data-testid="status-save-pill"
            className="bpwin-sunken px-2 py-0.5 bg-[#ECE9D8]"
          >
            {saveStatus.state === 'saving'
              ? t.saving
              : saveStatus.state === 'saved'
                ? `${t.saved} (rev ${saveStatus.revision})`
                : saveStatus.state === 'changed'
                  ? t.changed
                  : saveStatus.state === 'failed'
                    ? `${t.saveFailed}: ${formatRepoError(saveStatus.error, locale)}`
                    : t.idle}
          </span>
          <span className="bpwin-sunken px-2 py-0.5 bg-[#ECE9D8] bpwin-mono">
            rev {doc.revision}
          </span>
        </div>
      </div>
    </div>
  );
}
