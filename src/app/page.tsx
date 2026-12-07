'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { BookOpen, FilePlus2, FolderOpen, Trash2, Upload } from 'lucide-react';
import { LocalStorageProjectRepository } from '../adapters/persistence/local-storage-repository';
import { PureFileImportPort } from '../application/workbench-service';
import type { ProjectSummary } from '../core/schema/persistence/repository';

export default function HomePage() {
  const router = useRouter();
  const [recent, setRecent] = useState<ProjectSummary[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [locale, setLocale] = useState<'ru' | 'en'>('ru');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const repo = new LocalStorageProjectRepository();
    void repo.list().then((res) => {
      if (res.ok) setRecent(res.value);
    });
  }, []);

  const handleImport = async (file: File) => {
    setErrorMsg(null);
    const bytes = new Uint8Array(await file.arrayBuffer());
    const importer = new PureFileImportPort();
    const res = await importer.openFile(bytes);
    if (!res.ok) {
      setErrorMsg(
        locale === 'ru'
          ? `Ошибка импорта (${res.error}). Файл не открыт.`
          : `Import failed (${res.error}).`,
      );
      return;
    }
    const repo = new LocalStorageProjectRepository();
    const saved = await repo.save(res.value, null);
    if (saved.ok) {
      router.push(`/editor/?project=${encodeURIComponent(saved.value.id)}`);
    } else {
      const copy = {
        ...res.value,
        id: `${res.value.id}_imp_${Date.now().toString(36)}` as typeof res.value.id,
      };
      const savedCopy = await repo.save(copy, null);
      if (savedCopy.ok) {
        router.push(`/editor/?project=${encodeURIComponent(savedCopy.value.id)}`);
      }
    }
  };

  const handleDelete = async (item: ProjectSummary) => {
    const repo = new LocalStorageProjectRepository();
    await repo.remove(item.id, item.revision);
    const res = await repo.list();
    if (res.ok) setRecent(res.value);
  };

  return (
    <main className="min-h-screen bg-[#808080] flex items-center justify-center p-6">
      <div className="bpwin-raised w-[680px] max-w-full shadow-2xl">
        <div className="bpwin-titlebar-active px-3 py-1.5 flex items-center justify-between text-xs font-semibold">
          <span>AllFusion Process Modeler (Web) — {locale === 'ru' ? 'Стартовое окно' : 'Welcome'}</span>
          <button
            type="button"
            onClick={() => setLocale((l) => (l === 'ru' ? 'en' : 'ru'))}
            className="bpwin-btn px-2 py-0.5 text-[11px]"
          >
            {locale === 'ru' ? 'RU / EN' : 'EN / RU'}
          </button>
        </div>

        <div className="p-4 space-y-4 text-xs">
          <div className="bpwin-sunken bg-white p-3 space-y-1">
            <h1 className="text-base font-bold text-[#0A246A]">
              {locale === 'ru'
                ? 'CASEMODEL — Веб-копия AllFusion Process Modeler (BPwin)'
                : 'CASEMODEL — Web Clone of AllFusion Process Modeler (BPwin)'}
            </h1>
            <p className="text-slate-700">
              {locale === 'ru'
                ? 'Полный цикл функционального моделирования в браузере: IDEF0 (A-0..An, ICOM, ветвления/слияния, туннели, squiggles, рамка KIT), DFD (Gane & Sarson), IDEF3 (PFDD + OSTN), диаграммы FEO и дерево узлов (Node Tree).'
                : 'Local-first browser process modeling: IDEF0 (A-0..An, ICOM, branch/join, tunnels, squiggles, KIT frame), DFD (Gane & Sarson), IDEF3 (PFDD + OSTN), FEO diagrams, and Node Tree views.'}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <Link
              href="/editor/?new=1"
              data-testid="launch-new-model"
              className="bpwin-btn p-3 flex flex-col items-center gap-1.5 text-center font-semibold"
            >
              <FilePlus2 className="w-5 h-5 text-[#0A246A]" />
              <span>{locale === 'ru' ? 'Создать модель (IDEF0)' : 'New Model (IDEF0)'}</span>
            </Link>
            <Link
              href="/editor/?demo=1"
              data-testid="launch-demo-model"
              className="bpwin-btn p-3 flex flex-col items-center gap-1.5 text-center font-semibold"
            >
              <BookOpen className="w-5 h-5 text-emerald-800" />
              <span>{locale === 'ru' ? 'Открыть учебный пример' : 'Open Full Demo Model'}</span>
            </Link>
            <button
              type="button"
              data-testid="launch-import-btn"
              onClick={() => fileInputRef.current?.click()}
              className="bpwin-btn p-3 flex flex-col items-center gap-1.5 text-center font-semibold"
            >
              <Upload className="w-5 h-5 text-amber-800" />
              <span>{locale === 'ru' ? 'Импорт .bpw.json' : 'Import .bpw.json'}</span>
            </button>
          </div>

          {errorMsg && (
            <div className="p-2 bg-red-50 border border-red-400 text-red-800">{errorMsg}</div>
          )}

          <div>
            <div className="font-semibold mb-1">
              {locale === 'ru' ? 'Сохранённые модели в браузере:' : 'Recent Browser Projects:'}
            </div>
            <div className="bpwin-sunken bg-white min-h-[140px] max-h-[220px] overflow-y-auto divide-y divide-slate-200">
              {recent.length === 0 ? (
                <div className="p-4 text-center text-slate-500">
                  {locale === 'ru'
                    ? 'Нет сохранённых моделей. Создайте новую или откройте учебный пример.'
                    : 'No saved models yet. Create a new model or open the full demo.'}
                </div>
              ) : (
                recent.map((item) => (
                  <div
                    key={item.id}
                    className="px-3 py-2 flex items-center justify-between hover:bg-slate-50"
                  >
                    <Link
                      href={`/editor/?project=${encodeURIComponent(item.id)}`}
                      className="flex items-center gap-2 flex-1 min-w-0 text-slate-900 hover:text-[#0A246A]"
                    >
                      <FolderOpen className="w-4 h-4 text-amber-600 shrink-0" />
                      <span className="font-semibold truncate">{item.title}</span>
                      <span className="bpwin-mono text-[10px] text-slate-500">
                        rev {item.revision} · {item.diagramCount} diag
                      </span>
                    </Link>
                    <button
                      type="button"
                      title={locale === 'ru' ? 'Удалить' : 'Delete'}
                      onClick={() => void handleDelete(item)}
                      className="bpwin-btn p-1 text-red-800"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept=".json,.bpw.json,application/json"
        className="hidden"
        onChange={(ev) => {
          const file = ev.target.files?.[0];
          if (file) void handleImport(file);
        }}
      />
    </main>
  );
}
