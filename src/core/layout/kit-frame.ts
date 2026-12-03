import type { Rect } from '@/core/schema';

/**
 * Canonical KIT / R 50.1.028-2001 frame geometry in unzoomed diagram coordinates.
 * Shared across reconciliation, routing, scene generation, and the React Flow sheet overlay.
 */
export const KIT_DEFAULT_PAGE: Rect = { x: 0, y: 0, width: 1020, height: 640 };

export const KIT_OUTER_MARGIN = 0;
export const KIT_HEADER_HEIGHT = 84;
export const KIT_FOOTER_HEIGHT = 46;
export const KIT_WORK_TOP = KIT_OUTER_MARGIN + KIT_HEADER_HEIGHT + 12; // 96
export const KIT_WORK_BOTTOM_PAD = KIT_OUTER_MARGIN + KIT_FOOTER_HEIGHT + 16; // 62
export const KIT_SIDE_ANCHOR_INSET = 24;

export const KIT_HEADER_USED_WIDTH = 68;
export const KIT_HEADER_STATUS_WIDTH = 118;
export const KIT_HEADER_READER_WIDTH = 104;
export const KIT_HEADER_CONTEXT_WIDTH = 104;

export const KIT_FOOTER_NODE_WIDTH = 150;
export const KIT_FOOTER_NUMBER_WIDTH = 170;
