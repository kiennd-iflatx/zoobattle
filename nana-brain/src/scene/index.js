// The scene layer: Nana always has a job with a beginning and an end (5-30 min), plays it beat by beat, and real
// people can cut in at any time (SCENES-DEV). Wires the four layers together and into the brain:
//   intent.js (what next) -> planner.js (beats; the model + web search only here) -> runner.js (plain code, real time)
//   attention.js (P0-P4: answer, promise, queue, one line for weather/visitors)
// Turned on by config.json scenes.enabled. The brain's gate/think loop is then used only for the nightly reflection.
import path from 'node:path';
import { BRAIN_DIR } from '../config.js';
import { appendJsonl, seededRandom, dayStamp, clip, normalize } from '../util.js';
import { matchLore } from '../lore.js';
import { Vocab, isIndoor } from './vocab.js';
import { Knowledge } from './knowledge.js';
import { Planner, MockPlanner, sceneSignature, topicIsFit, validatePlan } from './planner.js';
import { Runner } from './runner.js';
import { IntentLayer, SceneHistory, isRain } from './intent.js';
import { classify, parseRequest, RequestQueue, LINES, fillLine } from './attention.js';
import { validateCommands } from '../commands.js';

export const SCENE_DEFAULTS = {
  enabled: true,
  answerTalkableSec: 8,       // P1 while the beat is talkable: answered at once (target ≤ 8 s)
  answerMaxWaitSec: 25,       // P1 while not talkable: at the beat's end, at most this long (≤ 30 s with the call)
  chatterBatchSec: 20,
  chatterMaxLines: 8,
  chatterAnswerLines: 2,
  requestQueueMax: 3,
  requestMaxAgeMin: 60,
  requestsPerHour: 3,
  visitorCooldownMin: 10,
  weatherLineGapSec: 120,
  crisisPauseSec: 90,
  fillerAfterSec: 3,
  aiPlanEveryMin: 20,         // Nana's own jobs: at most one model-written plan per this many minutes (requests: always)
  homesteadSpots: true,
};

const KHIA = { lost: ['Huhu thua mất rồi… lần sau Nana cố hơn.', 'Thua rồi, buồn xíu thôi nha.'], won: ['Yay! Nana thắng rồi nè!', 'Thắng rồi, vui ghê!'], targeted: ['Ơ, ai đang nhắm Nana đó?!'], start: ['Bắt đầu rồi, hồi hộp ghê!'] };
const HANDS = /stir|cook|sweep|water|write|read|feed|pick|crank/;

export class SceneLayer {
  constructor(brain) {
    const cfg = brain.cfg;
    this.b = brain;
    this.cfg = cfg;
    this.S = { ...SCENE_DEFAULTS, ...(cfg.scenes || {}) };
    this.rand = seededRandom((brain.seed || 7) * 31 + 11);
    this.log = (s) => brain.log(`[scene] ${s}`);
    this.vocab = new Vocab(cfg, { seenSpots: brain.seenSpots });
    this.knowledge = new Knowledge(cfg.paths.knowledge || path.join(BRAIN_DIR, 'knowledge'), [path.join(BRAIN_DIR, 'knowledge')]);
    this.history = new SceneHistory(cfg.paths.data);
    this.intent = new IntentLayer({ history: this.history, rand: this.rand, memory: brain.memory });
    this.planner = new Planner({ cfg, vocab: this.vocab, safety: brain.safety, knowledge: this.knowledge, rand: this.rand, mindFor: (now) => this.mindFor(now), cost: (r, k) => this.cost(r, k), log: this.log });
    this.templates = new MockPlanner(this.rand);
    this.queue = new RequestQueue({ max: this.S.requestQueueMax, maxAgeMin: this.S.requestMaxAgeMin, perHour: this.S.requestsPerHour });
    this.runner = new Runner({
      cfg, vocab: this.vocab,
      io: { heavy: (op, f) => brain.sendHeavy(op, f), light: (c) => brain.queue.push(c), log: this.log },
      hooks: { onEnd: (plan, result, now) => this.onEnd(plan, result, now) },
    });
    this.p1 = [];
    this.chatter = [];
    this.planning = null;
    this.answering = null;
    this.curKnowledge = null;
    this.greeted = new Map();
    this.lastWeatherLineAt = -Infinity;
    this.lastBusyAt = brain.now();
    const now = brain.now();
    this.seen = new Set(this.history.since(now - 24 * 3600e3).map((r) => r.sig));
    this.stats = { scenes: 0, calls: { plan: 0, research: 0, answer: 0 }, usd: 0, wishes: 0 };
  }

  pick(arr) { return arr[Math.floor(this.rand() * arr.length)]; }

  say(text, now, { reply = true } = {}) {
    if (!text || !this.b.safety.sayIsSafe(text)) return;
    this.b.queue.push({ op: 'say', text: clip(text, this.cfg.limits.sayMaxChars), reply });
    void now;
  }

  mindFor(now) {
    const b = this.b;
    if (b.mind.kind === 'mock' || b.cost.overBudget(now)) return b.mock;
    return b.mind;
  }

  cost(res, kind) {
    const b = this.b;
    if (!res) return 0;
    this.stats.calls[kind] = (this.stats.calls[kind] || 0) + 1;
    let usd = 0;
    if (res.usage) usd = b.cost.add(res.model, res.usage, b.now(), kind);
    this.stats.usd += usd;
    appendJsonl(path.join(b.dataDir, 'calls.jsonl'), { at: b.now(), kind, mind: b.mind.kind, model: res.model, error: res.error || null, ms: res.ms, usage: res.usage || null, usd });
    return usd;
  }

  // ---------- events from the brain ----------

  onHello(now) {
    if (this.runner.running) this.runner.end('restart', now);
  }

  onCrisis(rec, now) {
    this.runner.pause(this.S.crisisPauseSec * 1000, now);
    const who = rec.ev.from;
    this.p1 = this.p1.filter((r) => r.ev.from !== who);
    this.chatter = this.chatter.filter((r) => r.ev.from !== who);
    this.log(`crisis: plan paused ${this.S.crisisPauseSec} s`);
  }

  onChat(rec, now) {
    const kind = classify(rec.ev.text);
    if (kind === 'request') { this.onRequest(rec, parseRequest(rec.ev.text), now); this.b.inbox.ack([rec.seq]); return; }
    if (kind === 'question') this.p1.push(rec);
    else this.chatter.push(rec);
  }

  onRequest(rec, req, now) {
    const who = rec.ev.from;
    const cur = this.runner.plan;
    if (req.wish) this.b.memory.wish(req.wish, now);
    if (!topicIsFit(req.topic) || !topicIsFit(rec.ev.text)) {
      const alt = req.kind === 'cook' ? 'bánh flan' : 'trà gừng';
      this.say(fillLine(this.pick(LINES.unfit), { who, alt }), now);
      req = { kind: 'cook', title: `Làm ${alt}`, topic: alt, short: false };
    }
    const v = { who, topic: req.topic || req.title.toLowerCase(), doing: lower(this.runner.doing || 'việc này'), current: lower(cur?.topic || cur?.title || 'việc này') };
    if (req.short && !cur?.requestedBy) {
      if (this.queue.quotaLeft(who, now) <= 0) { this.say(fillLine(this.pick(LINES.quota), v), now); return; }
      this.queue.countAsk(who, now);
      const raw = this.templates.build({ kind: 'perform', title: 'Múa', act: req.act, requestedBy: who }, null);
      const { plan } = validatePlan(raw, this.planner, { now });
      this.say(fillLine(this.pick(LINES.shortNow), v), now);
      if (!this.runner.insertNext(plan.beats)) this.queue.offer({ who, ...req }, now);
      this.journal(now, { kind: 'request', who, what: req.title, how: 'now' });
      return;
    }
    const r = this.queue.offer({ who, ...req }, now);
    if (r !== 'ok') { this.say(fillLine(this.pick(LINES[r]), v), now); return; }
    if (cur && !cur.requestedBy && this.queue.length === 1) {
      this.runner.stopAtBoundary = 'swapped';
      this.say(fillLine(this.pick(LINES.promiseSwitch), v), now);
    } else if (cur) {
      const busy = cur.kind === 'cook' && req.short && HANDS.test(this.runner.beat?.act || '');
      this.say(fillLine(this.pick(busy ? LINES.handsBusy : LINES.promiseQueue), v), now);
    } else {
      this.say(fillLine(this.pick(LINES.shortNow), v), now);
    }
    this.journal(now, { kind: 'request', who, what: req.title, how: r });
  }

  onEvent(rec, now) {
    const ev = rec.ev;
    const run = this.runner;
    if (ev.kind === 'weather') {
      if (now - this.lastWeatherLineAt < this.S.weatherLineGapSec * 1000) return;
      this.lastWeatherLineAt = now;
      if (!isRain(ev.to)) { if (isRain(ev.from)) this.say(this.pick(LINES.sun), now, { reply: false }); return; }
      const here = run.beat?.goto || this.b.state.spot;
      const outside = run.plan?.outdoor && !(here && isIndoor(here) && !run.remaining.some((x) => x.goto && !isIndoor(x.goto)));
      if (!outside) { this.say(this.pick(LINES.rainIn), now, { reply: false }); return; }
      this.say(this.pick(LINES.rainOut), now, { reply: false });
      const rest = run.remaining.map((x) => (x.goto && !isIndoor(x.goto) ? { ...x, goto: 'porch' } : x))
        .map((x) => (/water|pick|sweep|feed|crank/.test(x.act || '') ? { ...x, act: 'life_sit_porch', say: x.say ? 'Đợi tạnh mưa đã…' : undefined } : x));
      run.replaceRest([{ goto: 'porch', act: 'life_sit_porch', sec: 20, cam: 'WIDE', talkable: true }, ...rest]);
      return;
    }
    if (ev.kind === 'visitor' || ev.kind === 'near') {
      const id = ev.who.id;
      const last = this.greeted.get(id);
      if (last != null && now - last < this.S.visitorCooldownMin * 60e3) return;
      this.greeted.set(id, now);
      if (!run.talkable) return; // asleep: no greeting
      const known = (this.b.memory.people[ev.who.name]?.visits || 0) > 2;
      this.say(fillLine(this.pick(known ? LINES.greetBack : LINES.greet), { who: ev.who.name }), now);
      run.insertNext([{ act: 'life_wave', sec: 4, face: 'happy', cam: 'OTS', talkable: true }]);
      return;
    }
    if (ev.kind === 'khia') {
      this.say(this.pick(KHIA[ev.what] || KHIA.targeted), now, { reply: false });
      const act = ev.what === 'lost' ? 'life_sulk' : ev.what === 'won' ? 'life_cheer' : 'life_shock';
      if (this.vocab.actOk(act)) run.insertNext([{ act, sec: 5, face: ev.what === 'lost' ? 'sad' : ev.what === 'won' ? 'happy' : 'scared', cam: 'CLOSE', talkable: true }]);
    }
  }

  // ---------- the loop ----------

  step(now) {
    this.stepAttention(now);
    const r = this.runner.step(now);
    if (this.b.inFlight || r === 'run') this.lastBusyAt = now;
    if (r !== 'idle' || this.planning) {
      // the model is still thinking: never stand still (a small filler act)
      if (r === 'idle' && !this.b.inFlight && now - this.lastBusyAt >= this.S.fillerAfterSec * 1000) {
        this.b.sendHeavy('act', { name: this.pick(['home_look', 'home_stretch']), sec: 8 });
        this.lastBusyAt = now;
      }
      return;
    }
    this.startNext(now);
  }

  startNext(now) {
    const b = this.b;
    const { next, expired } = this.queue.take(now);
    for (const x of expired) this.say(fillLine(this.pick(LINES.expired), { who: x.who, topic: x.topic || lower(x.title) }), now, { reply: false });
    let intent;
    let candidates = [];
    if (next) {
      const hhmm = new Date(next.at).toTimeString().slice(0, 5);
      intent = { kind: next.kind, title: next.kind === 'perform' ? `${cap(next.topic || 'múa')} cho ${next.who}` : `${next.title} cho ${next.who}`, topic: next.topic || null, act: next.act || null, requestedBy: next.who, why: `${next.who} nhờ lúc ${hhmm}`, mood: null, cheap: next.kind === 'perform' };
    } else {
      ({ intent, candidates } = this.intent.choose({ now, hour: b.state.hour ?? new Date(now).getHours(), weather: b.state.weather, mood: b.mood.snapshot() }));
    }
    // cost: Nana's own everyday jobs are planned by the model at most once per aiPlanEveryMin, else by the templates
    if (!intent.requestedBy && !intent.cheap && this.lastAiPlanAt != null && now - this.lastAiPlanAt < this.S.aiPlanEveryMin * 60e3) intent.cheap = true;
    if (!intent.cheap && this.mindFor(now) !== b.mock) this.lastAiPlanAt = now;
    const ctx = { now, state: b.state, mood: b.mood.snapshot(), memoryBlock: b.memory.block(), candidates, seen: this.seen, rain: isRain(b.state.weather), recentTitles: this.history.rows.slice(-8).map((r) => r.title) };
    this.planning = this.planner.plan(intent, ctx).then((res) => this.begin(res, intent, b.now())).catch((err) => this.log(`plan error: ${err.message}`)).finally(() => { this.planning = null; });
  }

  begin(res, intent, now) {
    if (res.swap) {
      this.say(fillLine(this.pick(LINES.unfit), { who: intent.requestedBy || 'bạn', alt: 'bánh flan' }), now);
      return;
    }
    const plan = res.plan;
    if (!plan.beats.length) return;
    for (const w of res.wishes) this.b.memory.wish(w, now);
    this.stats.wishes += res.wishes.length;
    if (!plan.requestedBy && plan.kind !== 'sleep') {
      const recall = this.intent.recallLine(now);
      if (recall) plan.beats.unshift({ act: 'home_look', sec: 5, say: recall, cam: 'CLOSE', talkable: true });
    }
    plan.startedAt = now;
    plan.sig = sceneSignature(plan);
    plan.projectId = intent.projectId || null;
    plan.step = intent.step || null;
    this.seen.add(plan.sig);
    this.curKnowledge = res.knowledge || null;
    this.stats.scenes += 1;
    this.b.queueMusicTag(plan.music, plan.beats.find((x) => x.act)?.act || '', now);
    this.runner.start(plan, now);
    this.journal(now, { kind: 'scene_start', id: plan.id, title: plan.title, by: plan.requestedBy, source: res.source, beats: plan.beats.length, wishes: res.wishes, fixes: res.fixes });
    this.log(`start "${plan.title}" (${res.source}, ${plan.beats.length} beats, ~${plan.estMin} min${plan.requestedBy ? `, for ${plan.requestedBy}` : ''})`);
  }

  onEnd(plan, result, now) {
    const note = plan.beats.some((x) => /xẹp/.test(x.say || '')) ? 'hơi xẹp' : null;
    this.history.add({ at: plan.startedAt, end: now, day: dayStamp(plan.startedAt), id: plan.id, title: plan.title, kind: plan.kind, topic: plan.topic, requestedBy: plan.requestedBy, result, sig: plan.sig, note, fixes: this.runner.fixes });
    if (plan.kind === 'project' && result === 'done' && plan.projectId) this.b.memory.project(plan.projectId, plan.step || plan.title, now);
    this.journal(now, { kind: 'scene_end', id: plan.id, title: plan.title, result, min: Math.round((now - plan.startedAt) / 6e4) });
    this.b.memory.save();
  }

  journal(now, e) { this.b.memory.journal(now, e); }

  // ---------- P1 / P3: answers (the only model calls outside planning) ----------

  stepAttention(now) {
    if (this.answering) return;
    const run = this.runner;
    if (this.p1.length) {
      const due = run.talkable || run.atBoundary || now - this.p1[0].at >= this.S.answerMaxWaitSec * 1000;
      if (due) { const recs = this.p1.splice(0, 3); this.answer(recs, now); return; }
    }
    if (this.chatter.length && (now - this.chatter[0].at >= this.S.chatterBatchSec * 1000 || this.chatter.length >= this.S.chatterMaxLines) && run.talkable) {
      const all = this.chatter.splice(0);
      const people = new Set();
      const best = [...all].sort((a, c) => c.ev.text.length - a.ev.text.length).filter((r) => (people.has(r.ev.from) ? false : people.add(r.ev.from)))
        .slice(0, this.S.chatterAnswerLines);
      this.b.inbox.ack(all.filter((r) => !best.includes(r)).map((r) => r.seq));
      this.answer(best, now);
    }
  }

  answer(recs, now) {
    const b = this.b;
    const tagged = recs.map((r) => ({ ...r, from: r.ev.from }));
    const { take } = b.safety.fairPick(tagged, now);
    b.inbox.ack(tagged.filter((r) => !take.includes(r)).map((r) => r.seq));
    if (!take.length) return;
    const chat = b.cleanChat(take);
    const run = this.runner;
    const scene = run.plan ? { title: run.plan.title, doing: run.doing, kind: run.plan.kind, talkable: run.talkable, ingredients: this.curKnowledge?.ingredients || [], for: run.plan.requestedBy } : null;
    const lore = matchLore(b.lore, chat.map((c) => c.text).join(' '));
    const input = { reasons: ['chat'], state: b.state, mood: b.mood.snapshot(), chat, events: [], lore, seenSpots: [...b.seenSpots], musicNow: b.musicNow?.file || null, memoryBlock: b.memory.block(), scene, effort: this.cfg.models.answerEffort || 'low' };
    const mind = b.pickMind({ chat: take }, now);
    this.answering = (async () => {
      const res = mind === b.mock ? await this.mockAnswer(input) : await mind.think(input);
      if (mind !== b.mock) { b.lastRealAt = now; this.cost(res, 'answer'); }
      const { ok } = validateCommands(res.commands || [], { cfg: this.cfg, safety: b.safety, tracks: b.tracks, seenSpots: b.seenSpots });
      let says = ok.filter((c) => c.op === 'say').slice(0, 2);
      if (!says.length) says = [{ op: 'say', text: this.cfg.fallbackLine[chat[0].lang] || this.cfg.fallbackLine.vi }];
      for (const c of says) b.queue.push({ ...c, reply: true });
      const face = ok.find((c) => c.op === 'face');
      if (face) b.queue.push(face);
      for (const c of ok) {
        if (c.op === 'note') b.memory.note(c.name, c.text, now);
        else if (c.op === 'wish') b.memory.wish(c.text, now);
      }
      b.inbox.ack(take.map((r) => r.seq));
      this.journal(now, { kind: 'answer', chat: chat.map((c) => `${c.from}: ${c.text}`), said: says.map((c) => c.text), mind: mind.kind });
    })().catch((err) => this.log(`answer error: ${err.message}`)).finally(() => { this.answering = null; });
  }

  // Offline answers: the recipe's ingredients and what she is doing, else the mock mind's lines.
  async mockAnswer(input) {
    const c = input.chat[0];
    const q = normalize(c.text);
    const s = input.scene;
    if (s) {
      const words = q.split(/[^\p{L}\p{N}]+/u).filter((w) => w.length >= 3 && !/^(nana|dùng|gì|không|làm|của|này|với|cho)$/.test(w));
      const ing = (s.ingredients || []).find((i) => words.some((w) => normalize(i).includes(w)));
      if (ing) return { commands: [{ op: 'say', text: `${c.from} ơi, Nana dùng ${ing} nè, ${this.pick(['rây cho mịn nha.', 'vừa đủ thôi.', 'nhớ cân cho chuẩn nha.'])}` }], model: 'mock', usage: null };
      if (/(đang )?làm gì|đang làm/.test(q)) return { commands: [{ op: 'say', text: clip(`Nana đang ${lower(s.doing || s.title)} nè ${c.from}!`, 140) }], model: 'mock', usage: null };
    }
    const r = await this.b.mock.think(input);
    return { ...r, commands: (r.commands || []).filter((x) => x.op === 'say' || x.op === 'face') };
  }
}

const lower = (s) => (s ? s.charAt(0).toLowerCase() + s.slice(1) : s);
const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
