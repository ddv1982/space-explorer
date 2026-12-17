import { destinationModules, destinations } from './src/config/destinations.ts';
import { fleetCatalog } from './src/config/fleetCatalog.ts';
import { PLANET_INTERMISSION_PROFILES } from './src/config/planetProfiles.ts';
import { shaders } from './src/config/shaders.ts';
import { SFX } from './src/systems/audio/sfx/recipes.ts';
import { SECTOR_PATHS } from './src/config/flightPaths.ts';
import { EXPEDITION } from './src/config/sites.ts';
import { CROSSINGS } from './src/config/crossings.ts';
import { defineConfig } from 'vite';
import path from 'path';
import { story } from './src/config/story/catalog.ts';
import { LEVELS } from './src/config/levels/registry.ts';

// Browser tests run against the dev server (the harness is dev-only); keep their pages stable.
const e2e = process.env.SPACE_EXPLORER_E2E === '1';

// Keep the runtime exports stable for all consumers. Boot fills these containers
// from one content-hashed request before any scene builds shaders or audio.
const dataModules = new Map([
  ['config/fleetCatalog', 'export const fleetCatalog = {};'],
  ['config/story/catalog', 'export const story = {};'],
  ['config/flightPaths', 'export const SECTOR_PATHS = [];'],
  ['config/sites', 'export const EXPEDITION = [];'],
  ['config/crossings', 'export const CROSSINGS = [];'],
  ['config/planetProfiles', 'export const PLANET_INTERMISSION_PROFILES = [];'],
  ['config/shaders', 'export const shaders = {};'],
  ['systems/audio/sfx/recipes', 'export const SFX = {};'],
]);
const tableImports: string[] = [];
for (const [module, tables] of Object.entries(destinationModules)) {
  const entries = Object.entries(tables);
  tableImports.push(`import { ${Object.keys(tables).join(',')} } from './${module}';`);
  dataModules.set(
    'config/' + module,
    entries.map(([name, value]) => `export const ${name}=${Array.isArray(value) ? '[]' : '{}'};`).join('')
  );
}
const source = path.resolve(import.meta.dirname, 'src');

export default defineConfig({
  // The authoring modules expand scores and waves at build time. Ship their data as a
  // separately cached asset, keeping the generators out of the browser's module graph.
  plugins: [
    {
      name: 'campaign-data',
      apply: 'build',
      load(id) {
        if (!id.endsWith('.ts')) return;
        const key = path.relative(source, id).replaceAll(path.sep, '/').slice(0, -3);
        if (key === 'config/destinations') {
          const ref = this.emitFile({ type: 'asset', name: 'destinations.json', source: JSON.stringify(destinations) });
          return `${tableImports.join('')}export const destinations={${Object.keys(destinations).join(',')}},surfaceUrl=import.meta.ROLLUP_FILE_URL_${ref};`;
        }
        if (key !== 'config/levels/registry') return dataModules.get(key);
        const ref = this.emitFile({
          type: 'asset',
          name: 'campaign.json',
          source: JSON.stringify({
            levels: LEVELS,
            fleetCatalog,
            story,
            paths: SECTOR_PATHS,
            sites: EXPEDITION,
            crossings: CROSSINGS,
            shaders,
            sounds: SFX,
            planets: PLANET_INTERMISSION_PROFILES,
          }),
        });
        return `export const LEVELS = []; export const campaignUrl = import.meta.ROLLUP_FILE_URL_${ref};`;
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
    // The Atlas has already loaded the app and renderer dependencies.
    // Avoid a second preload of the entry script in WebKit.
    modulePreload: {
      resolveDependencies(url, deps, { hostType }) {
        if (hostType === 'js' && url.startsWith('assets/Surface-'))
          return deps.filter((dep) => dep === url || dep.endsWith('.css'));
        return deps;
      },
    },
    // Avoid legacy CSS expansion. Keep fallbacks through Safari 15.
    cssTarget: ['chrome90', 'firefox95', 'safari15'],
    chunkSizeWarningLimit: 1500,
    rollupOptions: {
      output: {
        // Shared chunks are referenced from many import tables. Preserve
        // meaningful names for scenes and the separately budgeted engine.
        chunkFileNames: ({ name, moduleIds }) => {
          if (name.endsWith('Scene') || name === 'phaser') return 'assets/[name]-[hash].js';
          if (moduleIds.some((id) => id.includes('/scenes/surface/'))) return 'assets/Surface-[name]-[hash].js';
          return 'assets/[hash].js';
        },
        codeSplitting: {
          includeDependenciesRecursively: false,
          groups: [
            { name: 'phaser', test: /node_modules\/phaser\// },
            // Combine the common surface imports shared by the Atlas, films and driving.
            {
              name: 'common',
              test(id) {
                if (id.includes('/scenes/surface/')) return true;
                if (id.includes('/systems/exploration/')) return !id.endsWith('/rewards.ts');
                const key = path.relative(source, id).replaceAll(path.sep, '/').slice(0, -3);
                return (
                  key === 'config/destinations' || (key.startsWith('config/') && key.slice(7) in destinationModules)
                );
              },
              minShareCount: 2,
            },
          ],
        },
      },
    },
  },
});
