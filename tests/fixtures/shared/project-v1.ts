import type { z } from "zod";
import type { ProjectDocument } from "../../../src/core/schema/project.ts";

export function makeSharedProjectV1(): z.input<typeof ProjectDocument> {
  return {
    format: "casemodel.bpw",
    schemaVersion: 1,
    appVersion: "0.1.0",
    id: "project-1",
    revision: 7,
    meta: {
      title: "Подготовка проекта",
      createdAt: "2026-12-01T08:00:00Z",
      updatedAt: "2026-12-01T08:15:00Z",
    },
    models: [{
      kind: "process",
      id: "model-1",
      title: "Подготовка проекта",
      purpose: "Зафиксировать исходные данные",
      viewpoint: "Руководитель проекта",
      author: "Автор",
      root: "diagram-root",
      dictionary: [{ id: "concept-brief", kind: "flow", name: "Задание", definition: "", parts: [] }],
      diagrams: [{
        id: "diagram-root",
        notation: "IDEF0",
        title: "Подготовка проекта",
        nodes: [{ id: "activity-root", kind: "activity", name: "Подготовить проект" }],
        boundaries: [{
          id: "boundary-root", side: "right", order: 0, concept: "concept-brief", origin: "authored",
        }],
        networks: [{ id: "network-1", vertices: [] }],
        relations: [{
          id: "segment-1",
          kind: "segment",
          network: "network-1",
          concept: "concept-brief",
          from: { id: "end-from", at: { node: "activity-root", side: "left" }, order: 0 },
          to: { id: "end-to", at: { boundary: "boundary-root" }, order: 0 },
        }],
      }, {
        id: "diagram-child",
        notation: "IDEF0",
        title: "Декомпозиция подготовки",
        nodes: [{ id: "activity-child", kind: "activity", name: "Уточнить задание" }],
        boundaries: [{
          id: "boundary-child", side: "left", order: 0, concept: "concept-brief", origin: "generated",
        }],
        networks: [],
        relations: [],
      }],
      decompositions: [{
        id: "decomposition-1",
        parentNode: "activity-root",
        child: "diagram-child",
        policy: "icom",
        bindings: [{
          id: "binding-1", state: "bound", parent: "end-from", role: "I", order: 0,
          targets: [{ boundary: "boundary-child" }],
        }],
      }],
    }],
    presentation: {
      nodes: {
        "activity-root": { bounds: { x: 160, y: 120, width: 144, height: 76 }, pinned: true },
        "activity-child": { bounds: { x: -24, y: 80, width: 132, height: 60 }, pinned: false },
      },
      anchors: { "boundary-child": { x: -96, y: 108 } },
      endOffsets: { "end-from": 0.25 },
      relations: { "segment-1": { waypoints: [{ x: 128, y: 139 }], labelAt: { x: 110, y: 130 } } },
      styles: { "concept-brief": { stroke: "#2563EB", lineWidth: 0 } },
      pages: {
        "diagram-root": {
          bounds: { x: 0, y: 0, width: 800, height: 600 },
          showFrame: true,
          frame: {
            usedAt: "", author: "Автор", date: "01.12.2026", revision: "Черновик 1",
            lifecycleStatus: "", notes: ["Проверить исходные данные"], node: "A-0",
            title: "Подготовка проекта", number: "",
          },
        },
      },
    },
  };
}
