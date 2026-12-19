import test from 'node:test';
import assert from 'node:assert/strict';
import { validateCommands, SayLimiter } from '../src/commands.js';
import { Safety } from '../src/safety.js';
import { tmpCfg } from './helpers.js';

const cfg = tmpCfg();
const safety = new Safety(cfg);
const tracks = [{ file: 'a.mp3', title: 'A' }];
const v = (list) => validateCommands(list, { cfg, safety, tracks });

test('valid commands pass, fields are clamped and clipped', () => {
  const { ok, dropped } = v([
    { op: 'say', text: 'x'.repeat(300) },
    { op: 'act', name: 'life_cook', sec: 999 },
    { op: 'act', name: 'home_open_door', sec: null },
    { op: 'face', name: 'happy', sec: null },
    { op: 'music', name: 'a.mp3' },
    { op: 'activity', text: 'cho gà ăn' },
  ]);
  assert.equal(dropped.length, 0);
  assert.ok(ok[0].text.length <= 140);
  assert.equal(ok[1].sec, cfg.limits.actSecMax);
  assert.equal(ok[2].sec, cfg.limits.actSecDefault);
});

test('invalid commands are dropped with a reason', () => {
  const { ok, dropped } = v([
    { op: 'rm_rf', text: 'x' },
    { op: 'act', name: 'khia_attack' },
    { op: 'act', name: 'home_<script>' },
    { op: 'face', name: 'evil' },
    { op: 'say', text: '' },
    { op: 'say', text: 'vào www.evil.com nha' },
    { op: 'say', text: 'đồ fuck' },
    { op: 'goto', spot: '../../etc' },
    { op: 'music', name: 'nope.mp3' },
    { op: 'note', name: 'Bin', text: 'số điện thoại 0912345678' },
    'garbage',
  ]);
  assert.equal(ok.length, 0);
  assert.equal(dropped.length, 11);
});

test('at most 2 says and maxCmdsPerCall per turn', () => {
  const { ok } = v(Array.from({ length: 10 }, (_, i) => ({ op: i < 4 ? 'say' : 'face', text: `hi ${i}`, name: 'happy' })));
  assert.equal(ok.filter((c) => c.op === 'say').length, 2);
  assert.ok(ok.length <= cfg.limits.maxCmdsPerCall);
});

test('say limiter: quiet start, min gap waits, per-minute cap drops', () => {
  const lim = new SayLimiter({ ...cfg.limits, startQuietSec: 20, startQuietSays: 1, sayMinGapSec: 3, sayPerMin: 4 });
  lim.start(0);
  assert.equal(lim.allow(0), 'ok');
  assert.equal(lim.allow(5000), 'drop', 'quiet start');
  assert.equal(lim.allow(5000, { reply: true }), 'ok', 'a reply to chat still goes');
  assert.equal(lim.allow(21000), 'ok');
  assert.equal(lim.allow(22000), 'wait');
  assert.equal(lim.allow(25000), 'ok');
  assert.equal(lim.allow(29000), 'drop', 'per-minute cap');
  assert.equal(lim.allow(29000, { reply: true }), 'drop', 'cap holds for replies too');
});

test('safety: crisis words, fair pick between chatters', () => {
  assert.ok(safety.isCrisis('mình muốn chết quá'));
  assert.ok(safety.isCrisis('I want to die'));
  assert.ok(!safety.isCrisis('chết cười với Nana'));
  const lines = [...Array.from({ length: 5 }, (_, i) => ({ from: 'Loud', text: `spam ${i}` })), { from: 'Quiet', text: 'hi' }];
  const { take, skipped } = safety.fairPick(lines, 0);
  assert.deepEqual(take.map((l) => l.from), ['Loud', 'Quiet', 'Loud']);
  assert.equal(skipped.length, 3);
});
