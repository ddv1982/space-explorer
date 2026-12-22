/// <reference types="bun" />
import { dirname, join } from 'node:path';
import tseslint from '../lint/index.js';

const STATIC_IMPORT_NODE_TYPES = new Set(['ImportDeclaration', 'ExportNamedDeclaration', 'ExportAllDeclaration']);

/** Extracts all static `import` and `export ... from` specifiers via the TypeScript parser, retaining `import type` and `export type`. */
export function scanStaticImports(source: string): string[] {
  const parsed = tseslint.parser.parseForESLint(source, {
    ecmaVersion: 'latest',
    sourceType: 'module',
  });

  const specifiers: string[] = [];
  for (const node of parsed.ast.body) {
    if (STATIC_IMPORT_NODE_TYPES.has(node.type) && typeof node.source?.value === 'string') {
      specifiers.push(node.source.value);
    }
  }
  return specifiers;
}

const NON_SCENE_LAYERS = new Set(['config', 'storage', 'utils', 'entities', 'systems', 'ui']);
const STORAGE_FORBIDDEN_LAYERS = new Set(['config', 'scenes', 'systems', 'entities', 'ui']);
const CONFIG_FORBIDDEN_RUNTIME_LAYERS = new Set(['scenes', 'systems', 'entities', 'ui']);
const ENTITY_FORBIDDEN_LAYERS = new Set(['scenes', 'ui']);

function layerOf(file: string): string {
  return file.split('/')[1] ?? '';
}

function resolveSourceTarget(files: ReadonlySet<string>, file: string, specifier: string): string | null {
  if (specifier.endsWith('.css')) return null;
  if (!specifier.startsWith('@/') && !specifier.startsWith('.')) return null;
  const base = specifier.startsWith('@/') ? 'src/' + specifier.slice(2) : join(dirname(file), specifier);
  const target = [base, base + '.ts', base + '/index.ts'].find((candidate) => files.has(candidate));
  if (!target) throw new Error(`Unresolved source import in ${file}: ${specifier}`);
  return target;
}

export function checkLayerBoundary(sourceFile: string, targetFile: string, kind: 'static' | 'runtime'): string | null {
  const sourceLayer = layerOf(sourceFile);
  const targetLayer = layerOf(targetFile);
  if (kind === 'static') {
    if (NON_SCENE_LAYERS.has(sourceLayer) && targetLayer === 'scenes') {
      return `${sourceFile} must not import scene module ${targetFile}`;
    }
    if (sourceLayer === 'storage' && STORAGE_FORBIDDEN_LAYERS.has(targetLayer)) {
      return `${sourceFile} must not import ${targetLayer} module ${targetFile}`;
    }
    if (sourceLayer === 'entities' && ENTITY_FORBIDDEN_LAYERS.has(targetLayer)) {
      return `${sourceFile} must not import ${targetLayer} module ${targetFile}`;
    }
    return null;
  }
  if (sourceLayer === 'config' && CONFIG_FORBIDDEN_RUNTIME_LAYERS.has(targetLayer)) {
    return `${sourceFile} must not have a runtime import from ${targetLayer} module ${targetFile}`;
  }
  return null;
}

/** Three.js stays out of the game's own bundles: only the films and the ship models may use it. */
export function checkFilmImport(file: string, specifier: string): string | null {
  const layer = layerOf(file);
  if (!/^three(\/|$)/.test(specifier) || layer === 'films' || layer === 'shipyard') return null;
  return `${file} must reach Three.js through a lazy film in src/films/`;
}

if (import.meta.main) {
  // Inspect emitted imports so a type-only dependency can never complete a cycle.
  // Lazy scene imports are intentional load boundaries and do not link the startup graph.
  const files = new Set([...new Bun.Glob('src/**/*.ts').scanSync('.')].sort());
  const compiler = new Bun.Transpiler({ loader: 'ts' });
  const runtimeGraph = new Map<string, string[]>();
  const boundaryViolations: string[] = [];

  for (const file of files) {
    const source = await Bun.file(file).text();

    // Enforce architectural dependency direction on all static imports, including `import type`.
    for (const specifier of scanStaticImports(source)) {
      const film = checkFilmImport(file, specifier);
      if (film) boundaryViolations.push(film);
      const target = resolveSourceTarget(files, file, specifier);
      if (!target) continue;
      const violation = checkLayerBoundary(file, target, 'static');
      if (violation) boundaryViolations.push(violation);
    }

    const js = compiler.transformSync(source);
    if (layerOf(file) !== 'storage' && /\blocalStorage\b/.test(js)) {
      boundaryViolations.push(`${file} must access browser storage through src/storage/ instead of localStorage`);
    }
    if (!['films', 'shipyard'].includes(layerOf(file)))
      for (const { kind, path } of compiler.scanImports(js))
        if (kind === 'import-statement' && /(^|\/)(films|shipyard)(\/|$)/.test(path))
          boundaryViolations.push(`${file} must load ${path} with a dynamic import`);
    const runtimeImports: string[] = [];
    for (const { kind, path } of compiler.scanImports(js)) {
      if (kind !== 'import-statement') continue;
      const target = resolveSourceTarget(files, file, path);
      if (!target) continue;
      const violation = checkLayerBoundary(file, target, 'runtime');
      if (violation) boundaryViolations.push(violation);
      runtimeImports.push(target);
    }
    runtimeGraph.set(file, runtimeImports);
  }

  if (boundaryViolations.length > 0) {
    throw new Error('Architecture boundary violations:\n' + boundaryViolations.join('\n'));
  }

  const done = new Set<string>();
  const stack: string[] = [];
  function visit(file: string) {
    if (done.has(file)) return;
    const start = stack.indexOf(file);
    if (start !== -1) throw new Error('Runtime import cycle: ' + stack.slice(start).concat(file).join(' → '));
    stack.push(file);
    for (const child of runtimeGraph.get(file)!) visit(child);
    stack.pop();
    done.add(file);
  }
  for (const file of files) visit(file);
  console.log(`Checked ${files.size} source modules for static runtime cycles and layer boundaries.`);

  // A forgotten sheet can leave an entire screen unstyled without breaking the build.
  const css = await Bun.file('src/ui/ui.css').text();
  const sheets = new Set(new Bun.Glob('*.css').scanSync('src/ui/styles'));
  for (const [, file] of css.matchAll(/@import\s+['"]\.\/styles\/([^'"]+)['"]/g)) {
    if (!sheets.delete(file)) throw new Error('Missing or repeated stylesheet in ui.css: ' + file);
  }
  if (sheets.size) throw new Error('Stylesheets missing from ui.css: ' + [...sheets].join(', '));
}
