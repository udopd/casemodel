import { writeFileSync } from "node:fs";
import { createServer } from "vite";

const vite = await createServer({
  configFile: "vitest.config.mts",
  server: { middlewareMode: true, ws: false },
});

try {
  const { makeQualificationProject } = await vite.ssrLoadModule("/tests/fixtures/qualification/model.ts");
  for (const variant of ["baseline", "draft"]) {
    const document = makeQualificationProject(variant);
    writeFileSync(new URL(`./game-development-${variant}.bpw.json`, import.meta.url), `${JSON.stringify(document, null, 2)}\n`);
  }
} finally {
  await vite.close();
}
