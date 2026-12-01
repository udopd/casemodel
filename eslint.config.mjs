import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTypescript from "eslint-config-next/typescript";
import layerImports from "./scripts/eslint-layer-imports.mjs";

export default defineConfig([
  ...nextVitals,
  ...nextTypescript,
  globalIgnores([".next/**", "out/**", "next-env.d.ts", "playwright-report/**", "test-results/**"]),
  {
    files: ["**/*.{ts,tsx,mts,cts}"],
    rules: {
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/ban-ts-comment": ["error", { "ts-ignore": true }],
    },
  },
  {
    files: ["src/**/*.{js,jsx,mjs,cjs,ts,tsx,mts,cts}"],
    plugins: { casemodel: { rules: { "layer-imports": layerImports } } },
    rules: { "casemodel/layer-imports": "error" },
  },
  {
    files: ["src/{core,application}/**/*.{js,jsx,mjs,cjs,ts,tsx,mts,cts}"],
    rules: {
      "no-restricted-syntax": ["error", "JSXElement", "JSXFragment"],
    },
  },
  {
    files: ["src/core/**/*.{js,jsx,mjs,cjs,ts,tsx,mts,cts}"],
    rules: {
      "no-restricted-globals": ["error", "Date", "crypto", "performance"],
      "no-restricted-properties": ["error", { object: "Math", property: "random" }],
    },
  },
]);
