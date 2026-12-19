// The scene layer (SCENES-DEV §9.2): offline, no key, no network. Virtual clock + fake body (src/scene/sim.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { makeSim, CostedMind } from '../src/scene/sim.js';
import { parseRequest, classify, RequestQueue } from '../src/scene/attention.js';
import { validatePlan, Planner, sceneSignature, topicIsFit } from '../src/scene/planner.js';
import { Vocab, normCam } from '../src/scene/vocab.js';
import { Knowledge } from '../src/scene/knowledge.js';
import { Safety } from '../src/safety.js';
import { chooseTrack, moodTags } from '../src/music.js';
import { seededRandom } from '../src/util.js';
import { tmpCfg } from './helpers.js';

const says = (cmds) => cmds.filter((c) => c.op === 'say');

test('chat is sorted: requests (short / long), questions, chatter', () => {
  assert.deepEqual(parseRequest('Nana ơi, chỉ mình làm bánh bông lan đi'), { kind: 'cook', title: 'Làm bánh bông lan', topic: 'bánh bông lan', short: false });
  const d = parseRequest('Nana múa đi');
  assert.equal(d.kind, 'perform'); assert.equal(d.act, 'life_dance'); assert.equal(d.short, true);
  assert.equal(parseRequest('hát đi nana').wish, 'động tác: hát');
  assert.equal(parseRequest('Nana tưới luống bí nha').kind, 'garden');
  assert.equal(parseRequest('nana dùng bột gì?'), null);
  assert.equal(classify('Nana dùng bột gì?'), 'question');
  assert.equal(classify('Nana ơi'), 'question');
  assert.equal(classify('hôm nay trời đẹp ghê'), 'chatter');
  assert.equal(classify('làm bánh flan đi'), 'request');
  assert.equal(topicIsFit('rượu vang'), false);
  assert.equal(topicIsFit('bánh bông lan'), true);
});

test('request queue: at most 3, one hour old dropped, a quota per person', () => {
  const q = new RequestQueue({ max: 3, maxAgeMin: 60, perHour: 2 });
  const t = 1e9;
  assert.equal(q.offer({ who: 'A', title: 'x1' }, t), 'ok');
  assert.equal(q.offer({ who: 'A', title: 'x1' }, t), 'dup');
  assert.equal(q.offer({ who: 'A', title: 'x2' }, t), 'ok');
  assert.equal(q.offer({ who: 'A', title: 'x3' }, t), 'quota');
  assert.equal(q.offer({ who: 'B', title: 'y' }, t), 'ok');
  assert.equal(q.offer({ who: 'C', title: 'z' }, t), 'full');
  const { next, expired } = q.take(t + 61 * 60e3);
  assert.equal(next, null);
  assert.equal(expired.length, 3);
});

test('plans are checked: unknown acts/spots/props -> real ones + wishes, camera names, time compressed, unsafe lines dropped', () => {
  const cfg = tmpCfg();
  const ctx = { cfg, vocab: new Vocab(cfg), safety: new Safety(cfg) };
  const { plan, wishes } = validatePlan({ title: 'Bánh', beats: [
    { goto: 'kitchen', say: 'Vào bếp!', cam: 'follow' },
    { act: 'life_whisk', sec: 40, hold: 'bowl', cam: 'insert_hands' },
    { act: 'life_stir', sec: 40, hold: 'ladle' },
    { wait: 'oven', act: 'home_tea', sec: 9999 },
    { goto: 'bakery-on-the-moon' },
    { act: 'home_sleep', sec: 30, talkable: true },
    { say: 'xem www.abc.com nè' },
  ] }, ctx, { now: Date.now() });
  assert.equal(plan.beats[0].goto, 'stove');
  assert.equal(plan.beats[0].cam, 'FOLLOW');
  assert.equal(plan.beats[1].act, 'life_stir');
  assert.equal(plan.beats[1].cam, 'INSERT');
  assert.equal(plan.beats[3].sec, 180, 'one beat ≤ 180 s');
  assert.equal(plan.beats.length, 5, 'an empty beat (unknown spot only) and an unsafe line are dropped');
  assert.equal(plan.beats[4].talkable, false, 'asleep: not talkable');
  assert.ok(wishes.includes('động tác: life_whisk'));
  assert.ok(wishes.includes('đồ: bowl'));
  assert.ok(wishes.includes('đồ: oven'));
  assert.ok(!wishes.includes('đồ: ladle'), 'the ladle comes with life_stir');
  assert.ok(wishes.includes('chỗ: bakery-on-the-moon'));
  assert.equal(normCam('MED'), 'MED');
  const long = validatePlan({ title: 'dài', beats: Array.from({ length: 20 }, () => ({ act: 'life_read', sec: 180 })) }, ctx, {}).plan;
  assert.ok(long.beats.reduce((s, b) => s + b.sec, 0) <= 30 * 60, 'whole job ≤ 30 min');
});

test('music by the scene mood: the catalog\'s "Không khí" column', () => {
  assert.deepEqual(moodTags('mưa, êm'), ['rain', 'calm']);
  const tracks = [{ file: 'a.mp3', tags: ['rain'] }, { file: 'b.mp3', tags: ['focus', 'bright'] }, { file: 'rain-paper-window-2.mp3', tags: ['calm'] }];
  assert.equal(chooseTrack(tracks, { hour: 10, tag: 'bright' }).file, 'b.mp3');
  assert.equal(chooseTrack(tracks, { hour: 10, tag: 'rain' }).file, 'a.mp3');
});

test('knowledge: the planner looks a recipe up once (web search), keeps it, and swaps a dish not fit for all ages', async () => {
  const cfg = tmpCfg({ knowledgeDir: fs.mkdtempSync(path.join(path.dirname(tmpCfg().paths.data), 'nana-k-')) });
  let research = 0;
  let plans = 0;
  const mind = {
    kind: 'claude',
    research: async ({ topic }) => {
      research += 1;
      if (/rượu/.test(topic)) return { data: { fit: false, summary: 'có rượu' }, usage: { input_tokens: 10, output_tokens: 10, server_tool_use: { web_search_requests: 1 } }, model: 'claude-sonnet-5-5' };
      return { data: { fit: true, title: 'Bánh chuối', steps: [{ text: 'Nghiền chuối' }, { text: 'Trộn bột' }, { text: 'Nướng 40 phút', wait: true, min: 40 }], ingredients: ['3 quả chuối'] }, usage: { input_tokens: 10, output_tokens: 10, server_tool_use: { web_search_requests: 2 } }, model: 'claude-sonnet-5-5' };
    },
    plan: async () => { plans += 1; return { error: 'x', usage: null }; },
  };
  const usd = [];
  const planner = new Planner({ cfg, vocab: new Vocab(cfg), safety: new Safety(cfg), knowledge: new Knowledge(cfg.paths.knowledge), rand: seededRandom(1), mindFor: () => mind, cost: (r) => { usd.push(r.usage); return 0; } });
  const intent = { kind: 'cook', title: 'Làm bánh chuối cho Bin', topic: 'bánh chuối', requestedBy: 'Bin' };
  const a = await planner.plan(intent, { now: Date.now(), seen: new Set() });
  assert.ok(fs.existsSync(path.join(cfg.paths.knowledge, 'recipes', 'banh-chuoi.json')));
  assert.ok(a.plan.beats.some((b) => /Nghiền chuối/.test(b.say || '')));
  assert.ok(a.plan.beats.some((b) => b.wait === 'oven' && b.talkable), 'the wait is a talkable beat');
  await planner.plan(intent, { now: Date.now(), seen: new Set() });
  assert.equal(research, 1, 'second time from the knowledge store');
  assert.equal(plans, 2, 'the plan call was tried, then the built-in planner took over');
  const bad = await planner.plan({ kind: 'cook', title: 'Làm rượu nếp', topic: 'rượu nếp', requestedBy: 'X' }, { now: Date.now(), seen: new Set() });
  assert.equal(bad.swap, true);
});

test('"Nana ơi, chỉ mình làm bánh bông lan đi" with 3 cut-ins: a question, "múa đi", rain', async () => {
  const sim = makeSim({});
  const L = sim.brain.scenes;
  await sim.start();
  await sim.advance(40_000);
  assert.ok(L.runner.plan && !L.runner.plan.requestedBy, 'Nana is busy with her own job');
  const own = L.runner.plan.title;
  // 1. the request: answered at once, the current beat is finished, then the job switches
  const t1 = sim.now();
  sim.chat('Bin', 'Nana ơi, chỉ mình làm bánh bông lan đi');
  await sim.advance(8000, () => says(sim.cmds(t1)).length);
  const promise = says(sim.cmds(t1))[0];
  assert.match(promise.text, /bánh bông lan/);
  assert.ok(promise.at - t1 <= 8000);
  assert.ok(await sim.advance(5 * 60e3, () => L.runner.plan?.requestedBy === 'Bin'), 'switched to the cake');
  const cake = L.runner.plan;
  assert.equal(cake.title, 'Làm bánh bông lan cho Bin');
  assert.ok(L.history.rows.some((r) => r.title === own && r.result === 'swapped'), 'the old job ended at a beat boundary');
  // 2. a question while she stirs (talkable): answered in ≤ 8 s, her hands keep going
  assert.ok(await sim.advance(3 * 60e3, () => L.runner.beat?.act === 'life_stir'));
  const t2 = sim.now();
  sim.chat('Mia', 'Nana dùng bột gì?');
  await sim.advance(10_000, () => says(sim.cmds(t2)).some((c) => /Mia/.test(c.text)));
  const reply = says(sim.cmds(t2)).find((c) => /Mia/.test(c.text));
  assert.ok(reply, 'Mia got an answer');
  assert.match(reply.text, /bột/);
  assert.ok(reply.at - t2 <= 8000, `P1 answered in ${(reply.at - t2) / 1000} s`);
  assert.ok(!sim.cmds(t2).some((c) => c.op === 'goto' && c.at <= reply.at), 'no walking away to answer');
  // 3. "múa đi" during someone's request with busy hands: a promise, the dance waits for the cake
  const t3 = sim.now();
  sim.chat('Lan', 'Nana múa đi');
  await sim.advance(8000, () => says(sim.cmds(t3)).some((c) => /Lan/.test(c.text)));
  const later = says(sim.cmds(t3)).find((c) => /Lan/.test(c.text));
  assert.match(later.text, /múa/);
  assert.match(later.text, /xong/);
  // 4. rain: one line, the plan stays as it was
  const beatsBefore = cake.beats.length;
  const t4 = sim.now();
  sim.weather = 'rain';
  await sim.advance(10_000, () => says(sim.cmds(t4)).some((c) => /[Mm]ưa/.test(c.text)));
  assert.ok(says(sim.cmds(t4)).some((c) => /[Mm]ưa/.test(c.text)), 'a line about the rain');
  assert.equal(L.runner.plan, cake);
  assert.equal(cake.beats.length, beatsBefore, 'kitchen job: the plan is kept');
  // the end: the cake for Bin, then the dance for Lan
  assert.ok(await sim.advance(20 * 60e3, () => L.history.rows.some((r) => r.id === cake.id && r.result === 'done')), 'the cake is done');
  const doneAt = sim.now();
  assert.ok(await sim.advance(2 * 60e3, () => sim.cmds(doneAt).some((c) => c.op === 'act' && c.name === 'life_dance')), 'the dance after the cake');
  const all = sim.cmds(t1);
  const at = (pred) => all.findIndex(pred);
  const order = [
    at((c) => c === all.find((x) => x.op === 'say' && /bánh bông lan/.test(x.text))),
    at((c) => c.op === 'goto' && c.spot === 'stove'),
    at((c) => c.op === 'act' && c.name === 'life_stir'),
    at((c) => c.op === 'say' && /Mia/.test(c.text)),
    at((c) => c.op === 'say' && /Lan/.test(c.text)),
  ];
  order.push(all.findIndex((c, i) => i > order[4] && c.op === 'say' && /Bin/.test(c.text))); // the cake for Bin
  order.push(at((c) => c.op === 'act' && c.name === 'life_dance'));
  assert.ok(order.every((x) => x >= 0), `all steps seen: ${order}`);
  assert.deepEqual([...order].sort((a, b) => a - b), order, `in order: ${order}`);
  assert.ok(!all.some((c, i) => c.op === 'act' && c.name === 'life_dance' && i < order[5]), 'no dance before the cake is done');
  assert.ok(sim.cmds(t1).some((c) => c.op === 'say' && /^Bước 1: Đánh trứng/.test(c.text)), 'steps from the recipe');
  assert.ok(sim.cmds(t1).some((c) => c.op === 'activity' && c.cam === 'INSERT'), 'camera hint on the activity card');
  const wishes = sim.brain.memory.wishes.map((w) => w.skill);
  assert.ok(wishes.includes('đồ: bowl') && wishes.includes('đồ: oven'), `wishes: ${wishes}`);
  assert.ok(sim.maxIdle(t1).ms < 60_000, 'never standing still a minute');
});

test('a spot that fails: the runner takes the nearest other spot and goes on', async () => {
  const sim = makeSim({ badSpots: new Set(['stove']) });
  const L = sim.brain.scenes;
  await sim.start();
  await sim.advance(20_000);
  const t = sim.now();
  sim.chat('Bin', 'làm bánh flan đi');
  assert.ok(await sim.advance(5 * 60e3, () => L.runner.plan?.requestedBy === 'Bin'));
  await sim.advance(60_000);
  const gotos = sim.cmds(t).filter((c) => c.op === 'goto');
  assert.equal(gotos[0].spot, 'stove');
  assert.notEqual(gotos[1].spot, 'stove', 'another spot after the failure');
  assert.ok(sim.cmds(t).some((c) => c.op === 'act' && c.name === 'life_cook' && c.at > gotos[1].at), 'the job goes on');
  assert.ok(L.runner.fixes.some((f) => f.spot === 'stove' && f.alt === gotos[1].spot));
  await sim.advance(10 * 60e3);
  assert.equal(sim.cmds(t).filter((c) => c.op === 'goto' && c.spot === 'stove').length, 1, 'the failed spot is not tried again in this job');
});

test('24 hours fast-forward: no scene repeated, never standing still a minute, AI cost under the daily cap', { timeout: 120_000 }, async (t) => {
  const sim = makeSim({ mind: (cfg) => new CostedMind(cfg), stepMs: 500, start: new Date(2026, 11, 19, 6, 0, 0).getTime() });
  const L = sim.brain.scenes;
  await sim.start();
  const viewers = ['Bin', 'Mia', 'Lan', 'Tú', 'Kha'];
  const asks = ['Nana múa đi', 'làm bánh flan đi', 'Nana tưới luống bí nha', 'Nana đọc sách đi', 'Nana đi dạo đi'];
  const day = 24 * 60;
  for (let m = 0; m < day; m += 5) {
    const h = new Date(sim.now()).getHours();
    if (m % 25 === 0 && h >= 8 && h < 23) sim.chat(viewers[(m / 25) % 5], (m / 25) % 2 ? 'Nana đang làm gì vậy?' : 'hôm nay trời đẹp ghê');
    if (m % 120 === 60 && h >= 8 && h < 22) sim.chat(viewers[(m / 120) % 5], asks[(m / 120) % 5]);
    sim.weather = h >= 14 && h < 16 ? 'rain' : 'clear';
    await sim.advance(5 * 60e3);
  }
  const rows = L.history.rows;
  const sigs = rows.map((r) => r.sig);
  assert.ok(rows.length >= 40, `${rows.length} scenes`);
  assert.equal(new Set(sigs).size, sigs.length, 'no scene repeated word for word');
  const idle = sim.maxIdle();
  assert.ok(idle.ms < 60_000, `longest stand-still ${idle.ms / 1000} s at ${new Date(idle.at).toTimeString().slice(0, 8)}`);
  const usd = L.stats.usd;
  assert.ok(usd <= sim.cfg.budget.dailyUsd, `estimated ${usd.toFixed(2)} USD`);
  t.diagnostic(`scenes ${rows.length}, kinds ${[...new Set(rows.map((r) => r.kind))].join(',')}, calls ${JSON.stringify(L.stats.calls)}, ~${(usd).toFixed(2)} USD/day, ~${(usd / 24).toFixed(3)} USD/h, longest idle ${idle.ms / 1000} s`);
  assert.ok(sigs.length === new Set(rows.map((r) => sceneSignature({ title: r.title, beats: [] }) + r.sig)).size);
});
