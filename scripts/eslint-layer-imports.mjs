import { dirname, isAbsolute, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const root = fileURLToPath(new URL("../", import.meta.url));
const sourceRoot = resolve(root, "src");
const configPath = resolve(root, "tsconfig.json");
const config = ts.readConfigFile(configPath, ts.sys.readFile);
if (config.error) {
  throw new Error(ts.flattenDiagnosticMessageText(config.error.messageText, "\n"));
}
const { options } = ts.parseJsonConfigFileContent(config.config, ts.sys, root);
const canonicalFilename = ts.sys.useCaseSensitiveFileNames
  ? (filename) => filename
  : (filename) => filename.toLowerCase();
const resolutions = ts.createModuleResolutionCache(root, canonicalFilename, options);

const allowedLayers = {
  core: ["core"],
  application: ["application", "core"],
  store: ["store", "application", "core"],
  components: ["components", "store", "core", "i18n"],
  adapters: ["adapters", "core"],
  workers: ["workers", "adapters", "core"],
  i18n: ["i18n", "core"],
};

const allowedPackages = {
  core: ["zod"],
  application: [],
  store: ["zustand", "zundo"],
  i18n: [],
};

function layerOf(filename) {
  const [layer, ...parts] = relative(sourceRoot, filename).split(sep);
  return layer !== ".." && parts.length > 0 ? layer : undefined;
}

const layerImports = {
  meta: {
    type: "problem",
    schema: [],
    messages: {
      forbidden: "The {{layer}} layer cannot depend on {{dependency}}.",
      nonliteral: "Use a static module specifier so layer boundaries can be checked.",
      reference: "Use imports instead of triple-slash references in source files.",
    },
  },
  create(context) {
    const filename = context.filename;
    const layer = layerOf(filename);
    const targets = allowedLayers[layer];
    if (!targets) return {};

    function inspect(node, specifier) {
      if (!specifier) return;
      if (typeof specifier.value !== "string") {
        context.report({ node, messageId: "nonliteral" });
        return;
      }

      const dependency = specifier.value;
      const resolved = ts.resolveModuleName(dependency, filename, options, ts.sys, resolutions).resolvedModule;
      const localFile = resolved && !resolved.isExternalLibraryImport
        ? resolved.resolvedFileName
        : dependency.startsWith(".") || isAbsolute(dependency)
          ? resolve(dirname(filename), dependency)
          : undefined;
      const packages = allowedPackages[layer];
      const packageName = dependency.split("/").slice(0, dependency.startsWith("@") ? 2 : 1).join("/");
      const allowed = localFile
        ? targets.includes(layerOf(localFile))
        : packages
          ? packages.includes(packageName)
          : layer !== "workers" || !/^(?:react(?:-dom)?|next|zustand|zundo|@xyflow\/react|reactflow)(?:\/|$)/.test(dependency);

      if (!allowed) context.report({ node, messageId: "forbidden", data: { layer, dependency } });
    }

    return {
      Program(node) {
        for (const comment of context.sourceCode.getAllComments()) {
          if (/^\/\s*<reference\b/.test(comment.value)) {
            context.report({ node, loc: comment.loc, messageId: "reference" });
          }
        }
      },
      ImportDeclaration(node) { inspect(node, node.source); },
      ExportNamedDeclaration(node) { inspect(node, node.source); },
      ExportAllDeclaration(node) { inspect(node, node.source); },
      ImportExpression(node) { inspect(node, node.source); },
      TSExternalModuleReference(node) { inspect(node, node.expression); },
      TSImportType(node) { inspect(node, node.source ?? node.argument?.literal); },
      CallExpression(node) {
        if (node.callee.type === "Identifier" && node.callee.name === "require") {
          inspect(node, node.arguments[0]);
        }
      },
    };
  },
};

export default layerImports;
