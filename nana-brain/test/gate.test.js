import test from 'node:test';
import assert from 'node:assert/strict';
import { Gate } from '../src/gate.js';
import { Inbox } from '../src/inbox.js';
import { tmpCfg } from './helpers.js';

const cfg = tmpCfg();
const opened = () => { const g = new Gate(cfg.gate); g.startedAt = 0; return g; }; // as after the tab's hello
const chat = (from, text) => ({ t: 'event', kind: 'chat', from, text, src: 'dev' });

test('chat lines within the window are batched into one wake', () => {
  const g = opened();
  const inbox = new Inbox(null);
  let t = 1000;
  g.push(inbox.add(chat('A', 'hi'), t), t);
  t += 2000; g.push(inbox.add(chat('B', 'yo'), t), t);
  assert.equal(g.poll(t, { outboxEmpty: false }), null, 'too early');
  t += 2500; g.push(inbox.add(chat('C', 'chào'), t), t);
  assert.equal(g.poll(t, { outboxEmpty: false }), null, 'still typing');
  t += 2000;
  const w = g.poll(t, { outboxEmpty: false });
  assert.deepEqual(w.reasons, ['chat']);
  assert.equal(w.chat.length, 3);
  assert.equal(g.poll(t + 5000, { outboxEmpty: false }), null, 'nothing left');
});

test('a long stream wakes at the max window, a full batch wakes at once', () => {
  const g = opened();
  let t = 0;
  for (let i = 0; i < 9; i += 1) { g.push({ seq: i, ev: chat(`P${i}`, `line ${i}`) }, t); t += 1200; }
  const w = g.poll(t, {});
  assert.ok(w && w.chat.length === 9, 'woke at chatBatchMaxSec');
  const g2 = opened();
  for (let i = 0; i < cfg.gate.chatBatchMaxLines; i += 1) g2.push({ seq: i, ev: chat(`P${i}`, `x${i}`) }, 0);
  assert.equal(g2.poll(10, {}).chat.length, cfg.gate.chatBatchMaxLines);
});

test('inbox drops duplicates within the dedupe window', () => {
  const inbox = new Inbox(null, { dedupeSec: 30 });
  assert.ok(inbox.add(chat('A', 'Hi'), 0));
  assert.equal(inbox.add(chat('A', 'hi'), 5000), null);
  assert.ok(inbox.add(chat('A', 'hi'), 40000));
});

test('idle wakes once after a reactive turn, then only ticks', () => {
  const g = new Gate(cfg.gate);
  g.push({ ev: { t: 'hello' } }, 0);
  let w = g.poll(100, { outboxEmpty: true, idleSince: 0 });
  assert.deepEqual(w.reasons, ['start']);
  assert.equal(g.poll(10_000, { outboxEmpty: true, idleSince: 5_000 }), null);
  w = g.poll(51_000, { outboxEmpty: true, idleSince: 5_000 });
  assert.deepEqual(w.reasons, ['idle']);
  assert.equal(g.poll(200_000, { outboxEmpty: true, idleSince: 60_000 }), null, 'no second idle');
  w = g.poll(51_000 + cfg.gate.tickMin * 60e3, { outboxEmpty: true, idleSince: 60_000 });
  assert.deepEqual(w.reasons, ['tick']);
});

test('visitor wakes once per cooldown, weather change wakes, busy blocks', () => {
  const g = opened();
  const v = { ev: { t: 'event', kind: 'visitor', who: { id: '7', name: 'Tí' } } };
  g.push(v, 0);
  assert.equal(g.poll(0, { busy: true }), null);
  assert.deepEqual(g.poll(0, {}).reasons, ['visitor']);
  g.push(v, 60_000);
  assert.equal(g.poll(70_000, { outboxEmpty: false }), null, 'cooldown');
  g.push({ ev: { t: 'event', kind: 'weather', from: 'clear', to: 'rain' } }, 80_000);
  assert.deepEqual(g.poll(80_000, { outboxEmpty: false }).reasons, ['weather']);
});

test('reflection is due at the game-night hour, once per gap', () => {
  const g = new Gate(cfg.gate);
  assert.equal(g.reflectDue(15, 0, null), false);
  assert.equal(g.reflectDue(23, 0, null), true);
  assert.equal(g.reflectDue(23.5, 3600e3, 0), false);
  assert.equal(g.reflectDue(1, 13 * 3600e3, 0), true);
});
