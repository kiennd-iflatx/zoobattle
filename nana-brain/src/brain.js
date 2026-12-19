// The brain: one worker that receives tab messages, keeps the durable inbox, mood and memory,
// asks the gate when to wake the mind, validates what the mind proposes, and sends commands
// to the tab one at a time (outbox with rate limits). Time comes from this.now().
import path from 'node:path';
import { Inbox } from './inbox.js';
import { Gate } from './gate.js';
import { Mood } from './mood.js';
import { Memory } from './memory.js';
import { Safety } from './safety.js';
import { CostMeter } from './cost.js';
import { loadLore, matchLore } from './lore.js';
import { loadCatalog, chooseTrack, trackUrl } from './music.js';
import { validateCommands, SayLimiter, TAB_OPS } from './commands.js';
import { parseTabMessage, makeCmd } from './protocol.js';
import { MockMind } from './mind/mock.js';
import { appendJsonl, guessLang, clip, dayStamp } from './util.js';
import { SceneLayer } from './scene/index.js';

const BODY_IDLE_SEC = 30;

export class Brain {
  constructor({ cfg, mind = null, now = () => Date.now(), log = () => {}, durable = true, seed = 7 }) {
    this.cfg = cfg;
    this.now = now;
    this.log = log;
    const data = cfg.paths.data;
    this.dataDir = data;
    this.tracks = loadCatalog(cfg.paths.music);
    this.lore = loadLore(path.join(cfg.paths.persona, 'lore'));
    this.safety = new Safety(cfg);
    this.mock = new MockMind(cfg, { seed });
    this.mind = mind || this.mock;
    this.inbox = new Inbox(durable ? path.join(data, 'inbox.jsonl') : null, { dedupeSec: cfg.gate.dedupeSec });
    this.gate = new Gate(cfg.gate);
    this.mood = new Mood({}, now());
    this.memory = new Memory(data, cfg.paths.persona);
    this.cost = new CostMeter(data, cfg);
    this.limiter = new SayLimiter(cfg.limits);
    this.state = {};
    this.seenSpots = new Set(cfg.spots);
    this.send = null;
    this.busy = false;
    this.queue = [];
    this.inFlight = null;
    this.idleSince = now();
    this.bodyOn = null;
    this.musicNow = null;
    this.lastRealAt = null;
    this.sent = []; // every command sent (for tests / replay)
    this.seed = seed;
    this.memory.backup(now());
    // The scene layer (SCENES-DEV): Nana always has a job; the gate/think loop then only runs the nightly reflection.
    this.scenes = cfg.scenes?.enabled ? new SceneLayer(this) : null;
  }

  attach(send) { this.send = send; }

  detach() {
    this.send = null;
    this.queue = [];
    this.inFlight = null;
    this.bodyOn = null;
  }

  // Raw message from the tab.
  onMessage(raw) {
    const now = this.now();
    const p = parseTabMessage(raw);
    if (!p.ok) { this.log(`ignored tab message: ${p.why}`); return; }
    const m = p.msg;
    if (m.t === 'hello') {
      this.limiter.start(now);
      this.queue = []; this.inFlight = null; this.bodyOn = null; this.musicNow = null;
      this.gate.push({ ev: m }, now);
      if (this.scenes) {
        this.scenes.onHello(now);
        for (const rec of this.inbox.recover(now)) if (rec.ev.kind === 'chat') this.scenes.onChat(rec, now); else this.inbox.ack([rec.seq]);
      } else {
        for (const rec of this.inbox.recover(now)) this.gate.push(rec, now); // events from before a restart
      }
      this.sendNow('body', { on: true });
      return;
    }
    if (m.t === 'state') {
      const prevWeather = this.state.weather;
      this.state = m;
      this.mood.setHour(m.hour);
      if (m.spot) this.seenSpots.add(m.spot);
      if (prevWeather && m.weather && prevWeather !== m.weather) this.onEvent({ t: 'event', kind: 'weather', from: prevWeather, to: m.weather }, now);
      return;
    }
    this.onEvent(m, now);
  }

  onEvent(ev, now) {
    if (ev.kind === 'done') { this.onDone(ev, now); return; }
    const rec = this.inbox.add(ev, now);
    if (!rec) return; // duplicate
    switch (ev.kind) {
      case 'chat':
        this.mood.apply('chat', now);
        if (this.safety.isCrisis(ev.text)) { this.onCrisis(rec, now); return; }
        this.memory.seePerson(ev.from, now);
        if (this.scenes) { this.scenes.onChat(rec, now); return; }
        break;
      case 'visitor': case 'near':
        this.mood.apply(ev.kind, now);
        this.memory.seePerson(ev.who.name, now);
        this.memory.journal(now, { kind: ev.kind, who: ev.who.name });
        break;
      case 'left': this.mood.apply('left', now); break;
      case 'weather': if (ev.to) this.state.weather = ev.to; this.mood.apply(/rain|storm|mua|mưa/i.test(ev.to || '') ? 'rain' : 'sun', now); this.memory.journal(now, { kind: 'weather', to: ev.to }); break;
      case 'khia': this.mood.apply(`khia_${ev.what}`, now); this.memory.journal(now, { kind: 'khia', what: ev.what }); break;
      default: break;
    }
    if (this.scenes) { this.scenes.onEvent(rec, now); this.inbox.ack([rec.seq]); return; }
    this.gate.push(rec, now);
  }

  // Crisis words: a calm fixed reply (no model), a log line for the owner, never sent to the mind.
  onCrisis(rec, now) {
    const text = this.safety.crisisReply(rec.ev.text);
    this.queue.unshift({ op: 'say', text, bypass: true });
    appendJsonl(path.join(this.dataDir, 'owner-alerts.jsonl'), { at: now, day: dayStamp(now), from: rec.ev.from, text: rec.ev.text, src: rec.ev.src, replied: text });
    this.inbox.ack([rec.seq]);
    if (this.scenes) this.scenes.onCrisis(rec, now);
    this.log('crisis words seen: fixed reply sent, logged in owner-alerts.jsonl');
  }

  onDone(ev, now) {
    const mine = this.scenes ? this.scenes.runner.onDone(ev.id, ev.ok, ev.why, now) : false;
    if (this.inFlight && this.inFlight.id === ev.id) {
      this.inFlight = null;
      if (this.queue.length === 0) this.idleSince = now;
    }
    if (!ev.ok) {
      this.mood.apply('act_failed', now);
      if (!this.scenes) this.gate.push({ ev }, now);
      this.log(`command ${ev.id} failed: ${ev.why || '?'}${mine ? ' (scene runner picks another way)' : ''}`);
    }
  }

  sendNow(op, fields) {
    if (!this.send) return null;
    const c = makeCmd(op, fields);
    if (op === 'body') this.bodyOn = !!fields.on;
    this.sent.push(c);
    this.send(c);
    return c;
  }

  // One step of the worker. Called every ~250 ms (or by the replay with a virtual clock).
  async step() {
    const now = this.now();
    this.mood.decay(now);
    if (!this.send) return;
    this.stepOutbox(now);
    if (this.scenes) {
      if (!this.busy && this.gate.reflectDue(this.state.hour, now, this.memory.meta.lastReflectAt)) { await this.reflect(); return; }
      this.scenes.step(now);
      this.stepOutbox(now); // what the scene just queued (a reply, the beat's line) goes out in the same tick
      return;
    }
    const outboxEmpty = !this.inFlight && this.queue.length === 0;
    if (this.busy) return;
    if (this.gate.reflectDue(this.state.hour, now, this.memory.meta.lastReflectAt)) {
      await this.reflect();
      return;
    }
    const wake = this.gate.poll(now, { busy: this.busy, outboxEmpty, idleSince: outboxEmpty ? this.idleSince : null, hasState: this.state.t === 'state' });
    if (wake) { await this.think(wake); return; }
    if (outboxEmpty && this.bodyOn === false && now - this.idleSince >= BODY_IDLE_SEC * 1000) this.sendNow('body', { on: true });
  }

  // Scene layer: a body command (goto / act) sent at once; the runner waits for its done. Returns the id.
  sendHeavy(op, fields) {
    if (!this.send) return null;
    if (this.bodyOn !== false) this.sendNow('body', { on: false });
    const c = this.sendNow(op, fields);
    if (!c) return null;
    this.inFlight = { id: c.id, op, sec: fields.sec, sentAt: this.now() };
    return c.id;
  }

  // Music by the scene's mood tag (calm, rain, night, bright, focus); same 8-minute rule unless the scene is new.
  queueMusicTag(tag, act, now) {
    const gapOk = !this.musicNow || now - this.musicNow.at >= this.cfg.limits.musicMinGapMin * 60e3;
    if (!gapOk && this.musicNow?.tag === tag) return;
    if (!gapOk && now - this.musicNow.at < 2 * 60e3) return;
    const t = chooseTrack(this.tracks, { hour: this.state.hour ?? 12, weather: this.state.weather, act, mood: this.mood.snapshot(), tag });
    if (!t || (this.musicNow && this.musicNow.file === t.file)) return;
    this.queue.push({ op: 'music', url: trackUrl(this.cfg, t), title: t.title, volume: this.cfg.limits.musicVolume });
    this.musicNow = { file: t.file, at: now, tag };
  }

  // Outbox: act/goto move the body, so they run one at a time (wait for done or a timeout).
  // Light commands (say, face, activity, music) go at once when they are at the head of the
  // queue, so a chat reply is not stuck behind a long act. Order of the queue is kept.
  stepOutbox(now) {
    if (this.inFlight) {
      const tmo = (this.cfg.limits.cmdTimeoutSec[this.inFlight.op] || 10) * 1000 + (this.inFlight.op === 'act' ? (this.inFlight.sec || 0) * 1000 : 0);
      if (now - this.inFlight.sentAt >= tmo) {
        this.log(`command ${this.inFlight.id} (${this.inFlight.op}) timed out`);
        this.inFlight = null;
        if (!this.queue.length) this.idleSince = now;
      }
    }
    while (this.queue.length) {
      const c = this.queue[0];
      const heavy = c.op === 'act' || c.op === 'goto';
      if (heavy && this.inFlight) return;
      if (c.op === 'say' && !c.bypass) {
        const v = this.limiter.allow(now, { reply: !!c.reply });
        if (v === 'wait') return;
        if (v === 'drop') { this.queue.shift(); this.log('say dropped by rate limit'); if (!this.queue.length && !this.inFlight) this.idleSince = now; continue; }
      }
      this.queue.shift();
      if (this.bodyOn !== false) this.sendNow('body', { on: false });
      const { bypass, reply, ...fields } = c;
      const sent = this.sendNow(c.op, fields);
      if (!sent) return;
      if (heavy) this.inFlight = { id: sent.id, op: c.op, sec: c.sec, sentAt: now };
      else if (!this.queue.length && !this.inFlight) this.idleSince = now;
    }
  }

  // Which mind to use now: real when available and within budget; frugal mode over budget.
  pickMind(wake, now) {
    if (this.mind.kind === 'mock') return this.mock;
    if (!this.cost.overBudget(now)) return this.mind;
    const gap = this.cfg.budget.frugalEveryMin * 60e3;
    if (wake.chat.length && (this.lastRealAt == null || now - this.lastRealAt >= gap)) return this.mind;
    return this.mock;
  }

  cleanChat(lines) {
    return lines.map((r) => {
      let text = r.ev.text;
      if (this.safety.hasBlocked(text)) text = '[lời thô đã ẩn / rude words hidden]';
      text = text.replace(/\b\d{6,}\b/g, '[số]').replace(/\S+@\S+/g, '[email]').replace(/https?:\/\/\S+/g, '[link]');
      return { from: r.ev.from, text: clip(text, 200), lang: guessLang(r.ev.text) };
    });
  }

  async think(wake) {
    const now = this.now();
    this.busy = true;
    try {
      const { take, skipped } = this.safety.fairPick(wake.chat, now);
      const chat = this.cleanChat(take);
      const events = wake.events.map((r) => {
        const e = { ...r.ev };
        delete e.t;
        return e;
      });
      const loreText = [chat.map((c) => c.text).join(' '), this.state.weather, this.state.act, wake.reasons.join(' '), this.state.night ? 'night' : ''].join(' ');
      const lore = matchLore(this.lore, loreText);
      const mood = this.mood.snapshot();
      const input = {
        reasons: wake.reasons, state: this.state, mood, chat, events, lore,
        seenSpots: [...this.seenSpots], musicNow: this.musicNow?.file || null, memoryBlock: this.memory.block(),
      };
      const mind = this.pickMind(wake, now);
      let res = await mind.think(input);
      if (mind !== this.mock) this.lastRealAt = now;
      let usd = 0;
      if (res.usage) usd = this.cost.add(res.model, res.usage, this.now(), 'turn');
      let fallback = false;
      if (!Array.isArray(res.commands)) {
        fallback = true;
        res = { ...res, commands: chat.length ? [{ op: 'say', text: this.cfg.fallbackLine[chat[0].lang] || this.cfg.fallbackLine.vi }] : [] };
      }
      const { ok, dropped } = validateCommands(res.commands, { cfg: this.cfg, safety: this.safety, tracks: this.tracks, seenSpots: this.seenSpots });
      if (!ok.length && chat.length && res.commands.length) {
        fallback = true;
        ok.push({ op: 'say', text: this.cfg.fallbackLine[chat[0].lang] || this.cfg.fallbackLine.vi });
      }
      this.apply(ok, wake, now);
      appendJsonl(path.join(this.dataDir, 'calls.jsonl'), {
        at: now, kind: 'turn', mind: mind.kind, model: res.model, reasons: wake.reasons,
        input: { chat: chat.length, skipped: skipped.length, events: events.length, lore: lore.map((l) => l.name), mood: mood.word },
        output: ok, dropped, error: res.error || null, fallback, ms: res.ms, usage: res.usage || null, usd,
      });
      this.memory.journal(now, { kind: 'turn', reasons: wake.reasons, chat: chat.map((c) => `${c.from}: ${c.text}`), did: ok.map((c) => (c.op === 'say' ? `say: ${c.text}` : `${c.op}:${c.name || c.text || c.spot || ''}`)) });
      this.memory.save();
      this.inbox.ack([...wake.chat, ...wake.events].map((r) => r.seq).filter(Boolean));
      this.log(`[${wake.reasons.join(',')}] ${mind.kind}: ${ok.map((c) => c.op).join(' ') || '(quiet)'}${res.error ? ` (error: ${res.error})` : ''}${dropped.length ? ` dropped ${dropped.length}` : ''}`);
      return ok;
    } finally {
      this.busy = false;
    }
  }

  // Internal ops change memory; tab ops go to the outbox. Music goes through the house rule.
  apply(cmds, wake, now) {
    const want = cmds.filter((c) => c.op === 'music').map((c) => c.name).pop() ?? null;
    const act = cmds.find((c) => c.op === 'act')?.name || this.state.act || '';
    this.queueMusic(want || 'auto', act, now, wake.reasons.includes('start') || want != null);
    for (const c of cmds) {
      if (c.op === 'wish') this.memory.wish(c.text, now);
      else if (c.op === 'note') this.memory.note(c.name, c.text, now);
      else if (c.op === 'project') this.memory.project(c.name, c.text, now);
      else if (c.op !== 'music' && TAB_OPS.includes(c.op)) this.queue.push(c.op === 'say' && wake.chat.length ? { ...c, reply: true } : c);
    }
  }

  queueMusic(want, act, now, force) {
    const gapOk = !this.musicNow || now - this.musicNow.at >= this.cfg.limits.musicMinGapMin * 60e3;
    if (want === 'stop') {
      if (this.musicNow) { this.queue.push({ op: 'music', url: null, title: null, volume: null }); this.musicNow = null; }
      return;
    }
    if (!force && !gapOk) return;
    const t = chooseTrack(this.tracks, { hour: this.state.hour ?? 12, weather: this.state.weather, act, mood: this.mood.snapshot(), want: want === 'auto' ? null : want });
    if (!t || (this.musicNow && this.musicNow.file === t.file)) return;
    this.queue.push({ op: 'music', url: trackUrl(this.cfg, t), title: t.title, volume: this.cfg.limits.musicVolume });
    this.musicNow = { file: t.file, at: now };
  }

  // Nightly reflection: compress the day into memory blocks; backup the memory folder.
  async reflect() {
    const now = this.now();
    this.busy = true;
    try {
      const day = dayStamp(now);
      const rows = this.memory.journalOf(day).slice(-300);
      const journal = rows.map((r) => clip(JSON.stringify(r), 220)).join('\n') || '(yên ắng cả ngày)';
      const mind = this.mind.kind !== 'mock' && !this.cost.overBudget(now) ? this.mind : this.mock;
      const res = await mind.reflect({ day, journal, memoryBlock: this.memory.block() });
      let usd = 0;
      if (res.usage) usd = this.cost.add(res.model, res.usage, this.now(), 'reflect');
      if (res.data) this.memory.applyReflection(res.data, now, this.safety);
      else this.memory.meta.lastReflectAt = now;
      this.memory.save();
      const backup = this.memory.backup(now);
      appendJsonl(path.join(this.dataDir, 'calls.jsonl'), { at: now, kind: 'reflect', mind: mind.kind, model: res.model, input: { journalLines: rows.length }, output: res.data ? { summary: res.data.summary } : null, error: res.error || null, ms: res.ms, usage: res.usage || null, usd, backup: !!backup });
      this.log(`reflection done (${mind.kind})${res.error ? ` error: ${res.error}` : ''}`);
    } finally {
      this.busy = false;
    }
  }
}
