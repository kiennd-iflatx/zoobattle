/**
 * The live view's film look (game/live-view/film): its pure rules (bars, grade by hour, the game clock as an hour, grain,
 * blur by shot) and the rule that every GLSL pass has its WebGPU twin reading the same uniforms (a static scan).
 */
import fs from 'fs';
import path from 'path';
import {
  bandOf, drawnShare, gradeAt, gradeColour, GRADE_KEYS, NEUTRAL, hourOfDayT, dayTOfHour, grainStep, grainCell, GRAIN_HZ,
  blurOfShot, SHOTS, EFFECTS, DEFAULTS, ASPECTS,
} from '../game/live-view/film/rules.js';
import { PASSES } from '../game/live-view/film/passes-gl.js';

describe('film look: the bars', () => {
  test('2.39:1 on a 1920×1080 stage: two 138 px bars, the picture 1920×804, a quarter fewer pixels drawn', () => {
    const b = bandOf(1920, 1080, 2.39);
    expect(b).toEqual({ x: 0, y: 138, w: 1920, h: 804, bar: 138 });
    expect(drawnShare(1920, 1080, 2.39)).toBeCloseTo(0.744, 2);
  });
  test('2.0 and 1.85; the bars are always the same height (top = bottom), the band centred', () => {
    expect(bandOf(1920, 1080, 2)).toEqual({ x: 0, y: 60, w: 1920, h: 960, bar: 60 });
    expect(bandOf(1920, 1080, 1.85).bar).toBe(21);
    for (const [w, h, a] of [[1001, 777, 2.39], [375, 664, 2], [1280, 721, 1.85]]) {
      const b = bandOf(w, h, a);
      expect(b.y).toBe(b.bar);
      expect(h - b.y - b.h).toBe(b.bar);
    }
  });
  test('off, or a canvas already wider than the shape: no bars', () => {
    expect(bandOf(1920, 1080, 0).bar).toBe(0);
    expect(bandOf(2560, 1000, 2.39).bar).toBe(0);
    expect(bandOf(1920, 1080, 0)).toEqual({ x: 0, y: 0, w: 1920, h: 1080, bar: 0 });
  });
  test('the shapes offered, every effect on by default', () => {
    expect(ASPECTS).toEqual([2.39, 2.0, 1.85, 0]);
    for (const e of EFFECTS) expect(DEFAULTS[e]).toBe(true);
  });
});

describe('film look: the grade by hour', () => {
  const warmth = g => g.gain[0] - g.gain[2];
  test('morning warm, noon clear, late afternoon orange, night blue', () => {
    expect(warmth(gradeAt(6.5))).toBeGreaterThan(0.1);
    expect(Math.abs(warmth(gradeAt(12.5)))).toBeLessThan(0.02);
    expect(warmth(gradeAt(16.5))).toBeGreaterThan(warmth(gradeAt(8.5)));
    for (const h of [23, 2]) {
      const dark = gradeColour([0.25, 0.25, 0.25], gradeAt(h)); // the night's shadows go blue
      expect(dark[2] - dark[0]).toBeGreaterThan(0.03);
      const lamp = gradeColour([1, 0.85, 0.55], gradeAt(h)); // a lamp's warm light stays warm
      expect(lamp[0] - lamp[2]).toBeGreaterThan(0.3);
    }
  });
  test('the lamps glow only after dark; nothing by day', () => {
    expect(gradeAt(23).glow).toBe(1);
    expect(gradeAt(12).glow).toBe(0);
    expect(gradeAt(15).glow).toBe(0);
    expect(gradeAt(20).glow).toBeGreaterThan(0.5);
  });
  test('smooth: no jump anywhere round the day (a step of 6 minutes changes nothing by more than a little)', () => {
    const at = h => gradeAt(h);
    for (let h = 0; h < 24; h += 0.1) {
      const a = at(h), b = at(h + 0.1);
      for (const k of ['gamma', 'sat', 'contrast', 'vignette', 'hazeMax', 'glow']) expect(Math.abs(a[k] - b[k])).toBeLessThan(0.06);
      for (let c = 0; c < 3; c++) expect(Math.abs(a.gain[c] - b.gain[c])).toBeLessThan(0.02);
    }
  });
  test('hits each key exactly, wraps past midnight, reuses `out`', () => {
    for (const k of GRADE_KEYS) expect(gradeAt(k.h).gain).toEqual(k.gain.map(v => expect.closeTo(v, 6)));
    expect(gradeAt(25).hour).toBeCloseTo(1, 6);
    expect(gradeAt(-1).hour).toBeCloseTo(23, 6);
    const out = gradeAt(9);
    expect(gradeAt(15, out)).toBe(out);
  });
  test('subtle: mid-grey stays within a few percent by day, never crushed; the neutral grade changes nothing', () => {
    for (const h of [7, 10, 12.5, 15, 17]) {
      const c = gradeColour([0.5, 0.5, 0.5], gradeAt(h));
      for (const v of c) expect(Math.abs(v - 0.5)).toBeLessThan(0.08);
    }
    expect(gradeColour([0.2, 0.5, 0.8], NEUTRAL).map(v => +v.toFixed(6))).toEqual([0.2, 0.5, 0.8]);
    const night = gradeColour([0.5, 0.5, 0.5], gradeAt(23));
    expect(night[2]).toBeGreaterThan(night[0]); // blue night
  });
});

describe('film look: the game clock as an hour', () => {
  test('dawn at the day start, noon at the end of the morning, night from 20:00 to 06:00', () => {
    expect(hourOfDayT(0)).toBeCloseTo(6, 6);
    expect(hourOfDayT(20 / 90)).toBeCloseTo(12, 6);
    expect(hourOfDayT(40 / 90)).toBeCloseTo(17, 6);
    expect(hourOfDayT(60 / 90)).toBeCloseTo(20, 6);
    expect(hourOfDayT(75 / 90)).toBeCloseTo(1, 6);
  });
  test('dayTOfHour is its inverse', () => {
    for (let h = 0; h < 24; h += 0.5) expect(hourOfDayT(dayTOfHour(h))).toBeCloseTo(h, 6);
  });
});

describe('film look: grain and blur', () => {
  test('grain changes 24 times a second, whatever the frame rate', () => {
    expect(GRAIN_HZ).toBe(24);
    const steps = new Set();
    for (let f = 0; f < 60; f++) steps.add(grainStep(f / 60)); // one second at 60 fps
    expect(steps.size).toBe(24);
    expect(grainCell(720)).toBe(1); expect(grainCell(1080)).toBe(2); expect(grainCell(1440)).toBe(2); expect(grainCell(2160)).toBe(4);
  });
  test('the background blurs only in CLOSE and INSERT shots', () => {
    expect(SHOTS.filter(s => blurOfShot(s) > 0)).toEqual(['CLOSE', 'INSERT']);
    expect(blurOfShot('close')).toBe(1);
    expect(blurOfShot(null)).toBe(0);
  });
});

describe('film look: every GLSL pass has its WebGPU twin', () => {
  const gpu = fs.readFileSync(path.resolve(__dirname, '../game/live-view/film/passes-gpu.js'), 'utf8');
  test('the same names', () => {
    const twins = gpu.match(/export const TWINS = \{([^}]*)\}/)[1].split(',').map(s => s.trim()).filter(Boolean).sort();
    expect(twins).toEqual(Object.keys(PASSES).sort());
  });
  test('each twin reads every uniform its GLSL declares', () => {
    for (const [name, fs_] of Object.entries(PASSES)) {
      const body = gpu.slice(gpu.indexOf(`function ${name}(`));
      const fnSrc = body.slice(0, body.indexOf('\n}\n'));
      const uniforms = [...fs_.matchAll(/uniform \w+ (\w+);/g)].map(m => m[1]);
      expect(uniforms.length).toBeGreaterThan(0);
      for (const u of uniforms) expect([name, u, fnSrc.includes(`U.${u}`)]).toEqual([name, u, true]);
    }
  });
});
