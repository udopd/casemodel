import { Suspense } from 'react';
import { EditorEntry } from './EditorEntry';

export default function EditorPage() {
  return (
    <Suspense
      fallback={
        <div className="h-screen w-screen bg-[#D4D0C8] flex items-center justify-center text-xs">
          Loading AllFusion Process Modeler…
        </div>
      }
    >
      <EditorEntry />
    </Suspense>
  );
}
