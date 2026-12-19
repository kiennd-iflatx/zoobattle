import test from 'node:test';
import assert from 'node:assert/strict';
import { parseTabMessage, makeCmd, fromGame } from '../src/protocol.js';

test('the game server v1 maps to the brain messages (hello, done err -> why, replaced and unknown dropped)', () => {
  assert.deepEqual(fromGame({ t: 'event', kind: 'hello', v: 1 }), { t: 'hello', who: 'nana', build: 'game-v1', lang: 'vi' });
  assert.deepEqual(parseTabMessage(fromGame({ t: 'event', kind: 'done', id: 'a1', ok: false, err: 'rate limit' })).msg, { t: 'event', kind: 'done', id: 'a1', ok: false, why: 'rate limit' });
  assert.equal(parseTabMessage(fromGame({ t: 'event', kind: 'done', id: 'a2', ok: true })).msg.ok, true);
  assert.equal(fromGame({ t: 'event', kind: 'replaced' }), null);
  assert.equal(fromGame({ t: 'cmd' }), null);
  assert.equal(fromGame('x'), null);
  const st = parseTabMessage(fromGame({ t: 'state', at: 5, place: 'home', spot: 'porch', x: 1, z: 2, act: 'life_wave', moving: false, doing: 'act', activity: '', people: [{ id: 'a', name: 'Bin', bot: false, dist: 2 }], present: true }));
  assert.equal(st.msg.spot, 'porch'); assert.equal(st.msg.people[0].name, 'Bin');
  assert.equal(parseTabMessage(fromGame({ t: 'event', kind: 'visitor', who: { id: 'a', name: 'Bin', bot: false } })).msg.who.name, 'Bin');
  assert.equal(parseTabMessage(fromGame({ t: 'event', kind: 'chat', from: 'x', text: 'hi', src: 'dev' })).msg.text, 'hi');
});

test('tab messages of the protocol parse', () => {
  assert.deepEqual(parseTabMessage('{"t":"hello","who":"nana","build":"b1","lang":"vi"}').msg, { t: 'hello', who: 'nana', build: 'b1', lang: 'vi' });
  const st = parseTabMessage({ t: 'state', at: 1, place: 'home', spot: 'porch', x: 1, z: 2, act: null, moving: false, riding: false, weather: 'rain', hour: 21.5, night: true, people: [{ id: 'p1', name: 'Bin', dist: 3, bot: false }], khia: { in: true, side: 'a' } });
  assert.ok(st.ok);
  assert.equal(st.msg.people[0].name, 'Bin');
  assert.equal(st.msg.khia.in, true);
  assert.ok(parseTabMessage({ t: 'event', kind: 'chat', from: 'Bin', text: 'hi', src: 'youtube' }).ok);
  for (const k of ['near', 'visitor', 'left']) assert.ok(parseTabMessage({ t: 'event', kind: k, who: { id: 1, name: 'A', bot: true } }).ok);
  assert.deepEqual(parseTabMessage({ t: 'event', kind: 'done', id: 'b1', ok: false, why: 'unknown act' }).msg, { t: 'event', kind: 'done', id: 'b1', ok: false, why: 'unknown act' });
  assert.ok(parseTabMessage({ t: 'event', kind: 'weather', from: 'clear', to: 'rain' }).ok);
  assert.ok(parseTabMessage({ t: 'event', kind: 'khia', what: 'won', by: 'X' }).ok);
});

test('bad tab messages are refused', () => {
  for (const raw of ['not json', '{"t":"evil"}', '{"t":"event","kind":"hack"}', '{"t":"event","kind":"chat","text":"  "}',
    '{"t":"event","kind":"near"}', '{"t":"event","kind":"khia","what":"boom"}']) {
    assert.equal(parseTabMessage(raw).ok, false, raw);
  }
  const long = parseTabMessage({ t: 'event', kind: 'chat', from: 'x'.repeat(99), text: 'y'.repeat(2000) }).msg;
  assert.ok(long.from.length <= 40 && long.text.length <= 500);
});

test('brain commands have the protocol shape', () => {
  assert.deepEqual(makeCmd('say', { text: 'hi' }, 'i1'), { t: 'cmd', id: 'i1', op: 'say', text: 'hi' });
  assert.deepEqual(makeCmd('act', { name: 'life_cook', sec: 8 }, 'i2'), { t: 'cmd', id: 'i2', op: 'act', name: 'life_cook', sec: 8 });
  assert.deepEqual(makeCmd('goto', { spot: 'porch' }, 'i3'), { t: 'cmd', id: 'i3', op: 'goto', spot: 'porch' });
  assert.deepEqual(makeCmd('face', { name: 'happy' }, 'i4'), { t: 'cmd', id: 'i4', op: 'face', name: 'happy' });
  assert.deepEqual(makeCmd('activity', { text: 'đọc sách' }, 'i5'), { t: 'cmd', id: 'i5', op: 'activity', text: 'đọc sách' });
  assert.deepEqual(makeCmd('music', { url: null }, 'i6'), { t: 'cmd', id: 'i6', op: 'music', url: null, title: null, volume: null });
  assert.deepEqual(makeCmd('body', { on: false }, 'i7'), { t: 'cmd', id: 'i7', op: 'body', on: false });
  assert.deepEqual(makeCmd('chatEcho', { name: 'A', text: 'b' }, 'i8'), { t: 'cmd', id: 'i8', op: 'chatEcho', name: 'A', text: 'b' });
  assert.throws(() => makeCmd('rm', {}));
  assert.notEqual(makeCmd('say', { text: 'a' }).id, makeCmd('say', { text: 'a' }).id);
});
