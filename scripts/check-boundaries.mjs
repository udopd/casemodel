import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

const ROOT = resolve(process.cwd(), 'src');

const LAYERS = ['core', 'application', 'store', 'components', 'adapters', 'i18n', 'workers', 'app'];

function walk(dir) {
  const results = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const stat = statSync(full);
    if (stat.isDirectory()) {
      if (entry === '.agents' || entry === 'node_modules') continue;
      results.push(...walk(full));
    } else if (/\.(ts|tsx|mjs|js)$/.test(entry)) {
      results.push(full);
    }
  }
  return results;
}

function getLayer(filePath) {
  const rel = relative(ROOT, filePath).replace(/\\/g, '/');
  const first = rel.split('/')[0];
  return LAYERS.includes(first) ? first : null;
}

function extractImports(content) {
  const specs = [];
  const importRegex = /(?:import|export)\s+(?:type\s+)?(?:[\s\S]*?\s+from\s+)?['"]([^'"]+)['"]/g;
  let match;
  while ((match = importRegex.exec(content)) !== null) {
    specs.push(match[1]);
  }
  const dynamicRegex = /import\(\s*['"]([^'"]+)['"]\s*\)/g;
  while ((match = dynamicRegex.exec(content)) !== null) {
    specs.push(match[1]);
  }
  return specs;
}

function resolveTargetLayer(spec, fromFile) {
  if (spec.startsWith('@/')) {
    const sub = spec.slice(2).split('/')[0];
    return LAYERS.includes(sub) ? sub : null;
  }
  if (spec.startsWith('.')) {
    const abs = resolve(fromFile, '..', spec);
    return getLayer(abs);
  }
  return null;
}

const ALLOWED_LAYER_IMPORTS = {
  core: new Set(['core']),
  application: new Set(['core', 'application']),
  store: new Set(['core', 'application', 'store']),
  components: new Set(['core', 'store', 'i18n', 'components']),
  adapters: new Set(['core', 'adapters']),
  i18n: new Set(['core', 'i18n']),
  workers: new Set(['core', 'adapters', 'workers']),
  app: new Set(LAYERS),
};

const FORBIDDEN_CORE_PACKAGES = [
  'react',
  'react-dom',
  'next',
  '@xyflow/react',
  'zustand',
  'zundo',
  'elkjs',
  'html-to-image',
  'jspdf',
];

const CORE_IMPURE_GLOBALS = [
  /\bwindow\b/,
  /\bdocument\b/,
  /\blocalStorage\b/,
  /\bsessionStorage\b/,
  /\bDate\.now\b/,
  /\bnew Date\(\s*\)/,
  /\bMath\.random\b/,
  /\bcrypto\.randomUUID\b/,
];

let errors = [];

if (statSync(ROOT).isDirectory()) {
  const files = walk(ROOT);
  for (const file of files) {
    const layer = getLayer(file);
    if (!layer) continue;
    const rel = relative(process.cwd(), file).replace(/\\/g, '/');
    const content = readFileSync(file, 'utf8');
    const specs = extractImports(content);

    for (const spec of specs) {
      if (layer === 'core' || layer === 'application') {
        for (const pkg of FORBIDDEN_CORE_PACKAGES) {
          if (spec === pkg || spec.startsWith(`${pkg}/`)) {
            errors.push(`${rel}: forbidden package import "${spec}" in ${layer}`);
          }
        }
      }
      const targetLayer = resolveTargetLayer(spec, file);
      if (targetLayer && !ALLOWED_LAYER_IMPORTS[layer].has(targetLayer)) {
        errors.push(`${rel}: layer "${layer}" cannot import layer "${targetLayer}" ("${spec}")`);
      }
    }

    if (layer === 'core') {
      const stripped = content
        .replace(/\/\/.*$/gm, '')
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/(['"`])(?:\\.|(?!\1).)*\1/g, '""');
      for (const rx of CORE_IMPURE_GLOBALS) {
        if (rx.test(stripped)) {
          errors.push(`${rel}: impure global/runtime call ${rx} forbidden in core`);
        }
      }
    }
  }
}

if (errors.length > 0) {
  console.error('Import boundary check failed:\n' + errors.map((e) => `  - ${e}`).join('\n'));
  process.exit(1);
}

console.log('Import boundary check passed.');
