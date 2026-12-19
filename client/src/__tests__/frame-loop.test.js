/**
 * One frame loop (static scans of the sources, no browser):
 * - requestAnimationFrame only in the frame loop itself (game/app.js), the refresh-rate probe (perf-beacon.js),
 *   the dev lab pages (each its own page with its own frame) and a few one-shot "wait one paint" calls. Every
 *   other per-frame job is a frame hook (game/frame-hooks.js `onFrame` / `whileFrame`), so it runs inside the
 *   paced frame (60 fps, 30 with the battery saver) and is timed in ?stats.
 * - no setInterval faster than 10 a second (an animation loop by another name).
 * - effect and chaos-view modules: the meshes and materials they make inside functions (one per effect = a draw
 *   call and maybe a shader compile each) may only go down (render.md, effects: shared InstancedMesh, fx.js).
 * The lists below may only shrink: when a number goes down, lower it here.
 */
import fs from 'fs';
import path from 'path';

const SRC = path.resolve(__dirname, '..');
const rel = f => path.relative(SRC, f).split(path.sep).join('/');
function sources(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(d => {
    const p = path.join(dir, d.name);
    if (d.isDirectory()) return d.name === '__tests__' ? [] : sources(p);
    return /\.(js|ts)$/.test(d.name) ? [p] : [];
  });
}
const code = s => s.split('\n').filter(l => !/^\s*(\/\/|\*|\/\*)/.test(l)); // comment lines do not count
const FILES = sources(SRC);

// file → number of requestAnimationFrame mentions it may have
const RAF_ALLOWED = {
  'game/app.js': 2,           // the frame loop
  'game/frame-hooks.js': 2,   // nextFrame(): the one shared one-shot next-frame helper (every view uses it)
  'perf-beacon.js': 2,        // measures the screen's refresh rate: must see every vsync
  // one-shot: wait one paint (a CSS transition starts, a layout exists), never a loop
  // the dim fades in
  'ui/hud-frame.js': 2,       // relayout() measures once on the next frame
  'ui/hud.js': 2,             // dock height once shown; the flash (two paints)
  // map editor redraw, coalesced
  // dev lab pages (not the game): their own page, their own frame
  'character-lab/main.js': 4,
  'size-lab.js': 1,
  'skill-fx-lab.js': 3, 'vfx-lab.js': 3, 'home-lab.js': 2, 'director-lab.js': 2, 'film-lab.js': 2, 'sound-lab.js': 3, 'spirit-lab.js': 2, 'review-lab.js': 2, 'skill-lab/main.js': 2,
};

describe('one frame loop', () => {
  test('requestAnimationFrame only in the allowed files (the list may only shrink)', () => {
    const found = {};
    for (const f of FILES) {
      const n = code(fs.readFileSync(f, 'utf8')).join('\n').split(/\brequestAnimationFrame\b/).length - 1;
      if (n) found[rel(f)] = n;
    }
    const bad = [];
    for (const [f, n] of Object.entries(found)) {
      const max = RAF_ALLOWED[f];
      if (max === undefined) bad.push(`${f}: ${n} (use onFrame / whileFrame from game/frame-hooks.js)`);
      else if (n > max) bad.push(`${f}: ${n} > ${max} (use onFrame / whileFrame from game/frame-hooks.js)`);
      else if (n < max) bad.push(`${f}: ${n} < ${max} (good: lower RAF_ALLOWED)`);
    }
    for (const f of Object.keys(RAF_ALLOWED)) if (!found[f]) bad.push(`${f}: none left (good: drop it from RAF_ALLOWED)`);
    expect(bad).toEqual([]);
  });

  test('no setInterval faster than 10 a second', () => {
    const bad = [];
    for (const f of FILES) {
      code(fs.readFileSync(f, 'utf8')).forEach((l, i) => {
        for (const m of l.matchAll(/setInterval\([^;]*?,\s*(\d+)\s*\)/g)) if (+m[1] < 100) bad.push(`${rel(f)}:${i + 1} ${m[1]} ms`);
      });
    }
    expect(bad).toEqual([]);
  });
});

/* ── Meshes and materials made inside functions of effect / chaos-view modules ───────────────── */
const NEW_DRAWN = /new (?:THREE\.)?(?:Mesh|InstancedMesh|Points|Sprite|Line|LineSegments|\w*Material)\(/g;
// effect modules (fx in the name), chaos views (defineChaosView), and the effect copies the audit found
const EXTRA = ['game/chaos-look.js', 'game/hide-seek/index.js', 'game/race/index.js', 'game/world-social.js', 'game/raid/egg-hatch.js', 'game/animal-actions.js'];
function inScope(f, src) {
  const r = rel(f);
  return (r.startsWith('game/') && /fx/.test(r)) || /defineChaosView\(/.test(src) || EXTRA.includes(r);
}
/** Indented lines only: a module-level constant (shared by every effect) does not count. */
const countNew = src => code(src).filter(l => /^\s/.test(l)).reduce((n, l) => n + (l.match(NEW_DRAWN) || []).length, 0);

// Frozen 2026-12-09; may only go down
const DRAWN_BASELINE = {
  'game/animal-actions.js': 3, 'game/arena/fx.js': 4,
  'game/comedy/comedy-fx.js': 4, 'game/fx-warm.js': 2, 'game/fx.js': 3,
  'game/lane-race/fx.js': 1, 'game/pixel-fx.js': 2, 'game/race/index.js': 11, 'game/raid/egg-hatch.js': 4,
  'game/brawl-fx/pieces.js': 2, 'game/brawl-fx/words.js': 2, // brawl-fx: fixed pools made once per createBrawlFx (instanced puffs/limbs/stars/shots, one word-sprite pool), nothing per blow
  'game/skill-fx/stage.js': 4, 'game/skill-show/vfx.js': 8, // vfx.js: a fixed pool made once in the VFX constructor (instanced layers, 2 ribbon sets, 2 decals), reused by every skill, nothing per cast
  'game/spirit-fx/burst.js': 9,
  'game/world-life-fx.js': 5,
};
// chaos-fx.js was a second effect library (a mesh and material per effect), folded into fx.js 2026-12-09: it stays gone

describe('effect draw budget (meshes / materials made per effect)', () => {
  const counts = {};
  for (const f of FILES) {
    const src = fs.readFileSync(f, 'utf8');
    if (!inScope(f, src)) continue;
    const n = countNew(src);
    if (n || DRAWN_BASELINE[rel(f)] !== undefined) counts[rel(f)] = n;
  }
  test('no effect module makes more meshes or materials than its baseline', () => {
    const bad = [];
    for (const [f, n] of Object.entries(counts)) {
      const max = DRAWN_BASELINE[f] || 0;
      if (n > max) bad.push(`${f}: ${n} > ${max} (an effect adds no mesh or material of its own: fx.js, gpu-particles, one InstancedMesh)`);
      else if (n < max) bad.push(`${f}: ${n} < ${max} (good: lower DRAWN_BASELINE)`);
    }
    for (const f of Object.keys(DRAWN_BASELINE)) if (counts[f] === undefined) bad.push(`${f}: gone (drop it from DRAWN_BASELINE)`);
    if (process.env.PRINT_DRAWN) console.log(JSON.stringify(counts, null, 2));
    expect(bad).toEqual([]);
  });
  test('one effect library: no chaos-fx.js beside fx.js', () => {
    const users = FILES.filter(f => /from '[^']*chaos-fx\.js'/.test(fs.readFileSync(f, 'utf8'))).map(rel).sort();
    expect(users).toEqual([]);
    expect(fs.existsSync(path.join(SRC, 'game/chaos-fx.js'))).toBe(false);
  });
});
