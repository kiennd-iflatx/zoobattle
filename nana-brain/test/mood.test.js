import test from 'node:test';
import assert from 'node:assert/strict';
import { Mood } from '../src/mood.js';

test('mood decays toward the baseline (half-life)', () => {
  const m = new Mood({ energy: 0.65, joy: 0.6, social: 0.45, halfLifeMin: 20 }, 0);
  m.setHour(12);
  m.apply('khia_won', 0);
  const joy0 = m.v.joy;
  assert.ok(joy0 > 0.7);
  m.decay(20 * 60e3);
  assert.ok(Math.abs(m.v.joy - (0.6 + (joy0 - 0.6) / 2)) < 1e-9, 'half way after one half-life');
  m.decay(24 * 3600e3);
  assert.ok(Math.abs(m.v.joy - 0.6) < 1e-3);
});

test('night lowers energy baseline and maps to a sleepy face', () => {
  const m = new Mood({}, 0);
  m.setHour(23);
  m.decay(6 * 3600e3);
  assert.ok(m.v.energy < 0.25);
  assert.equal(m.face(), 'sleepy');
  assert.match(m.snapshot().word, /buồn ngủ/);
});

test('values stay in 0..1 and events nudge them', () => {
  const m = new Mood({}, 0);
  for (let i = 0; i < 30; i += 1) m.apply('visitor', 0);
  assert.equal(m.v.social, 1);
  assert.equal(m.face(), 'love');
  for (let i = 0; i < 30; i += 1) m.apply('khia_lost', 0);
  assert.equal(m.v.joy, 0);
  assert.equal(m.face(), 'sleepy');
});
