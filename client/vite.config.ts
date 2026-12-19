import { defineConfig, type Plugin } from 'vite';
import path from 'path';
import fs from 'fs';
import zlib from 'zlib';
import { createRequire } from 'module';
import crypto from 'crypto';
import postcss from 'postcss';
import { ringCss } from './ring-css';
import { versionPublicRefs } from './public-versions';
import { keepBuilds, type BuildManifest } from './keep-builds';

// ZOO_API lets a second dev copy (a worktree) proxy to its own server port
const API = process.env.ZOO_API || 'http://localhost:3456';

// CrazyGames build (npm run build:crazygames): VITE_PORTAL=crazygames. Same game, served from the portal's own origin, so it
// talks to the game server at VITE_SERVER_URL; one page (no labs, no site pages), relative paths, no client/public/lab.
const PORTAL = process.env.VITE_PORTAL === 'crazygames';
const SERVER_URL = (process.env.VITE_SERVER_URL || '').replace(/\/+$/, '');

/** An English text of the packs (shared/i18n/en/<ns>.json, dotted keys), read at build time for the CG page's static texts. */
function enText(ns: string, key: string): unknown {
  try { const pack = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../shared/i18n/en', `${ns}.json`), 'utf8')); return key.split('.').reduce((o: any, k) => (o == null ? o : o[k]), pack); } catch { return undefined; }
}
function crazyGamesPage(): Plugin {
  return {
    name: 'crazygames-page',
    transformIndexHtml(html) {
      return html
        .replace('<script defer src="/socket.io/socket.io.js"></script>', `<script defer src="${SERVER_URL}/socket.io/socket.io.js"></script>\n<script defer src="https://sdk.crazygames.com/crazygames-sdk-v3.js"></script>`)
        // the portal's reviewers read English: the static title and description (until JS runs) are English too
        .replace(/<title>[^<]*<\/title>/, '<title>MadZoo: Spirit Beast Duel – Free online beast card duel game</title>')
        // every static text the page shows before the language pack runs (the loading bar first) is English too
        .replace(/<html lang="vi"/, '<html lang="en"')
        .replace(/data-i18n="([\w-]+)\.([\w.-]+)"([^>]*)>([^<]*)/g, (all, ns, key, rest) => { const v = enText(ns, key); return typeof v === 'string' ? `data-i18n="${ns}.${key}"${rest}>${v.replace(/</g, '&lt;')}` : all; })
        .replace(/<span data-i18n-rich="([\w-]+)\.([\w.-]+)">[\s\S]*?<\/span>/g, (all, ns, key) => { const v = enText(ns, key); return typeof v === 'string' ? `<span data-i18n-rich="${ns}.${key}">${v}</span>` : all; })
        .replace(/<[a-z][^>]*data-i18n-(?:title|aria|placeholder)="[^"]*"[^>]*>/g, tag => tag.replace(/data-i18n-(title|aria|placeholder)="([\w-]+)\.([\w.-]+)"/g, (a, kind, ns, key) => a) // (keep the hooks)
          .replace(/(title|aria-label|placeholder)="[^"]*"/g, (attr, name) => { const hook = name === 'aria-label' ? 'aria' : name; const m = tag.match(new RegExp(`data-i18n-${hook}="([\\w-]+)\\.([\\w.-]+)"`)); const v = m && enText(m[1], m[2]); return typeof v === 'string' ? `${name}="${v.replace(/"/g, '&quot;')}"` : attr; }))
        .replace(/<meta name="description" content="[^"]*">/, '<meta name="description" content="Hunt Spirit Beasts in card duels, carry the winners home to raise and ride, and show them off in the Zoo plaza with friends. Free, plays right in the browser.">')
        .replace(/<link rel="manifest"[^>]*>\s*/, '')
        .replace(/<link rel="canonical"[^>]*>\s*/, '')
        .replace(/<a class="about-link"[^>]*>[^<]*<\/a>\s*/, '') // a link to our own site pages: nothing leaves the game
        // our site's share cards and search data name zoosaga.online: the portal page is CrazyGames', not ours
        .replace(/<meta (property|name)="(og|twitter):[^>]*>\s*/g, '')
        .replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>\s*/g, '');
    },
    // Not for the portal's zip: the local-only lab sample, site files
    closeBundle() {
      const out = path.resolve(__dirname, 'dist-crazygames');
      for (const f of ['lab', 'robots.txt', 'sitemap.xml', 'manifest.webmanifest']) fs.rmSync(path.join(out, f), { recursive: true, force: true });
    },
  };
}

/**
 * Hash of the game data (+ each language's overlays) this build bundles: the page compares it with the server's
 * (GET /api/game-data) and downloads the live data only when they differ (shared/game-data-sync.ts). Unknown = '{}': always asks.
 */
function gameDataHashes(): string {
  try { return JSON.stringify(createRequire(__filename)('../server/src/game-data-payload.js').snapshotAll()); } catch (e) { console.warn('game-data hashes:', e); return '{}'; }
}

/**
 * The bundle carries only the game-data the client reads (shared/client-data-tree.json, `npm run data:tree`; the server
 * keeps the whole): every game-data fragment and name overlay is cut to that tree as it is read. The server's payload
 * (server/src/game-data-payload.js clientPart) cuts the same way, so the hashes agree.
 */
function clientDataOnly(): Plugin {
  const { clientPart } = createRequire(__filename)('../server/src/game-data-payload.js');
  const dir = path.resolve(__dirname, '../shared/game-data') + path.sep;
  return {
    name: 'client-data-only',
    enforce: 'pre',
    transform(code, id) {
      const file = id.split('?')[0];
      if (!file.startsWith(dir) || !file.endsWith('.json')) return null;
      return { code: JSON.stringify(clientPart(JSON.parse(code))), map: null };
    },
  };
}

/**
 * `virtual:i18n-langs`: for every language but the bundled Vietnamese, TWO modules: all its text packs
 * (shared/i18n/<lang>/*.json) and all its game-data name overlays (shared/game-data/i18n/<lang>/*.json). A language is then
 * one or two downloads instead of ~100 tiny ones (i18n-load.js). A new language = a new folder, no code change, as before.
 */
function i18nLangs(): Plugin {
  const LIST = 'virtual:i18n-langs', PACK = 'virtual:i18n-pack/', OVER = 'virtual:i18n-overlay/';
  const shared = path.resolve(__dirname, '../shared');
  const files = (dir: string) => (fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => f.endsWith('.json') && f !== '_meta.json').sort() : []);
  const langs = () => fs.readdirSync(path.join(shared, 'i18n')).filter(l => l !== 'vi' && fs.statSync(path.join(shared, 'i18n', l)).isDirectory());
  const module = (root: string, lang: string) => {
    const lines: string[] = [], items: string[] = [];
    for (const f of files(path.join(shared, root, lang))) {
      lines.push(`import p${items.length} from ${JSON.stringify(path.join(shared, root, lang, f).replace(/\\/g, '/'))};`);
      items.push(`[${JSON.stringify(f)}, p${items.length}]`);
    }
    return `${lines.join('\n')}\nexport default [${items.join(', ')}];`;
  };
  return {
    name: 'i18n-langs',
    resolveId(id) { return id === LIST || id.startsWith(PACK) || id.startsWith(OVER) ? '\0' + id : null; },
    load(id) {
      if (id === '\0' + LIST) return `export default {\n${langs().map(l => `  ${JSON.stringify(l)}: { packs: () => import(${JSON.stringify(PACK + l)}), overlays: () => import(${JSON.stringify(OVER + l)}) },`).join('\n')}\n};`;
      if (id.startsWith('\0' + PACK)) return module('i18n', id.slice(1 + PACK.length));
      if (id.startsWith('\0' + OVER)) return module('game-data/i18n', id.slice(1 + OVER.length));
      return null;
    },
  };
}

/**
 * `virtual:asset-versions`: a short content hash of every file in client/public/duel and client/public/sfx
 * ({ 'duel/ui/card-back.webp': 'a1b2c3', ... }). client/src/ui/asset-url.js appends it as `?v=`, so a changed painting has a
 * new address (a phone that cached the old one never shows it) and the server can keep these files `immutable`
 * (server/src/client-static.js). The same hash goes into every `url(/duel/...)` of the stylesheets.
 */
const ASSET_URL_IN_CSS = /url\((['"]?)\/((?:duel|sfx)\/[^'")?\s]+)\1\)/g;
const ASSET_HASHES = { get: (): Record<string, string> => ({}) };
function assetVersions(): Plugin {
  const ID = 'virtual:asset-versions';
  const pub = path.resolve(__dirname, 'public');
  let table: Record<string, string> | null = null;
  const build = () => {
    const out: Record<string, string> = {};
    const walk = (dir: string) => {
      for (const e of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
        const f = path.join(dir, e.name);
        if (e.isDirectory()) walk(f);
        else out[path.relative(pub, f).split(path.sep).join('/')] = crypto.createHash('sha1').update(fs.readFileSync(f)).digest('hex').slice(0, 6);
      }
    };
    for (const d of ['duel', 'sfx']) if (fs.existsSync(path.join(pub, d))) walk(path.join(pub, d));
    return out;
  };
  const get = () => table || (table = build());
  ASSET_HASHES.get = get;
  return {
    name: 'asset-versions',
    enforce: 'pre',
    buildStart() { table = null; },
    resolveId(id) { return id === ID ? '\0' + ID : null; },
    load(id) { return id === '\0' + ID ? `export default ${JSON.stringify(get())};` : null; },
    // the page's own preloads of the title pictures must name the exact address the stylesheet asks for
    transformIndexHtml(html) {
      const t = get();
      return html.replace(/(<link rel="preload"[^>]*href=")\/((?:duel|sfx)\/[^"?]+)"/g, (all, a, rel) => (t[rel] ? `${a}/${rel}?v=${t[rel]}"` : all));
    },
    // (the stylesheets: the `css.postcss` plugin below, after @import is inlined)
  };
}

/**
 * Fixed-name files of client/public that index.html names (load-bar.js, manifest, favicon, icons) get `?v=<content hash>`:
 * a CDN or browser may keep a fixed name for hours, and a normal tab would then run an old script under the new page
 * (client/public-versions.ts). /duel and /sfx are `assetVersions` above. Also runs for the CrazyGames page (same index.html).
 * A reference that is no public file and no source file of the client warns, and stays as written (never `?v=undefined`).
 * Build only: the dev server serves public files uncached.
 */
function publicVersions(): Plugin {
  const pub = path.resolve(__dirname, 'public');
  const hashOf = (rel: string) => {
    const f = path.join(pub, rel);
    if (!f.startsWith(pub + path.sep) || !fs.existsSync(f) || !fs.statSync(f).isFile()) return undefined;
    return crypto.createHash('sha1').update(fs.readFileSync(f)).digest('hex').slice(0, 6);
  };
  return {
    name: 'public-versions',
    apply: 'build',
    transformIndexHtml: {
      order: 'pre',
      handler(html) {
        return versionPublicRefs(html, hashOf, {
          // (/duel and /sfx: assetVersions; src/, socket.io: vite's own sources and the server; a file beside index.html: vite's)
          skip: rel => /^(duel|sfx|src|socket\.io)\//.test(rel) || fs.existsSync(path.resolve(__dirname, rel)),
          onUnknown: rel => console.warn(`public-versions: "${rel}" in index.html is not a file of client/public; left as written`),
        });
      },
    },
  };
}

/**
 * The built page asks for its stylesheets before the preloaded scripts. Vite writes the preloads first, and on a link that
 * serves a few files at a time they fill every connection, so the stylesheet (which holds the first paint) waits behind
 * a megabyte of code.
 */
function cssFirst(): Plugin {
  return {
    name: 'css-first',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(html) {
        const links = html.match(/^[ \t]*<link rel="stylesheet"[^>]*>\n?/gm) || [];
        const at = html.search(/^[ \t]*<script type="module" crossorigin src=/m);
        if (!links.length || at < 0) return html;
        let out = html;
        for (const l of links) out = out.replace(l, '');
        const i = out.search(/^[ \t]*<script type="module" crossorigin src=/m);
        return out.slice(0, i) + links.join('') + out.slice(i);
      },
    },
  };
}

/**
 * The build keeps the hashed files of the last 3 builds under dist/assets (a tab still on the previous build asks for its
 * lazy chunks by name). dist/.builds.json lists each build's files; the older builds' files go (with their .br/.gz).
 * Everything outside assets/ is rewritten by every build, so it is cleared first (no stale page or public copy stays).
 */
function keepBuildAssets(): Plugin {
  const out = path.resolve(__dirname, PORTAL ? 'dist-crazygames' : 'dist');
  const file = path.join(out, '.builds.json');
  let written: string[] = [];
  return {
    name: 'keep-build-assets',
    apply: 'build',
    buildStart() {
      if (!fs.existsSync(out)) return;
      for (const e of fs.readdirSync(out)) if (e !== 'assets' && e !== '.builds.json') fs.rmSync(path.join(out, e), { recursive: true, force: true });
    },
    writeBundle(_o, bundle) {
      written = Object.keys(bundle).filter(f => f.startsWith('assets/'));
    },
    closeBundle() {
      if (!written.length) return; // a failed build wrote nothing: keep the manifest as it is
      let old: BuildManifest | null = null;
      try { old = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { /* first build */ }
      const { manifest, remove } = keepBuilds(old, { id: String(Date.now()), files: written });
      for (const f of remove) for (const suffix of ['', '.br', '.gz']) fs.rmSync(path.join(out, f + suffix), { force: true });
      fs.writeFileSync(file, JSON.stringify(manifest));
      written = [];
    },
  };
}

/**
 * Precompressed copies of the text files of the web build: `<file>.br` and `<file>.gz` next to each, served by
 * server/src/client-static.js (a request costs no compression). Not for the portal's zip (it hosts the files itself).
 */
function precompress(): Plugin {
  return {
    name: 'precompress',
    apply: 'build',
    closeBundle() {
      const out = path.resolve(__dirname, 'dist');
      if (!fs.existsSync(out)) return; // (a failed build wrote nothing: its own error shows, not this step's)
      const walk = (dir: string): string[] => fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]));
      for (const f of walk(out)) {
        if (!/\.(js|mjs|css|html|json|svg|txt|xml|webmanifest)$/.test(f)) continue;
        const raw = fs.readFileSync(f);
        if (raw.length < 1024) continue;
        const br = zlib.brotliCompressSync(raw, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11, [zlib.constants.BROTLI_PARAM_SIZE_HINT]: raw.length } });
        const gz = zlib.gzipSync(raw, { level: 9 });
        if (br.length < raw.length) fs.writeFileSync(f + '.br', br);
        if (gz.length < raw.length) fs.writeFileSync(f + '.gz', gz);
      }
    },
  };
}

/**
 * Chunks of the production build (replaces ~225 small files on the first load with a few dozen, so a slow link pays the
 * round trips once). The "eager" modules are the ones the page runs at start: the static import closure of boot.ts and
 * main.ts (main.ts is a dynamic import of boot.ts, so rolldown's own `$initial` tag misses it). They are grouped by area; what
 * only loads on demand (the duel fight, the raid, the arena, the labs...) stays out of those chunks, lazy parts per feature
 * folder. Execution order stays the source order (output.strictExecutionOrder); a group never decides it.
 */
function chunking() {
  const ROOT = path.resolve(__dirname, '..').replace(/\\/g, '/') + '/';
  const eager = new Set<string>();
  const clean = (id: string) => id.replace(/\0/g, '').replace(/\?.*$/, '').replace(/\\/g, '/');
  const plugin: Plugin = {
    name: 'eager-modules',
    buildEnd() {
      const self = this as any;
      const start = [...self.getModuleIds()].filter((id: string) => /\/client\/src\/(boot\.ts|main\.ts)$/.test(clean(id)));
      const stack = [...start];
      while (stack.length) {
        const id = stack.pop()!;
        if (eager.has(id)) continue;
        eager.add(id);
        const info = self.getModuleInfo(id);
        if (info) for (const n of info.importedIds) stack.push(n);
      }
    },
  };
  const AREAS: [RegExp, string][] = [
    [/\/(species|spirit|person|outfit|hair|character|mounts|body|face)[^/]*$/, 'game-people'],
    [/\/(world|zone|builders|aquarium|water|ambience|nav|crowd|ground|sky|map)[^/]*$/, 'game-world'],
  ];
  const name = (raw: string): string | null => {
    const id = clean(raw);
    if (/\/node_modules\/three\/build\/three\.(core|module)\.js$/.test(id)) return 'three';
    if (/\/node_modules\/three\/build\/three\.(webgpu|tsl)\.js$/.test(id) || id.includes('/client/src/engine/gpu/')) return 'three-gpu';
    if (id.includes('virtual:asset-versions')) return 'asset-versions'; // (the paintings' hashes: one small file, apart from the code that changes more often)
    if (/\/i18n\/[a-z-]+\/_meta\.json$/.test(id)) return 'i18n-meta'; // each language's name, always read (the picker)
    let m = id.match(/(?:\/shared\/(game-data\/)?i18n\/|virtual:i18n-(pack|overlay)\/)([a-z-]+)(?:\/|$)/);
    if (m) return (m[1] || m[2] === 'overlay' ? 'names-' : 'i18n-') + m[3]; // one language's texts (and its name overlays): only that language downloads them
    const rel = id.startsWith(ROOT) ? id.slice(ROOT.length) : '';
    const isEager = eager.has(raw);
    if (!isEager) {
      m = rel.match(/^client\/src\/game\/([^/]+)\/.+\.js$/);
      return m ? 'feat-' + m[1] : null; // a feature folder loads as one file (the duel fight, the raid...)
    }
    if (rel.startsWith('shared/game-data')) return 'game-data';
    if (rel.startsWith('shared/')) return 'shared';
    if (id.includes('/node_modules/')) return 'vendor';
    if (rel.startsWith('client/src/vendor/')) return 'pixelfx';
    if (rel.startsWith('client/src/engine/')) return 'engine';
    if (rel.startsWith('client/src/audio/')) return 'audio';
    if (rel.startsWith('client/src/ui/')) return 'ui';
    m = rel.match(/^client\/src\/game\/([^/]+)\/.+\.js$/);
    if (m) return /^(voxel|flair|comedy|homestead)$/.test(m[1]) ? 'game-' + m[1] : 'game-parts';
    if (rel.startsWith('client/src/game/')) { for (const [re, n] of AREAS) if (re.test(rel)) return n; return 'game-core'; }
    return 'app';
  };
  return { plugin, groups: [{ name, includeDependenciesRecursively: false }] };
}
const CHUNKS = chunking();

/** Old stylesheets have no @layer of their own. Wrap each one in ui-legacy (declared first in styles/index.css)
 *  so ui-tokens / ui-base / ui-components / ui-features always win, while the old sheets keep their relative order. */
const legacyLayer = {
  postcssPlugin: 'ui-legacy-layer',
  Once(root: any, { result }: { result: any }) {
    const from = String(result.opts?.from || '').split('?')[0];
    if (!from.includes(`${path.sep}client${path.sep}src${path.sep}`)) return;
    if (from.includes(`${path.sep}ui2${path.sep}`) || from.includes(`${path.sep}ui-packs${path.sep}`)) return;
    // styles/* enter ui-legacy through @import layer() in index.css. wardrobe.css is imported from JS, so it is wrapped here.
    if (from.includes(`${path.sep}styles${path.sep}`) && !from.endsWith(`${path.sep}wardrobe.css`)) return;
    let layered = false;
    root.walkAtRules('layer', () => { layered = true; });
    if (layered || !root.nodes || root.nodes.length === 0) return;
    const nodes = root.nodes.slice();
    for (const n of nodes) n.remove();
    const layer = postcss.atRule({ name: 'layer', params: 'ui-legacy' });
    layer.append(nodes);
    root.append(layer);
  },
};

/** PostCSS step: `url(/duel/x.webp)` of any stylesheet (also the @imported ones) gets the same `?v=<hash>` as assetUrl() gives. */
const assetVersionsCss = {
  postcssPlugin: 'asset-versions-css',
  Declaration(decl: any) {
    if (!decl.value.includes('/duel/') && !decl.value.includes('/sfx/')) return;
    const t = ASSET_HASHES.get();
    decl.value = decl.value.replace(ASSET_URL_IN_CSS, (all: string, q: string, rel: string) => (t[rel] ? `url(${q}/${rel}?v=${t[rel]}${q})` : all));
  },
};

export default defineConfig({
  css: { postcss: { plugins: [assetVersionsCss, ringCss, legacyLayer] } },
  define: {
    __GAME_DATA_HASHES__: gameDataHashes(),
    __QA_TRACE__: JSON.stringify(process.env.VITE_QA === '1' && !PORTAL), // qa:smoke --trace's client half (client/src/qa-trace.js): false in every other build, so the module is dropped
  },
  plugins: [clientDataOnly(), i18nLangs(), assetVersions(), publicVersions(), CHUNKS.plugin, cssFirst(), ...(PORTAL ? [crazyGamesPage()] : [precompress()]), keepBuildAssets()],
  base: PORTAL ? './' : '/',
  // Module workers (game/film-worker.js loads pixel effects lazily: code-split, so not the default iife)
  worker: { format: 'es' },
  root: path.resolve(__dirname),
  resolve: {
    alias: {
      '@shared': path.resolve(__dirname, '../shared'),
    },
    extensions: ['.ts', '.js', '.mjs', '.json'],
  },
  server: {
    port: 5173,
    // Listen on all interfaces so phones and other machines on the LAN can join
    host: true,
    proxy: {
      '/socket.io': {
        target: API,
        ws: true,
      },
      '/api': {
        target: API,
      },
      '/auth': {
        target: API,
      },
      '/data': {
        target: API,
      },
    },
  },
  build: {
    outDir: path.resolve(__dirname, PORTAL ? 'dist-crazygames' : 'dist'),
    emptyOutDir: false, // keepBuildAssets() clears what is not assets/ and keeps the last 3 builds' assets
    sourcemap: process.env.VITE_QA === '1', // a QA build only: qa:smoke --trace turns bundle positions back into source lines
    rolldownOptions: {
      // Modules register content as a side effect (content.js defines the characters that hud.js lists when it
      // loads). With 12 entries, modules shared with the labs land in common chunks that would otherwise run in
      // chunk order, not import order: hud.js ran before content.js and the menu broke (2026-12-07).
      output: { strictExecutionOrder: true, codeSplitting: { groups: CHUNKS.groups } },
      input: PORTAL ? { main: path.resolve(__dirname, 'index.html') } : {
        main: path.resolve(__dirname, 'index.html'),
        about: path.resolve(__dirname, 'gioi-thieu.html'),
        aboutEn: path.resolve(__dirname, 'about.html'),
        spiritLab: path.resolve(__dirname, 'spirit-lab.html'), // dev page: every Linh Thú model, live (src/spirit-lab.js), not linked from the game
        soundLab: path.resolve(__dirname, 'sound-lab.html'), // dev page: every sample sound candidate next to the synth, with its effect (src/sound-lab.js), not linked from the game
        skillFxLab: path.resolve(__dirname, 'skill-fx-lab.html'), // dev page: every skill effect recipe × element × tier (src/skill-fx-lab.js), not linked from the game
        vfxLab: path.resolve(__dirname, 'vfx-lab.html'), // dev page: every code-name effect of game/skill-fx/vfx-names.js with filters and measures (src/vfx-lab.js), not linked from the game
        filmLab: path.resolve(__dirname, 'film-lab.html'), // dev page: the live view's film look (game/live-view/film) on a small homestead, each effect on/off, hour, shot, cost (src/film-lab.js), not linked from the game
        directorLab: path.resolve(__dirname, 'director-lab.html'), // dev page: the live view's film director (game/live-view/director) on the homestead with Nana's made-up day, each shot, the log of cuts, ×4 (src/director-lab.js), not linked from the game
        homeLab: path.resolve(__dirname, 'home-lab.html'), // dev page: the new yard pieces and furniture next to the old ones, day / night, quality, draw calls (src/home-lab.js), not linked from the game
        characterLab: path.resolve(__dirname, 'character-lab.html'), // dev page: a data-built character (Nana) with every animation and face (src/character-lab), not linked from the game
        skillLab: path.resolve(__dirname, 'skill-lab.html'), // dev page: the 3D approach to a skill on one board (src/skill-lab/), not linked from the game
        reviewLab: path.resolve(__dirname, 'review-lab.html'), // dev page: every 3D creature, idle and its skill (src/review-lab.js), not linked from the game
      },
    },
  },
});
