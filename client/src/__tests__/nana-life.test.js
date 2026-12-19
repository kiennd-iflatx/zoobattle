/**
 * NANA-ASSETS §1–2: the everyday acts register an arm pose (and a body move where the body moves) that stays in
 * reach, and a data character's mood faces are built only when shown, one at a time, back to neutral after.
 */
import { Registry } from '../engine/registry.js';
import { LIFE_ACTS } from '../game/life-acts.js';
import { CHARACTERS, characterModel, setFace, moodsOf } from '../game/characters/character-model.js';

const MOODS = ['happy', 'angry', 'sad', 'love', 'scared', 'sleepy'];

test('14 life acts, each with an arm pose giving finite angles over time', () => {
  expect(LIFE_ACTS).toHaveLength(14);
  expect(new Set(LIFE_ACTS).size).toBe(14);
  const a = { ph: 0.3, legs: [{ rotation: { z: 0 } }, { rotation: { z: 0 } }] };
  for (const id of LIFE_ACTS) {
    const arm = Registry.armPoses.get(id), body = Registry.actBodies.get(id);
    expect({ id, arm: typeof arm }).toEqual({ id, arm: 'function' });
    for (let t = 0; t < 8; t += 0.07) {
      const v = arm(t, a), list = Array.isArray(v) ? v : [v];
      for (const x of list) expect(Number.isFinite(x) && x > -1 && x < 3.2).toBe(true);
      if (body) { const b = body(t, a); for (const k of ['y', 'rx', 'rz']) if (b[k] !== undefined) expect(Math.abs(b[k])).toBeLessThan(0.3); }
    }
  }
  expect(Registry.postures.get('life_sit_porch')).toBeTruthy();
});

test('Nana has the six moods; each is built when first shown and only one face shows', () => {
  expect(moodsOf('nana').sort()).toEqual([...MOODS].sort());
  const def = CHARACTERS.nana, m = characterModel({ character: 'nana', ...def.look, skin: def.skin });
  const shown = () => Object.values(m.cx.faces).filter(f => f.visible).map(f => f.name);
  for (const mood of MOODS) {
    expect(setFace(m, mood)).toBe(true);
    m.rig(m, 1 / 60, 0);
    expect(shown()).toEqual(['face-' + mood]);
  }
  expect(Object.keys(m.cx.faces)).toHaveLength(2 + MOODS.length);
  expect(setFace(m, 'nope')).toBe(false);
  m.rig(m, 1 / 60, 0);
  expect(['face-neutral', 'face-blink']).toContain(shown()[0]);
});

test('the acts that use a tool hold it while they play (tempItem) and give the hand back after; a real held thing stays', () => {
  const { LIFE_ITEMS } = require('../game/life-items.js');
  const { holdFor, release } = require('../game/life-acts.js');
  for (const h of Object.values(LIFE_ITEMS)) if (h.item !== 'teacup') expect(Registry.items.has(h.item)).toBe(true);
  const a = { arms: [{ rotation: { z: 1 } }, { rotation: { z: 1 } }], act: 'life_water', tempItem: null };
  holdFor(a, 'life_water', 0);
  expect(a.tempItem).toBe('watering_can');
  a.act = 'life_sweep'; release(a);
  expect(a.tempItem).toBe(null);
  const b = { arms: a.arms, act: 'life_read', tempItem: 'camera' };
  holdFor(b, 'life_read', 0);
  expect(b.tempItem).toBe('camera'); // an action's own item is never taken
});
