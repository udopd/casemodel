import { Workflow } from "lucide-react";

export default function EditorPage() {
  return (
    <main className="mx-auto max-w-xl px-4 py-12 sm:py-20">
      <section className="rounded-xl border border-divider bg-panel p-6 sm:p-8">
        <Workflow className="mb-4 size-7 text-accent" aria-hidden="true" />
        <h1 data-testid="editor-heading" className="text-2xl font-semibold">
          Редактор процессов
        </h1>
        <p className="mt-3 leading-relaxed text-slate-600">
          Здесь появится редактор диаграмм бизнес-процессов. Сейчас готовится его основа.
        </p>
      </section>
    </main>
  );
}
