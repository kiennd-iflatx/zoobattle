// Pixel effects as toon blocks: the pure half (game/pixel-fx-rules.js) over the vendored pixelfx library.
import {
  PIXEL_FX_IDS, ACTOR_PX, DEFAULT_MPP, PERSON_M, ONE_SHOT_MAX_SEC, HARD_ALPHA, SOFT_ALPHA, LIGHT_CORE, WASH_FRACTION, STRIDE,
  metaOf, speedFor, bakeFps, effectTime, frameIndex, washFrame, keepPixel, lightMaxOf, pixelRgb, blocksOf, cellFor, callOf,
  bakeFilm, bakeFilmSteps, billboardYaw, blockHeat, writeBlock, hasPixelFx, registerPixelFx, libIdOf, spanOf, frameOf, aimFrame, leanOf,
} from '../game/pixel-fx-rules.js';
import { core } from '../vendor/pixelfx/entry.js';
import { CATALOG } from '../vendor/pixelfx/catalog.js';

beforeAll(async () => { for (const id of PIXEL_FX_IDS) registerPixelFx(id, await CATALOG[libIdOf(id)]()); }); // the short-named effects load on demand in the game

beforeAll(async () => { for (const id of PIXEL_FX_IDS) registerPixelFx(id, await CATALOG[libIdOf(id)]()); }); // the short-named effects load on demand in the game

const rgba = (r, g, b, a) => ((a << 24) | (b << 16) | (g << 8) | r) >>> 0;

test('the bundled effects are all wired, each with a size, an origin and a length', () => {
  expect(PIXEL_FX_IDS).toHaveLength(29);
  // the hit reactions' films (game/hit-react.js) are there by bare id
  for (const id of ['small-explosion', 'impact-frame', 'hit-spark', 'hit-flash', 'crit-hit', 'heavy-landing', 'ice-shatter',
    'smoke-bomb', 'electrified', 'freeze']) expect(PIXEL_FX_IDS).toContain(id);
  for (const id of PIXEL_FX_IDS) {
    const m = metaOf(id);
    expect(m.w).toBeGreaterThan(0); expect(m.h).toBeGreaterThan(0); expect(m.duration).toBeGreaterThan(0);
    expect(m.ox).toBeGreaterThanOrEqual(0); expect(m.oy).toBeLessThanOrEqual(m.h);
  }
  expect(() => metaOf('nope')).toThrow();
});

test('1 px = a person over the stand-in character: 38 px tall at the feet origin', () => {
  expect(DEFAULT_MPP * ACTOR_PX).toBeCloseTo(PERSON_M, 6);
});

test('one-shots in the world never last past 1.5 s; loops keep their pace', () => {
  for (const id of PIXEL_FX_IDS) {
    const m = metaOf(id), k = speedFor(m.duration, m.loop);
    if (m.loop) expect(k).toBe(1);
    else expect(m.duration / k).toBeLessThanOrEqual(ONE_SHOT_MAX_SEC + 1e-9);
  }
  expect(speedFor(1, false)).toBe(1);
  expect(speedFor(3, false)).toBeCloseTo(2, 6);
});

test('the clock: a loop wraps, a one-shot holds its last instant; frames clamp', () => {
  expect(effectTime(-1, 2, true)).toBe(0);
  expect(effectTime(0.5, 2, false)).toBe(0.5);
  expect(effectTime(5, 2, false)).toBeCloseTo(2, 3);
  expect(effectTime(5, 2, true)).toBeCloseTo(1, 6);
  expect(effectTime(4, 2, true)).toBe(0);
  expect(frameIndex(0, 1 / 24, 10)).toBe(0);
  expect(frameIndex(0.1, 1 / 24, 10)).toBe(2);
  expect(frameIndex(9, 1 / 24, 10)).toBe(9);
  expect(frameIndex(1, 0, 10)).toBe(0);
  expect(bakeFps(1)).toBe(24); expect(bakeFps(12)).toBe(12);
});

test('which pixels become blocks: hard ink and light cores always, soft gas unless it is a wash', () => {
  expect(keepPixel(HARD_ALPHA, 0, true)).toBe(true);
  expect(keepPixel(0, LIGHT_CORE, true)).toBe(true);
  expect(keepPixel(SOFT_ALPHA, 0, false)).toBe(true);
  expect(keepPixel(SOFT_ALPHA, 0, true)).toBe(false);
  expect(keepPixel(SOFT_ALPHA - 1, LIGHT_CORE - 1, false)).toBe(false);
  const edge = Math.floor(100 * WASH_FRACTION);
  expect(washFrame(edge, 100)).toBe(false);
  expect(washFrame(edge + 1, 100)).toBe(true);
});

test('colour with its light added, as the library composites it over nothing', () => {
  expect(lightMaxOf(0)).toBe(0);
  expect(lightMaxOf(0x102030)).toBe(0x30);
  expect(pixelRgb(rgba(10, 20, 30, 255), 0)).toEqual([10, 20, 30]);
  expect(pixelRgb(rgba(200, 200, 200, 255), 0x404040)).toEqual([255, 255, 255]);
  const [r] = pixelRgb(rgba(0, 0, 0, 0), 0x0000ff); // pure red light over nothing
  expect(r).toBe(255);
});

test('blocks: one per cell with any kept pixel, coloured by its strongest pixel, centred from the origin, y up', () => {
  const f = core.createFrame(4, 4);
  f.color[0] = rgba(255, 0, 0, 255);   // hard, cell (0,0)
  f.color[1] = rgba(0, 255, 0, 100);   // soft, same cell: loses to the hard one
  f.color[15] = rgba(0, 0, 255, 120);  // soft, cell (1,1)
  const one = blocksOf(f, 0, 0, 1);
  expect(one.length / STRIDE).toBe(3);
  const two = blocksOf(f, 2, 2, 2);
  expect(two.length / STRIDE).toBe(2);
  expect(Array.from(two.slice(0, STRIDE))).toEqual([-1, 1, 255, 0, 0, 0]);
  expect(Array.from(two.slice(STRIDE, STRIDE * 2))).toEqual([1, -1, 0, 0, 255, 0]);
});

test('a wide wash of soft pixels is a backdrop and makes no blocks', () => {
  const f = core.createFrame(10, 10);
  f.color.fill(rgba(20, 40, 20, 100));
  f.color[55] = rgba(255, 255, 0, 255);
  expect(blocksOf(f, 5, 5, 1).length / STRIDE).toBe(1);
});

test('the budget: bigger cells keep a film under the cap', () => {
  expect(cellFor(100, 1, 200)).toBe(1);
  expect(cellFor(800, 1, 200)).toBe(2);
  expect(cellFor(800, 2, 0)).toBe(2);
  expect(callOf(3, 4, { seed: 2, x: 9, palette: ['#000'] })).toEqual({ x: 3, y: 4, seed: 2, palette: ['#000'] });
});

test('every effect bakes into a film of blocks, and a cap really caps it', () => {
  for (const id of PIXEL_FX_IDS) {
    if (id === 'fireflies' || id === 'poison-cloud') continue; // long loops: baked below at a cap
    const film = bakeFilm(id);
    const m = metaOf(id);
    expect(film.frames.length).toBe(Math.ceil(m.duration * bakeFps(m.duration) - 1e-6));
    expect(film.maxBlocks).toBeGreaterThan(0);
    for (const fr of film.frames) expect(fr.length % STRIDE).toBe(0);
  }
  const capped = bakeFilm('poison-cloud', { cap: 400 });
  expect(capped.cell).toBeGreaterThan(1);
  expect(capped.maxBlocks).toBeLessThanOrEqual(400 * 1.5); // cells are whole numbers: near the cap
  const same = bakeFilm('stunned', { cap: 100000 });
  expect(same.cell).toBe(1);
});

test('a film bakes a frame at a time (ahead of play, no long task) into the same film as at once', () => {
  for (const [id, opts] of [['blunt-hit', {}], ['blunt-hit', { cap: 40 }]]) {
    const it = bakeFilmSteps(id, opts);
    let steps = 0, r;
    while (!(r = it.next()).done) steps++;
    const whole = bakeFilm(id, opts), m = metaOf(id);
    const n = Math.ceil(m.duration * bakeFps(m.duration) - 1e-6);
    expect(steps).toBe(whole.cell > 1 ? n * 2 : n); // a capped film is cut twice: at 1 px, then with its cells
    expect(r.value.cell).toBe(whole.cell);
    expect(r.value.maxBlocks).toBe(whole.maxBlocks);
    expect(Array.from(r.value.frames[3])).toEqual(Array.from(whole.frames[3]));
  }
});

test('a capped film cut again from its kept frames is the film run twice would give', () => {
  const kept = bakeFilm('blunt-hit', { cap: 40 }), rerun = bakeFilm('blunt-hit', { cap: 40, keepBytes: 0 });
  expect(kept.cell).toBeGreaterThan(1);
  expect(kept.cell).toBe(rerun.cell);
  expect(kept.maxBlocks).toBe(rerun.maxBlocks);
  kept.frames.forEach((fr, i) => expect(Array.from(fr)).toEqual(Array.from(rerun.frames[i])));
});

test('every film a hit scene plays is in hit-react SCENE_FILMS (baked in a race lobby)', () => {
  const src = require('fs').readFileSync(require('path').join(__dirname, '../game/hit-react.js'), 'utf8');
  const listed = src.match(/export const SCENE_FILMS = (\[.*\]);/)[1];
  const norm = s => s.replace(/\s+/g, '').replace(/"/g, "'");
  const calls = [...src.matchAll(/(?:pixelAt|statusOn)\(c, ('[^']+'|\[[^\]]+\])/g)].map(m => norm(m[1]));
  expect(calls.length).toBeGreaterThan(5);
  for (const c of calls) expect(norm(listed)).toContain(c);
});

test('the same seed bakes the same film (every player sees the same effect)', () => {
  const a = bakeFilm('blunt-hit'), b = bakeFilm('blunt-hit');
  expect(a.maxBlocks).toBe(b.maxBlocks);
  expect(Array.from(a.frames[5])).toEqual(Array.from(b.frames[5]));
});

test('billboard and block matrices: the front turns to the camera, the offset turns with it', () => {
  expect(billboardYaw(0, 4)).toBe(0);
  expect(billboardYaw(4, 0)).toBeCloseTo(Math.PI / 2, 6);
  const out = new Float32Array(32);
  writeBlock(out, 1, 10, 0, 0, Math.PI / 2, 1, 2, 0, 0.5);
  expect(out[16]).toBeCloseTo(0, 6); expect(out[21]).toBeCloseTo(0.5, 6);
  expect(out[28]).toBeCloseTo(10, 6); expect(out[29]).toBeCloseTo(2, 6); expect(out[30]).toBeCloseTo(-1, 6);
  expect(blockHeat(0)).toBe(0);
  expect(blockHeat(255)).toBeCloseTo(1, 6);
});

test('the rest of the library: bundled ones answer to their library id too, others play once loaded', async () => {
  expect(hasPixelFx('impacts/crit-hit')).toBe(true);
  expect(metaOf('impacts/crit-hit')).toEqual(metaOf('crit-hit'));
  expect(hasPixelFx('fire/fireball')).toBe(false);
  registerPixelFx('fire/fireball', await CATALOG['fire/fireball']());
  expect(hasPixelFx('fire/fireball')).toBe(true);
  expect(metaOf('fire/fireball').loop).toBe(true);
  expect(() => registerPixelFx('x/y', {})).toThrow();
});

test('a span keeps a window of the clock; a turned film gets a square frame that holds every angle', () => {
  expect(spanOf(3, null)).toEqual({ t0: 0, len: 3 });
  expect(spanOf(3, [0.5, 2])).toEqual({ t0: 0.5, len: 1.5 });
  expect(spanOf(3, [2.99, 9]).len).toBeCloseTo(0.05, 6);
  const m = { w: 100, h: 40, ox: 80, oy: 20 };
  expect(frameOf(m, null)).toEqual(m);
  const sq = frameOf(m, { angle: 1 });
  expect(sq.w).toBe(sq.h); expect(sq.ox).toBe(sq.w / 2);
  expect(sq.w / 2).toBeGreaterThanOrEqual(Math.hypot(80, 20));
  const spanned = bakeFilm('poof', { span: [0.1, 0.4] });
  expect(spanned.duration).toBeCloseTo(0.3, 5);
  expect(spanned.loop).toBe(false);
});

test('aim: a film flying right turns to the screen direction, mirrored when it flies left', () => {
  expect(aimFrame(1, 0)).toEqual({ angle: 0, flip: false });
  expect(aimFrame(-1, 0)).toEqual({ angle: 0, flip: true });
  expect(aimFrame(0.001, 1).angle).toBeCloseTo(-Math.PI / 2, 5);
  expect(aimFrame(1, 0.1).angle).toBe(0); // 16 steps a circle
});

test('lean: none by default, up to the camera\'s height angle; a leaned block tips its top towards +z', () => {
  expect(leanOf(10, 10, 0)).toBe(0);
  expect(leanOf(10, 10, 0, 1)).toBeCloseTo(Math.PI / 4, 6);
  expect(leanOf(10, 10, 0, 0.5)).toBeCloseTo(Math.PI / 8, 6);
  const a = new Float32Array(16), b = new Float32Array(16);
  writeBlock(a, 0, 0, 0, 0, 0.3, 1, 2, 0.5, 1);
  writeBlock(b, 0, 0, 0, 0, 0.3, 1, 2, 0.5, 1, 0);
  expect(Array.from(a)).toEqual(Array.from(b));
  const c = new Float32Array(16);
  writeBlock(c, 0, 0, 0, 0, 0, 0, 1, 0, 1, Math.PI / 2);
  expect(c[13]).toBeCloseTo(0, 6); expect(c[14]).toBeCloseTo(1, 6); // 1 m up now lies 1 m towards the camera
});

test('the bandaged film (ours, status/bandaged) loads by its catalog id, loops, and bakes into blocks with a red cross in them', async () => {
  registerPixelFx('status/bandaged', await CATALOG['status/bandaged']());
  expect(hasPixelFx('status/bandaged')).toBe(true);
  const m = metaOf('status/bandaged');
  expect(m.loop).toBe(true);
  const film = bakeFilm('status/bandaged', { cap: 100000 });
  if (!(film.duration > 0)) throw new Error(`FAIL bandaged film length: saw ${film.duration} expected > 0`);
  const first = film.frames[0], n = first.length / STRIDE;
  if (!(n > 20)) throw new Error(`FAIL bandaged film blocks in the first frame: saw ${n} expected > 20`);
  let red = 0;
  for (let i = 0; i < n; i++) { const r = first[i * STRIDE + 2], g = first[i * STRIDE + 3]; if (r > 180 && g < 90) red++; }
  if (!(red > 0)) throw new Error(`FAIL the red cross is in the film: saw ${red} red blocks expected > 0`);
});
