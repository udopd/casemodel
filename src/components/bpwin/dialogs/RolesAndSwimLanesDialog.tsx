'use client';

import { useState } from 'react';
import { CATALOG } from '../../../i18n/catalog';
import { useWorkbenchRuntime, useWorkbenchSelector } from '../WorkbenchContext';
import { DialogFrame } from './DialogFrame';

export function RolesAndSwimLanesDialog({ onClose }: { onClose: () => void }) {
  const { store, ids } = useWorkbenchRuntime();
  const locale = useWorkbenchSelector((s) => s.locale);
  const doc = useWorkbenchSelector((s) => s.doc);
  const activeWindowId = useWorkbenchSelector((s) => s.activeWindowId);
  const isRu = locale === 'ru';

  const model = doc.models[0];
  const diag = model.diagrams.find((d) => d.id === activeWindowId);
  const roles = model.roles ?? [];
  const laneIds = diag?.swimLaneRoleIds ?? [];

  const [newRoleName, setNewRoleName] = useState('');
  const [newRoleDef, setNewRoleDef] = useState('');

  const handleAddRole = () => {
    if (!newRoleName.trim()) return;
    store.getState().dispatchCommand({
      kind: 'upsertRole',
      role: {
        id: ids.nextId('role'),
        name: newRoleName.trim(),
        definition: newRoleDef.trim(),
      },
    });
    setNewRoleName('');
    setNewRoleDef('');
  };

  const toggleLane = (roleId: string) => {
    const next = laneIds.includes(roleId)
      ? laneIds.filter((id) => id !== roleId)
      : [...laneIds, roleId];
    store.getState().dispatchCommand({
      kind: 'setDiagramSwimLanes',
      diagram: activeWindowId,
      roleIds: next,
    });
  };

  return (
    <DialogFrame
      title={isRu ? 'Роли, оргструктура и дорожки (Swim Lanes)' : 'Roles, Org Chart & Swim Lanes'}
      onClose={onClose}
      widthClass="w-[620px]"
      testId="dialog-roles"
    >
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-2">
          <div className="font-semibold">{isRu ? 'Справочник ролей модели' : 'Model Roles'}</div>
          <div className="flex gap-1">
            <input
              value={newRoleName}
              onChange={(e) => setNewRoleName(e.target.value)}
              placeholder={isRu ? 'Новая роль…' : 'New role…'}
              className="flex-1 bpwin-sunken px-2 py-1 bg-white"
            />
            <button type="button" onClick={handleAddRole} className="bpwin-btn px-2 py-1">
              {CATALOG[locale].common.add}
            </button>
          </div>
          <input
            value={newRoleDef}
            onChange={(e) => setNewRoleDef(e.target.value)}
            placeholder={isRu ? 'Описание роли…' : 'Role description…'}
            className="w-full bpwin-sunken px-2 py-1 bg-white"
          />
          <div className="bpwin-sunken bg-white max-h-[200px] overflow-y-auto divide-y divide-slate-200">
            {roles.map((r) => (
              <div key={r.id} className="px-2 py-1 flex items-center justify-between gap-2">
                <span className="truncate">{r.name}</span>
                <button
                  type="button"
                  onClick={() => store.getState().dispatchCommand({ kind: 'deleteRole', id: r.id })}
                  className="bpwin-btn px-1.5 py-0 text-red-800"
                >
                  {CATALOG[locale].common.delete}
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <div className="font-semibold">
            {isRu ? `Дорожки на диаграмме «${diag?.title ?? ''}»` : `Swim Lanes on "${diag?.title ?? ''}"`}
          </div>
          <div className="bpwin-sunken bg-white p-2 space-y-1.5 max-h-[240px] overflow-y-auto">
            {roles.length === 0 ? (
              <div className="text-slate-500">{isRu ? 'Добавьте роли слева.' : 'Add roles first.'}</div>
            ) : (
              roles.map((r) => (
                <label key={r.id} className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={laneIds.includes(r.id)}
                    onChange={() => toggleLane(r.id)}
                  />
                  <span>{r.name}</span>
                </label>
              ))
            )}
          </div>
          <button
            type="button"
            onClick={() =>
              store.getState().dispatchCommand({
                kind: 'setDiagramSwimLanes',
                diagram: activeWindowId,
                roleIds: [],
              })
            }
            className="bpwin-btn px-3 py-1"
          >
            {isRu ? 'Убрать все дорожки' : 'Clear Swim Lanes'}
          </button>
        </div>
      </div>

      <div className="flex justify-end pt-2 border-t border-[#808080]">
        <button type="button" onClick={onClose} className="bpwin-btn px-4 py-1">
          {CATALOG[locale].common.close}
        </button>
      </div>
    </DialogFrame>
  );
}
