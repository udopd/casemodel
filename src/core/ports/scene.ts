import type { DiagramId, EntityId } from "../schema/common/identity.ts";
import type { Point, Rect, UInt } from "../schema/common/primitives.ts";
import type { Color } from "../schema/presentation.ts";
import type { Node, Relation } from "../schema/process/diagram.ts";
import type { ProjectDocument } from "../schema/project.ts";
import type { GeometryError, RoutePaths } from "./geometry.ts";
import type { DiagramJob, JobReply } from "./jobs.ts";
import type { FontKey, MeasuredText } from "./measurement.ts";

export type { Color } from "../schema/presentation.ts";
export type { FontKey } from "./measurement.ts";
export type ResolvedStyle = {
  fill: Color | null;
  stroke: Color | null;
  lineWidth: number;
  dash: number[];
  textSize: number;
};
export type Primitive = { subject?: EntityId; layer: "diagram" | "frame"; style: ResolvedStyle } & (
  | { kind: "rect"; bounds: Rect; radius: number }
  | { kind: "path"; d: string; transform?: readonly [number, number, number, number, number, number] }
  | { kind: "text"; baseline: Point; text: string; font: FontKey; bounds: Rect }
);
export type DrawingScene = { diagramId: DiagramId; revision: UInt; bounds: Rect; items: Primitive[] };

// Node outlines scale from viewBox to committed bounds. Markers point along +x with their tip at (0,0).
export type SymbolShape = {
  viewBox: Rect;
  paths: readonly { d: string; paint: "stroke" | "fill" | "fillAndStroke" }[];
};
export type SceneSymbols = {
  nodes: { readonly [K in Node["kind"]]: SymbolShape };
  markers: { readonly [K in Relation["kind"]]: SymbolShape | null };
};
export type SceneRequest = {
  job: DiagramJob<"scene">;
  frozenDoc: ProjectDocument;
  measurements: readonly MeasuredText[];
  routes: RoutePaths;
  symbols: SceneSymbols;
};
export type SceneReply = JobReply<DrawingScene, GeometryError, DiagramJob<"scene">>;
export type BuildScene = (request: SceneRequest) => SceneReply;
