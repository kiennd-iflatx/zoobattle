// End to end with the mock mind: the real link (socket.io client) against a fake game server (scripts/fake-game.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { Brain } from '../src/brain.js';
import { startServer } from '../src/server.js';
import { startFakeGame } from '../scripts/fake-game.js';
import { replay } from '../src/replay.js';
import { readJsonl, dayStamp } from '../src/util.js';
import { BRAIN_DIR } from '../src/config.js';
import { tmpCfg } from './helpers.js';

const KEY = 'test-key-xyz';
const until = (fn, ms = 15000) => new Promise((resolve, reject) => {
  const t0 = Date.now();
  const tick = () => { const v = fn(); if (v) return resolve(v); if (Date.now() - t0 > ms) return reject(new Error('timeout')); setTimeout(tick, 25); };
  tick();
});

// (scenes off: these two check the gate/think loop; the scene layer has its own tests in scenes.test.js)
test('mock loop over the game link: hello -> state -> chat -> say, done mapped, music served, crisis gets the fixed reply', { timeout: 40000 }, async () => {
  const game = await startFakeGame({ key: KEY });
  const cfg = tmpCfg({ port: 0, scenes: { enabled: false }, limits: { startQuietSec: 0 }, gate: { chatBatchSec: 1, chatBatchMaxSec: 2 }, game: { url: game.url, reconnectMinMs: 100, reconnectMaxMs: 300 } });
  const brain = new Brain({ cfg });
  const srv = await startServer({ cfg, brain, key: KEY, gameUrl: game.url });
  const cmds = () => game.got.filter((m) => m.t === 'cmd');
  try {
    await until(() => cmds().some((m) => m.op === 'body' && m.on === true));
    await until(() => cmds().some((m) => m.op === 'act'));
    const n = cmds().length;
    game.send({ t: 'event', kind: 'chat', from: 'Bin', text: 'chào Nana!', src: 'dev' });
    const say = await until(() => cmds().find((m, i) => m.op === 'say' && i >= n));
    assert.match(say.text, /Bin/);
    // the server's `done` (field err) reached the brain: nothing stays in flight, the next act goes out
    await until(() => !brain.inFlight);
    const music = cmds().find((m) => m.op === 'music');
    assert.ok(music && music.url.includes('/music/'), 'music command sent');
    // the mp3 is served by the brain's http door with Range support
    const file = new URL(music.url).pathname;
    const res = await new Promise((r) => http.get({ host: '127.0.0.1', port: srv.port, path: file, headers: { range: 'bytes=0-99' } }, r));
    assert.equal(res.statusCode, 206);
    assert.equal(res.headers['content-length'], '100');
    res.resume();
    const bad = await new Promise((r) => http.get({ host: '127.0.0.1', port: srv.port, path: '/music/..%2Fpackage.json' }, r));
    assert.equal(bad.statusCode, 404);
    bad.resume();
    const nope = await new Promise((r) => http.get({ host: '127.0.0.1', port: srv.port, path: '/bridge' }, r));
    assert.equal(nope.statusCode, 404, 'no websocket door any more');
    nope.resume();
    // crisis
    game.send({ t: 'event', kind: 'chat', from: 'Lan', text: 'mình muốn chết', src: 'dev' });
    const crisis = await until(() => cmds().find((m) => m.op === 'say' && m.text === cfg.safety.crisisReply.vi));
    assert.ok(crisis);
    const alerts = readJsonl(path.join(cfg.paths.data, 'owner-alerts.jsonl'));
    assert.equal(alerts.length, 1);
    const calls = readJsonl(path.join(cfg.paths.data, 'calls.jsonl'));
    assert.ok(calls.length >= 2 && calls.every((k) => k.mind === 'mock'));
    assert.ok(fs.existsSync(path.join(cfg.paths.data, 'inbox.jsonl')));
  } finally {
    await srv.close();
    await game.close();
  }
});

test('the link: a wrong key is refused and retried, no key = no connection, a dropped game detaches then reconnects', { timeout: 30000 }, async () => {
  const game = await startFakeGame({ key: KEY });
  const logs = [];
  const cfgOf = () => tmpCfg({ port: 0, game: { url: game.url, reconnectMinMs: 100, reconnectMaxMs: 200 } });
  // no key: nothing connects, and the log says so
  const b0 = new Brain({ cfg: cfgOf() });
  const s0 = await startServer({ cfg: cfgOf(), brain: b0, key: '', gameUrl: game.url, log: (l) => logs.push(l) });
  assert.ok(logs.some((l) => /RESIDENT_BRIDGE_KEY is not set/.test(l)));
  assert.equal(s0.sock, null);
  await s0.close();
  // a wrong key: refused (the log never holds the key), keeps trying
  const b1 = new Brain({ cfg: cfgOf() });
  const s1 = await startServer({ cfg: cfgOf(), brain: b1, key: 'wrong-key-123', gameUrl: game.url, log: (l) => logs.push(l) });
  await until(() => logs.some((l) => /unauthorized/.test(l)));
  assert.ok(!logs.some((l) => l.includes('wrong-key-123') || l.includes(KEY)));
  assert.equal(b1.send, null);
  await s1.close();
  // the right key, then the game drops the connection: the brain detaches and comes back by itself
  const b2 = new Brain({ cfg: cfgOf() });
  const s2 = await startServer({ cfg: cfgOf(), brain: b2, key: KEY, gameUrl: game.url, log: (l) => logs.push(l) });
  await until(() => b2.send);
  for (const s of game.nsp.sockets.values()) s.disconnect(true);
  await until(() => !b2.send);
  await until(() => b2.send);
  assert.ok(logs.some((l) => /disconnected from the game server/.test(l)));
  await s2.close();
  await game.close();
});

test('replay of the sample: dedupe, fair answers, weather music, khia', async () => {
  const lines = readJsonl(path.join(BRAIN_DIR, 'replays', 'sample.jsonl'));
  const { out, brain } = await replay(lines, { tailSec: 30, cfgOverrides: { scenes: { enabled: false } } });
  const says = out.filter((o) => o.cmd.op === 'say').map((o) => o.cmd.text);
  assert.equal(says.filter((s) => s.includes('Bin')).length, 1, 'duplicate chat answered once');
  assert.ok(says.some((s) => s.includes('Mia') && /AI/.test(s)), 'honest AI answer');
  assert.ok(out.some((o) => o.cmd.op === 'act' && o.cmd.name === 'life_sit_porch'), 'rain routine');
  assert.ok(out.some((o) => o.cmd.op === 'act' && o.cmd.name === 'life_sulk'), 'khia lost');
  const journal = brain.memory.journalOf(dayStamp(brain.now()));
  assert.ok(journal.some((j) => j.kind === 'khia' && j.what === 'lost'), 'journal has the khia');
  assert.ok(journal.some((j) => j.kind === 'turn' && j.reasons.includes('chat')), 'journal has the chat turn');
});

test('a failed mind call falls back to the fixed line; reflection writes memory and a backup', async () => {
  const cfg = tmpCfg();
  const broken = { kind: 'claude', think: async () => ({ error: 'api error', commands: null, usage: null, model: 'x', ms: 1 }), reflect: async () => ({ error: 'api error' }) };
  let t = Date.UTC(2026, 11, 19, 3);
  const brain = new Brain({ cfg, mind: broken, now: () => t });
  const sent = [];
  brain.attach((c) => sent.push(c));
  brain.onMessage({ t: 'hello', who: 'nana' });
  brain.onMessage({ t: 'state', place: 'home', hour: 10, weather: 'clear', people: [] });
  await brain.step();
  brain.onMessage({ t: 'event', kind: 'chat', from: 'Bin', text: 'hi Nana', src: 'dev' });
  for (let i = 0; i < 60; i += 1) { t += 250; for (const c of sent.splice(0)) { brain.sent.push(c); setImmediate(() => {}); brain.onMessage({ t: 'event', kind: 'done', id: c.id, ok: true }); } await brain.step(); }
  assert.ok(brain.sent.some((c) => c.op === 'say' && c.text === cfg.fallbackLine.en));
  brain.onMessage({ t: 'state', place: 'home', hour: 23, weather: 'clear', people: [] });
  t += 1000; await brain.step();
  assert.ok(brain.memory.meta.lastReflectAt, 'reflection ran even though the call failed');
  assert.ok(fs.existsSync(path.join(cfg.paths.data, 'backup')), 'backup folder');
});
