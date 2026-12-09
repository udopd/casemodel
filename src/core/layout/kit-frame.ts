import type { Point, Rect, Side } from '../schema/common/primitives';
import type { FrameTemplate, KitFields, PagePresentation } from '../schema/presentation';
import type { DiagramId } from '../schema/common/ids';
import type { RootNotation } from '../schema/process/diagram';

export const KIT_PAGE_WIDTH = 1280;
export const KIT_PAGE_HEIGHT = 880;
export const KIT_HEADER_HEIGHT = 96;
export const KIT_FOOTER_HEIGHT = 76;
export const KIT_SIDE_MARGIN = 28;

export const KIT_PAGE_BOUNDS: Rect = {
  x: 0,
  y: 0,
  width: KIT_PAGE_WIDTH,
  height: KIT_PAGE_HEIGHT,
};

export const KIT_DIAGRAM_RECT: Rect = {
  x: KIT_SIDE_MARGIN,
  y: KIT_HEADER_HEIGHT,
  width: KIT_PAGE_WIDTH - KIT_SIDE_MARGIN * 2,
  height: KIT_PAGE_HEIGHT - KIT_HEADER_HEIGHT - KIT_FOOTER_HEIGHT,
};

export const KIT_MINI_CONTEXT_RECT: Rect = {
  x: KIT_PAGE_WIDTH - KIT_SIDE_MARGIN - 124,
  y: KIT_PAGE_HEIGHT - KIT_FOOTER_HEIGHT + 6,
  width: 116,
  height: KIT_FOOTER_HEIGHT - 12,
};

export function createDefaultKitFields(
  title: string,
  nodeCode: string,
  author: string,
  date: string,
  project: string,
): KitFields {
  return {
    usedAt: '',
    author,
    date,
    rev: '1',
    project,
    status: 'WORKING',
    notes: Array.from({ length: 10 }, (_, idx) => ({
      number: idx + 1,
      checked: false,
    })),
    nodeCode,
    title,
    number: nodeCode,
  };
}

export function createDefaultPagePresentation(
  title: string,
  nodeCode: string,
  author: string,
  date: string,
  project: string,
  showFrame = true,
  frameTemplate: FrameTemplate = 'kit-ru',
): PagePresentation {
  return {
    bounds: { ...KIT_PAGE_BOUNDS },
    showFrame,
    frameTemplate,
    frame: createDefaultKitFields(title, nodeCode, author, date, project),
  };
}

export function createRootPagePresentation(
  notation: RootNotation,
  title: string,
  author: string,
  date: string,
  project: string,
  frameTemplate: FrameTemplate = 'kit-ru',
): PagePresentation {
  const page = createDefaultPagePresentation(
    title,
    notation === 'IDEF3' ? '1' : 'A-0',
    author,
    date,
    project,
    true,
    frameTemplate,
  );
  if (notation !== 'IDEF0' && page.frame) page.frame.number = '';
  return page;
}

export function defaultBoundaryAnchor(side: Side, index: number, total: number): Point {
  const frac = (index + 1) / (total + 1);
  switch (side) {
    case 'left':
      return {
        x: KIT_DIAGRAM_RECT.x,
        y: Math.round(KIT_DIAGRAM_RECT.y + KIT_DIAGRAM_RECT.height * frac),
      };
    case 'right':
      return {
        x: KIT_DIAGRAM_RECT.x + KIT_DIAGRAM_RECT.width,
        y: Math.round(KIT_DIAGRAM_RECT.y + KIT_DIAGRAM_RECT.height * frac),
      };
    case 'top':
      return {
        x: Math.round(KIT_DIAGRAM_RECT.x + KIT_DIAGRAM_RECT.width * frac),
        y: KIT_DIAGRAM_RECT.y,
      };
    case 'bottom':
      return {
        x: Math.round(KIT_DIAGRAM_RECT.x + KIT_DIAGRAM_RECT.width * frac),
        y: KIT_DIAGRAM_RECT.y + KIT_DIAGRAM_RECT.height,
      };
  }
}

export function getDiagramPageBounds(
  pages: Record<DiagramId, PagePresentation>,
  diagramId: DiagramId,
): Rect {
  return pages[diagramId]?.bounds ?? KIT_PAGE_BOUNDS;
}
