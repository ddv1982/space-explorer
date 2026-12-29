import { campaign, campaignModules, checkCampaign } from './scripts/checkCampaign.ts';
import { createHash } from 'node:crypto';
import { checkDestinations } from './scripts/checkDestinations.ts';
import * as math from './scripts/nativeMath.ts';
import { destinationModules, destinations } from './src/config/destinations.ts';
import { defineConfig, normalizePath } from 'vite';
import path from 'path';

// Browser tests run against the dev server (the harness is dev-only); keep their pages stable.
const e2e = process.env.SPACE_EXPLORER_E2E === '1';

// Keep the runtime exports stable for all consumers. Boot fills these containers
// from one content-hashed request before any scene builds shaders or audio.
function emptyTable(name: string, value: unknown) {
  return `export const ${name}=${Array.isArray(value) ? '[]' : '{}'};`;
}
const dataModules = new Map<string, string>();
for (const key of Object.keys(campaignModules) as (keyof typeof campaignModules)[]) {
  const [module, name] = campaignModules[key];
  dataModules.set(module, emptyTable(name, campaign[key]));
}
const tableImports: string[] = [];
for (const [module, tables] of Object.entries(destinationModules)) {
  const entries = Object.entries(tables);
  tableImports.push(`import { ${Object.keys(tables).join(',')} } from './${module}';`);
  dataModules.set('config/' + module, entries.map(([name, value]) => emptyTable(name, value)).join(''));
}
const boot = new Set<string>();
const consumers = new Map<string, number>();
let guardedPreload = false;
// Module ids have forward slashes on every system.
const source = normalizePath(path.resolve(import.meta.dirname, 'src'));

const bindings = path.resolve(import.meta.dirname, 'scripts/nativeMath.ts');
const engine = path.resolve(import.meta.dirname, 'scripts/engine.ts');
const aliases = {
  Math: ['Clamp', 'Linear', 'Between', 'FloatBetween', 'DegToRad'],
  'Scenes.Events': ['SHUTDOWN', 'DESTROY', 'UPDATE', 'PRE_RENDER'],
  BlendModes: ['ADD', 'NORMAL'],
  TintModes: ['MULTIPLY', 'FILL'],
  'Scale.Events': ['RESIZE'],
};

export default defineConfig({
  // The authoring modules expand scores and waves at build time. Ship their data as a
  // separately cached asset, keeping the generators out of the browser's module graph.
  plugins: [
    {
      name: 'arcade-bindings',
      apply: 'build',
      enforce: 'pre',
      transform(code, id) {
        // Leave the engine references for Rolldown's scoped inject pass below.
        // An unfamiliar import shape keeps normal module semantics.
        if (id.startsWith(`${source}/`) && id.endsWith('.ts') && code.includes("from 'phaser'"))
          return code.replace(/^import Phaser from 'phaser';$/m, '');
      },
    },
    {
      name: 'compact-shaders',
      apply: 'build',
      enforce: 'pre',
      transform(code, id) {
        const film = id.startsWith(`${source}/films/`);
        if (film || id.startsWith(`${source}/config/wonders/`))
          return {
            code: code.replace(film ? /\/\* glsl \*\/ `[^`]*`/g : /shaderSource\(`[^`]*`\)/g, (text) => {
              const short = text
                .split(/(\$\{[^}]*\})/)
                // The odd parts are TypeScript, which stays as it is.
                .map((part, i) => (i % 2 ? part : part.replace(/[ \t]*\/\/[^\n]*/g, '').replace(/\n\s+/g, '\n')))
                .join('');
              // The code after it keeps its line numbers.
              const lost = text.split('\n').length - short.split('\n').length;
              return `${short.slice(0, -1)}${'\n'.repeat(lost)}${short.at(-1)}`;
            }),
            map: null,
          };
      },
    },
    {
      name: 'retry-scene-imports',
      apply: 'build',
      enforce: 'post',
      buildStart() {
        guardedPreload = false;
      },
      transform(code, id) {
        if (id !== '\0vite/preload-helper.js') return;
        // A failed static dependency can poison every importing scene in WebKit.
        // Use Vite's own preload deduplication and failure eviction, but wait
        // for the shared script before letting the browser import its parent.
        const link = 'const link = document.createElement("link")';
        if (!code.includes(link)) this.error('Missing Vite preload hook');
        guardedPreload = true;
        return (
          `import { checkScript } from '@/scenes/shared/moduleRequest';\n` +
          code.replace(link, `if (!isCss) return checkScript(dep.href); ${link}`)
        );
      },
      renderChunk(code, chunk) {
        if (!chunk.dynamicImports.length) return;
        if (!guardedPreload) this.error('Scene imports require guarded Vite preloads');
        // Only wrap the native import: the same URL can have different export
        // selectors (Passage and refit), which must also run on a retry.
        for (const file of chunk.dynamicImports) {
          const url = JSON.stringify('./' + path.posix.relative(path.posix.dirname(chunk.fileName), file));
          const call = 'import(' + url + ')';
          if (!code.includes(call)) this.error('Missing dynamic import for ' + file);
          code = code.replaceAll(call, `loadEntry(${url},()=>${call})`);
        }
        return (
          `const entries={};
          function loadEntry(url, first) {
            const n=entries[url]||0;
            return (n?import(url+'?retry='+n):first()).catch(cause=>{
              throw {cause, url:new URL(url+'?retry='+(n+1),import.meta.url).href, advance:()=>entries[url]=n+1};
            });
          }
` + code
        );
      },
    },
    {
      name: 'campaign-data',
      apply: 'build',
      buildEnd() {
        // Keep shared flight code lazy. Following static edges only avoids
        // pulling cinematics or exploration into the Command Deck.
        boot.clear();
        consumers.clear();
        for (const id of this.getModuleIds()) {
          const info = this.getModuleInfo(id);
          if (!info || (!info.isEntry && !info.dynamicImporters.length)) continue;
          const seen = info.isEntry ? boot : new Set<string>();
          const visit = (file: string) => {
            if (seen.has(file)) return;
            seen.add(file);
            consumers.set(file, (consumers.get(file) ?? 0) + 1);
            this.getModuleInfo(file)?.importedIds.forEach(visit);
          };
          visit(id);
        }
      },
      load(id) {
        if (!id.endsWith('.ts')) return;
        const key = path.relative(source, id).replaceAll(path.sep, '/').slice(0, -3);
        const emitCatalogue = (name: string, prefix: string, tables: object) => {
          const data = JSON.stringify(tables);
          const integrity = createHash('sha256').update(data).digest('base64');
          const ref = this.emitFile({ type: 'asset', name: `${name}.json`, source: data });
          return `export const ${prefix}Integrity='sha256-${integrity}',${prefix}Url=import.meta.ROLLUP_FILE_URL_${ref};`;
        };
        if (key === 'config/destinations') {
          checkDestinations(destinations);
          const exports = `export const destinations={${Object.keys(destinations).join(',')}};`;
          return tableImports.join('') + exports + emitCatalogue('destinations', 'surface', destinations);
        }
        if (key === 'config/levels/registry') {
          checkCampaign(campaign);
          return 'export const LEVELS=[];' + emitCatalogue('campaign', 'campaign', campaign);
        }
        return dataModules.get(key);
      },
    },
  ],
  server: e2e ? { hmr: false, watch: null } : undefined,
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './src'),
      // The game uses Arcade throughout. Phaser's published Arcade build omits Matter.js.
      phaser: path.resolve(import.meta.dirname, 'node_modules/phaser/dist/phaser-arcade-physics.min.js'),
    },
  },
  build: {
    target: 'es2020',
    // Only check new static dependencies. Entry scripts get fresh URLs
    // on retry, and the surface playback dependencies are already loaded.
    modulePreload: {
      resolveDependencies(url, deps, { hostType }) {
        if (hostType !== 'js') return deps;
        if (url.startsWith('assets/Surface-')) return deps.filter((dep) => dep.endsWith('.css'));
        return deps.filter((dep) => dep !== url && !dep.startsWith('assets/phaser-'));
      },
    },
    // Avoid legacy CSS expansion. Keep fallbacks through Safari 15.
    cssTarget: ['chrome90', 'firefox95', 'safari15'],
    chunkSizeWarningLimit: 1500,
    rollupOptions: {
      transform: {
        // Only unshadowed global Math calls are eligible. Keep the bindings
        // with Phaser so the engine never imports an application chunk.
        inject: Object.fromEntries([
          ...Object.keys(math).map((name) => ['Math.' + name, [bindings, name] as [string, string]]),
          ...Object.entries(aliases).flatMap(([group, keys]) =>
            keys.map((name) => ['Phaser.' + group + '.' + name, [engine, name] as [string, string]])
          ),
          ['Phaser', [engine, 'default'] as [string, string]],
        ]),
      },
      output: {
        // Shared chunks are referenced from many import tables. Preserve
        // meaningful names for scenes and the separately budgeted engine.
        chunkFileNames: ({ name, moduleIds }) => {
          if (name.endsWith('Scene') || ['phaser', 'Film', 'Spectacle'].includes(name))
            return 'assets/[name]-[hash].js';
          // The living wonder of a world loads with that world only.
          if (moduleIds.some((id) => /\/surface\/wonders\/(?!wonder)/.test(id)))
            return 'assets/Wonder-[name]-[hash].js';
          if (moduleIds.some((id) => id.includes('/scenes/surface/'))) return 'assets/Surface-[name]-[hash].js';
          return 'assets/[hash].js';
        },
        codeSplitting: {
          includeDependenciesRecursively: false,
          groups: [
            // The 3D films: only a dynamic import may reach these modules.
            {
              name: 'Film',
              test: (id) => id.includes('/node_modules/three/') || /\/src\/(films|shipyard)\//.test(id),
            },
            // The low pass and capital ships load beside GameScene, behind the sector loading screen.
            {
              name: 'Spectacle',
              test: (id) =>
                /\/src\/(scenes\/gameScene\/spectacle\/|systems\/flight\/setPiece|entities\/enemies\/boss\/(hull|CapitalRig))/.test(
                  id
                ),
            },
            { name: 'phaser', test: (id) => id === bindings || id.includes('/node_modules/phaser/') },
            // Combine the common surface imports shared by the Atlas, films and driving.
            {
              name: 'common',
              test(id) {
                if ((consumers.get(id) ?? 0) < 2) return false;
                if (id.includes('/scenes/surface/')) return true;
                if (id.includes('/systems/exploration/')) return !id.endsWith('/rewards.ts');
                const key = path.relative(source, id).replaceAll(path.sep, '/').slice(0, -3);
                return (
                  key === 'config/destinations' || (key.startsWith('config/') && key.slice(7) in destinationModules)
                );
              },
            },
            {
              name: 'flight',
              minShareCount: 2,
              test: (id) => id.startsWith(`${source}/`) && id.endsWith('.ts') && !boot.has(id),
            },
            // The deck already fetches every static dependency. Keep the module
            // preload polyfill in the HTML entry so Vite retains its script.
            {
              name: 'deck',
              test: (id) =>
                id === engine ||
                id.includes('preload-helper') ||
                (boot.has(id) && id.startsWith(`${source}/`) && id.endsWith('.ts')),
            },
            // Passage prefetches refit. Share their import table and compression window.
            {
              name: 'voyage',
              test: (id) =>
                /\/scenes\/(PassageScene|PlanetIntermissionScene|planetIntermission\/|passage\/|cinematics\/chapters)/.test(
                  id
                ),
            },
          ],
        },
      },
    },
  },
});
