import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { decodeProject } from "../../../src/core/schema/decode-project.ts";
import { validateStructure } from "../../../src/core/validators/structure.ts";
import { makeQualificationProject } from "../../fixtures/qualification/model.ts";

describe("20-diagram game-development qualification fixture", () => {
  it.each(["baseline", "draft"] as const)("validates the %s tree from the IDEF0 context", (variant) => {
    const document = makeQualificationProject(variant);
    const [model] = document.models;
    if (!model) throw new Error("Missing process model");
    expect(validateStructure(document).ok).toBe(true);
    expect(model.diagrams).toHaveLength(20);
    expect(model.decompositions).toHaveLength(19);
    const root = model.diagrams.find(({ id }) => id === model.root);
    expect(root?.notation).toBe("IDEF0");
    expect(root?.nodes).toEqual([{ id: "q-context-n-a0", kind: "activity", name: "Разработка компьютерной игры" }]);
    const visited = new Set<string>();
    const visit = (id: string, depth: number): number => {
      expect(visited.has(id)).toBe(false);
      visited.add(id);
      const diagram = model.diagrams.find((d) => d.id === id);
      if (!diagram) throw new Error(`Missing diagram ${id}`);
      const splits = model.decompositions.filter((split) => diagram.nodes.some((node) => node.id === split.parentNode));
      return Math.max(depth, ...splits.map(({ child }) => visit(child, depth + 1)));
    };
    expect(visit(model.root, 0)).toBe(4);
    expect(visited.size).toBe(20);
    expect(model.diagrams.filter(({ notation }) => notation === "DFD")).toHaveLength(3);
    expect(model.diagrams.filter(({ notation }) => notation === "IDEF3")).toHaveLength(2);
  });

  it.each(["baseline", "draft"] as const)("round trips the %s artifact without changing IDs, bindings or geometry", (variant) => {
    const document = makeQualificationProject(variant);
    const artifact = readFileSync(new URL(`../../fixtures/qualification/game-development-${variant}.bpw.json`, import.meta.url), "utf8");
    expect(artifact).toBe(`${JSON.stringify(document, null, 2)}\n`);
    const raw: unknown = JSON.parse(artifact);
    expect(decodeProject(raw)).toEqual({ ok: true, value: document });
    expect(makeQualificationProject(variant)).toEqual(document);
    expect(document.models[0]?.decompositions.some((split) => split.bindings.some((binding) => binding.state === "bound"))).toBe(true);
    expect(Object.values(document.presentation.nodes).some((entry) => entry?.pinned)).toBe(true);
    expect(Object.values(document.presentation.relations).some((entry) => entry && entry.waypoints.length > 0)).toBe(true);
  });

  it("includes the expected topology, tunnel directions and live referent", () => {
    const [model] = makeQualificationProject().models;
    if (!model) throw new Error("Missing process model");
    const get = (id: string) => model.diagrams.find((diagram) => diagram.id === id);
    expect(get("q-context")?.relations.find(({ id }) => id === "q-context-r-bottom")?.to.tunnelBelow).toBe(true);
    expect(get("q-lifecycle")?.boundaries.find(({ id }) => id === "q-lifecycle-b-tooling")?.tunnelAbove).toBe(true);
    expect(get("q-production")?.networks.flatMap(({ vertices }) => vertices.map(({ kind }) => kind))).toEqual(["branch", "join"]);
    expect(get("q-launch")?.nodes.find(({ kind }) => kind === "referent")).toMatchObject({
      target: { diagram: "q-package" },
    });
  });

  it("preserves each intentional notation violation after decoding", () => {
    const document = makeQualificationProject("draft");
    const raw: unknown = JSON.parse(JSON.stringify(document));
    const result = decodeProject(raw);
    if (!result.ok) throw new Error("Draft failed canonical decoding");
    const model = result.value.models[0];
    if (!model) throw new Error("Missing draft process model");
    const link = (id: string) => model.diagrams.flatMap(({ relations }) => relations).find((relation) => relation.id === id);
    expect(link("q-qa-r-sequence-0")?.from.at).toEqual({ node: "q-qa-n-0", side: "left" });
    expect(link("q-market-r-draft-store")).toMatchObject({
      kind: "dataFlow", from: { at: { node: "q-market-n-store" } }, to: { at: { node: "q-market-n-archive" } },
    });
    expect(link("q-launch-r-draft-branch")).toMatchObject({
      kind: "precedence", from: { at: { node: "q-launch-n-0" } }, to: { at: { node: "q-launch-n-2" } },
    });
    expect(link("q-launch-r-step-0")?.from.at).toMatchObject({ node: "q-launch-n-0" });
  });
});
