'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { FolderOpen } from 'lucide-react';
import {
  LocalStorageProjectRepository,
  browserActiveProjectSession,
} from '@/adapters/persistence/local-storage-repository';
import type { ProjectSummary } from '@/core/schema';

export function RecentProjectsCard() {
  const [projects, setProjects] = useState<ProjectSummary[]>([]);

  useEffect(() => {
    const repo = new LocalStorageProjectRepository();
    void repo.list().then((res) => {
      if (res.ok) {
        setProjects(res.value.toSorted((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 5));
      }
    });
  }, []);

  if (projects.length === 0) return null;

  return (
    <section
      aria-labelledby="recent-projects-heading"
      className="mt-6 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-5"
    >
      <div className="mb-3 flex items-center gap-2">
        <FolderOpen className="h-4 w-4 text-[#2563EB]" aria-hidden="true" />
        <h2 id="recent-projects-heading" className="text-sm font-semibold text-slate-900">
          Недавние локальные проекты
        </h2>
      </div>
      <ul className="space-y-1.5 text-xs">
        {projects.map((p) => (
          <li key={p.id}>
            <Link
              href="/editor/"
              onClick={() => browserActiveProjectSession.writeActiveProjectId(p.id)}
              className="flex items-center justify-between rounded border border-[#E2E8F0] bg-white px-3 py-2 text-slate-800 hover:border-[#2563EB] hover:text-[#1D4ED8]"
            >
              <span className="truncate font-medium">{p.title}</span>
              <span className="shrink-0 font-mono text-[11px] text-slate-500">
                рев. {p.revision}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
