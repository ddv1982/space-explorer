/// <reference types="bun" />
import { dirname, join } from 'node:path';

// Inspect emitted imports so a type-only dependency can never complete a cycle.
// Lazy scene imports are intentional load boundaries and do not link the startup graph.
const files = new Set([...new Bun.Glob('src/**/*.ts').scanSync('.')].sort());
const compiler = new Bun.Transpiler({ loader: 'ts' });
const graph = new Map<string, string[]>();
for (const file of files) {
  const js = compiler.transformSync(await Bun.file(file).text());
  const imports: string[] = [];
  for (const { kind, path } of compiler.scanImports(js)) {
    if (kind !== 'import-statement' || path.endsWith('.css')) continue;
    if (!path.startsWith('@/') && !path.startsWith('.')) continue;
    const base = path.startsWith('@/') ? 'src/' + path.slice(2) : join(dirname(file), path);
    const target = [base, base + '.ts', base + '/index.ts'].find((candidate) => files.has(candidate));
    if (!target) throw new Error(`Unresolved source import in ${file}: ${path}`);
    imports.push(target);
  }
  graph.set(file, imports);
}

const done = new Set<string>();
const stack: string[] = [];
function visit(file: string) {
  if (done.has(file)) return;
  const start = stack.indexOf(file);
  if (start !== -1) throw new Error('Runtime import cycle: ' + stack.slice(start).concat(file).join(' → '));
  stack.push(file);
  for (const child of graph.get(file)!) visit(child);
  stack.pop();
  done.add(file);
}
for (const file of files) visit(file);
console.log(`Checked ${files.size} source modules for static runtime cycles.`);

// A forgotten sheet can leave an entire screen unstyled without breaking the build.
const css = await Bun.file('src/ui/ui.css').text();
const sheets = new Set(new Bun.Glob('*.css').scanSync('src/ui/styles'));
for (const [, file] of css.matchAll(/@import\s+['"]\.\/styles\/([^'"]+)['"]/g)) {
  if (!sheets.delete(file)) throw new Error('Missing or repeated stylesheet in ui.css: ' + file);
}
if (sheets.size) throw new Error('Stylesheets missing from ui.css: ' + [...sheets].join(', '));
