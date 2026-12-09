'use client';

import { createContext, useContext } from 'react';
import type { NodeId } from '../../core/schema/common/ids';
import type { Rect } from '../../core/schema/common/primitives';

export interface CanvasInteractionCallbacks {
  onNodeResize: (nodeId: NodeId, rect: Rect) => void;
  onNodeResizeEnd: (nodeId: NodeId, rect: Rect) => void;
}

export const CanvasInteractionContext = createContext<CanvasInteractionCallbacks | null>(null);

export function useCanvasInteraction(): CanvasInteractionCallbacks | null {
  return useContext(CanvasInteractionContext);
}
