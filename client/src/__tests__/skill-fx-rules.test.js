// Skill effects, the pure half (game/skill-fx/skill-fx-rules.js): what plays per recipe and element, timings,
// counts, budgets, and that every library effect and 3D part a plan names exists.
import {
  ELEMENTS, RECIPES, elementOf, RAMP, TONE, tierOf, tierScale, tierCount, skillBudget, ONE_SHOT_SEC, LASTING, DEFAULT_SEC,
  recipeSec, flightSec, throwAt, orbitSpot, screenDir, PLAN, planOf, impactPlan, castPlan, filmOptions, allFilmIds, STATUS,
  layerClock,
} from '../game/skill-fx/skill-fx-rules.js';
import { PART_NAMES } from '../game/skill-fx/world3d.js';
import { CATALOG, CATALOG_IDS } from '../vendor/pixelfx/catalog.js';
import { libIdOf } from '../game/pixel-fx-rules.js';

const exists = id => !!CATALOG[libIdOf(id)];

test('every recipe has a plan in every element, naming only effects and parts that exist', () => {
  for (const r of RECIPES) {
    for (const el of ELEMENTS) {
      const p = planOf(r, el);
      expect(p).toBe(PLAN[r][el]);
      for (const f of p.films) expect([r, el, f.id, exists(f.id)]).toEqual([r, el, f.id, true]);
      for (const name of p.w3d || []) expect([r, el, name, PART_NAMES.includes(name)]).toEqual([r, el, name, true]);
      // a plan draws something
      expect(p.films.length + (p.w3d || []).length).toBeGreaterThan(0);
    }
  }
  for (const el of ELEMENTS) {
    for (const p of [impactPlan(el), castPlan(el)]) {
      for (const f of p.films) expect(exists(f.id)).toBe(true);
      for (const name of p.w3d) expect(PART_NAMES.includes(name)).toBe(true);
    }
  }
  for (const id of Object.values(STATUS)) expect(exists(id)).toBe(true);
  for (const id of allFilmIds()) expect(exists(id)).toBe(true);
  expect(() => planOf('nope', 'hoa')).toThrow();
});

test('the vendored library: 44 upstream effects + our bandaged one, no gun or sci-fi effect', () => {
  expect(CATALOG_IDS.length).toBe(45); // (44 upstream + status/bandaged, ours)
  for (const id of CATALOG_IDS) {
    expect(id).toMatch(/^[a-z]+\/[a-z0-9-]+$/);
    expect(id.startsWith('scifi/')).toBe(false);
    expect(/bullet|muzzle|grenade|nuke|laser|tesla|projectiles\/rocket/.test(id)).toBe(false); // a firework rocket stays
  }
});

test('elements: unknown ones play wind; every element has a ramp and 3D tones', () => {
  expect(elementOf('hoa')).toBe('hoa');
  expect(elementOf('lua')).toBe('wind');
  expect(elementOf(undefined)).toBe('wind');
  for (const el of ELEMENTS) {
    expect(RAMP[el]).toHaveLength(8);
    for (const c of RAMP[el]) expect(c).toMatch(/^#[0-9a-f]{6}$/);
    for (const k of ['main', 'dark', 'light', 'glow']) expect(typeof TONE[el][k]).toBe('number');
  }
});

test('tiers: bigger and more as the tier rises, clamped to 1..3', () => {
  expect(tierOf(0)).toBe(1); expect(tierOf(9)).toBe(3); expect(tierOf('2')).toBe(2);
  expect(tierScale(1)).toBeLessThan(tierScale(2));
  expect(tierScale(2)).toBeLessThan(tierScale(3));
  expect(tierCount(10, 1)).toBeLessThan(tierCount(10, 2));
  expect(tierCount(10, 2)).toBeLessThan(tierCount(10, 3));
  expect(tierCount(10, 2)).toBe(10);
});

test('counts and budgets follow the graphics level and reduce motion, never below one piece', () => {
  expect(tierCount(10, 2, 'low')).toBeLessThan(tierCount(10, 2, 'medium'));
  expect(tierCount(10, 2, 'medium')).toBeLessThan(tierCount(10, 2, 'high'));
  expect(tierCount(10, 2, 'high', true)).toBeLessThan(tierCount(10, 2, 'low'));
  expect(tierCount(1, 1, 'low', true)).toBe(1);
  expect(skillBudget('low')).toBeLessThan(skillBudget('medium'));
  expect(skillBudget('medium')).toBeLessThan(skillBudget('high'));
  expect(skillBudget('high')).toBeLessThan(512); // the stage holds 512 pieces a shape (ride wakes share it)
});

test('one-shots last at most 1.5 s; lasting recipes run their sec (default, clamped)', () => {
  for (const r of RECIPES) {
    if (LASTING.has(r)) {
      expect(recipeSec(r)).toBe(DEFAULT_SEC[r]);
      expect(recipeSec(r, 3)).toBe(3);
      expect(recipeSec(r, 99)).toBe(12);
      expect(recipeSec(r, 0.01)).toBe(0.2);
    } else {
      expect(recipeSec(r)).toBe(ONE_SHOT_SEC);
      expect(recipeSec(r, 9)).toBe(ONE_SHOT_SEC);
    }
  }
  expect(ONE_SHOT_SEC).toBe(1.5);
});

test('a one-shot\'s film layers start in time and fit their span into the one-shot', () => {
  for (const r of RECIPES) {
    if (LASTING.has(r)) continue;
    for (const el of ELEMENTS) {
      for (const f of planOf(r, el).films) {
        expect(f.t || 0).toBeLessThan(ONE_SHOT_SEC);
        if (f.span) {
          expect(f.span[1]).toBeGreaterThan(f.span[0]);
          // played at its speed (default: fitted by pixel-fx to 1.5 s), a span never runs past ~1.5 s + its start
          if (f.speed) expect((f.span[1] - f.span[0]) / f.speed).toBeLessThanOrEqual(1.5);
        }
      }
    }
  }
});

test('a throw: flight by distance within bounds, arc at the middle, ends on the target', () => {
  expect(flightSec(0)).toBe(0.22);
  expect(flightSec(100)).toBe(0.85);
  expect(flightSec(8)).toBeCloseTo(0.5);
  const a = { x: 0, y: 0, z: 0 }, b = { x: 10, y: 0, z: 0 };
  expect(throwAt(a, b, 0.5, 2)).toEqual({ x: 5, y: 2, z: 0 });
  expect(throwAt(a, b, 2, 2)).toEqual({ x: 10, y: 0, z: 0 });
});

test('orbit spots are spread evenly round the circle', () => {
  const s = [0, 1, 2, 3].map(i => orbitSpot(i, 4, 2, 0));
  expect(s[0].x).toBeCloseTo(2); expect(s[1].z).toBeCloseTo(2); expect(s[2].x).toBeCloseTo(-2);
  for (const p of s) expect(Math.hypot(p.x, p.z)).toBeCloseTo(2);
});

test('screen direction: a world direction measured on the camera\'s right and up', () => {
  const right = { x: 1, y: 0, z: 0 }, up = { x: 0, y: 0.7, z: -0.7 };
  expect(screenDir({ x: 1, z: 0 }, right, up)).toEqual({ u: 1, v: 0 });
  const away = screenDir({ x: 0, z: -1 }, right, up);
  expect(away.u).toBeCloseTo(0); expect(away.v).toBeCloseTo(1);
});

test('film options: the element ramp replaces the palette(s) a layer asks for', () => {
  expect(filmOptions({ id: 'x' }, 'hoa')).toBeNull();
  expect(filmOptions({ id: 'x', pal: true }, 'kim')).toEqual({ palette: RAMP.kim });
  expect(filmOptions({ id: 'x', pal: { palette: 'tho', dust: 'tho' } }, 'wind')).toEqual({ palette: RAMP.tho, dust: RAMP.tho });
  expect(filmOptions({ id: 'x', opts: { flip: true } }, 'kim')).toEqual({ flip: true });
});

test('a layer\'s clock starts at its t', () => {
  expect(layerClock({ t: 0.4 }, 0.2)).toBeNull();
  expect(layerClock({ t: 0.4 }, 1)).toBeCloseTo(0.6);
  expect(layerClock({}, 1)).toBe(1);
});
