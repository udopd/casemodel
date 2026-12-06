import type {
  BoundaryId,
  EndId,
  EntityId,
  Node,
  RelationId,
} from '@/core/schema';

export interface ModelDisplayOptions {
  readonly showActivityNumbers: boolean;
  readonly showStoreNumbers: boolean;
  readonly showExternalNumbers: boolean;
  readonly showArrowNames: boolean;
  readonly showIcomCodes: boolean;
  readonly showTunnels: boolean;
  readonly showShadows: boolean;
  readonly showLeafCorners: boolean;
}

export const DEFAULT_MODEL_DISPLAY_OPTIONS: ModelDisplayOptions = {
  showActivityNumbers: true,
  showStoreNumbers: true,
  showExternalNumbers: true,
  showArrowNames: true,
  showIcomCodes: true,
  showTunnels: true,
  showShadows: true,
  showLeafCorners: true,
};

export type DictionaryEditorTab = 'flows' | 'stores' | 'externals' | 'activities' | 'other';

export type TunnelDialogTarget =
  | { readonly kind: 'boundary'; readonly boundaryId: BoundaryId }
  | { readonly kind: 'end'; readonly endId: EndId; readonly relationId: RelationId };

export type BpwinDialogState =
  | { readonly kind: 'none' }
  | { readonly kind: 'decomposeWizard'; readonly parentNode: Node }
  | { readonly kind: 'goToActivity' }
  | { readonly kind: 'diagramManager' }
  | { readonly kind: 'zoom' }
  | { readonly kind: 'junctionPicker' }
  | { readonly kind: 'tunnelEditor'; readonly target: TunnelDialogTarget }
  | { readonly kind: 'modelProperties'; readonly initialTab?: 'general' | 'purpose' | 'display' | 'kit' }
  | { readonly kind: 'diagramProperties'; readonly initialTab?: 'general' | 'kit' | 'notes' }
  | { readonly kind: 'dictionaryEditor'; readonly initialTab?: DictionaryEditorTab }
  | { readonly kind: 'objectProperties'; readonly entityId: EntityId }
  | { readonly kind: 'consistencyReport' };

export type ZoomTarget =
  | { readonly kind: 'fitSheet' | 'fitBorder' | 'fitDiagram' }
  | { readonly kind: 'percent'; readonly percent: number };

export type ZoomRequest = ZoomTarget & { readonly seq: number };
