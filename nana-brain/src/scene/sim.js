// A fast-forward body for the scene layer (tests and scripts/scene-sim.js): a virtual clock, a fake game that answers
// every command like the real one (goto takes a few seconds, an act its seconds, a missing spot fails), state every
// 2 s with the hour from the clock. No network, no key. Also a "costed" mind: behaves like the mock but reports
// the token usage a real call of that kind would have, so the cost meter gives a fair estimate of a real day.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { loadConfig } from '../config.js';
import { Brain } from '../brain.js';
import { MockMind } from '../mind/mock.js';

// Rough sizes of real calls (Sonnet 5.5), pessimistic: the cache is written again on every plan (5 min TTL).
export const EST_USAGE = {
  plan: { input_tokens: 1800, output_tokens: 2500, cache_creation_input_tokens: 4300, cache_read_input_tokens: 0 },
  answer: { input_tokens: 900, output_tokens: 400, cache_creation_input_tokens: 0, cache_read_input_tokens: 4300 },
  research: { input_tokens: 12000, output_tokens: 1500, cache_creation_input_tokens: 0, cache_read_input_tokens: 0, server_tool_use: { web_search_requests: 2 } },
};

export class CostedMind {
  constructor(cfg, { seed = 7 } = {}) {
    this.kind = 'claude';
    this.mock = new MockMind(cfg, { seed });
    this.model = cfg.models.plan || cfg.models.reply;
  }

  async think(input) { const r = await this.mock.think(input); return { ...r, usage: EST_USAGE.answer, model: this.model }; }

  // the plan's content comes from the built-in planner (data null), its cost is a real call's
  async plan() { return { error: 'sim: built-in plan', data: null, usage: EST_USAGE.plan, model: this.model, ms: 1 }; }

  async research() { return { error: 'sim: no web', data: null, usage: EST_USAGE.research, model: this.model, ms: 1 }; }

  async reflect(x) { return this.mock.reflect(x); }
}

export function makeSim({ cfgOverrides = {}, mind = null, seed = 7, start = new Date(2026, 11, 19, 9, 0, 0).getTime(), badSpots = new Set(), gotoMs = 6000, stepMs = 250, weather = 'clear' } = {}) {
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'nana-scene-'));
  const cfg = loadConfig(undefined, { dataDir: data, knowledgeDir: path.join(data, 'knowledge'), ...cfgOverrides });
  let t = start;
  const now = () => t;
  const brain = new Brain({ cfg, mind: mind ? mind(cfg) : null, now, durable: false, seed });
  const out = [];
  const pending = [];
  const sim = { brain, cfg, out, data, weather, spot: 'porch', now };
  brain.attach((cmd) => {
    out.push({ at: t, cmd });
    let at = t + 200;
    let ok = true;
    if (cmd.op === 'goto') {
      if (badSpots.has(cmd.spot)) { ok = false; at = t + 500; } else { at = t + gotoMs; sim.spot = cmd.spot; }
    } else if (cmd.op === 'act') at = t + (cmd.sec || 5) * 1000;
    pending.push({ at, id: cmd.id, ok });
  });
  const state = () => ({ t: 'state', place: 'home', hour: new Date(t).getHours() + new Date(t).getMinutes() / 60, weather: sim.weather, night: new Date(t).getHours() >= 19 || new Date(t).getHours() < 6, spot: sim.spot, people: [] });
  let nextState = t;
  sim.send = (m) => brain.onMessage(m);
  sim.chat = (from, text) => brain.onMessage({ t: 'event', kind: 'chat', from, text, src: 'dev' });
  sim.advance = async (ms, until = null) => {
    const end = t + ms;
    while (t < end) {
      t = Math.min(end, t + stepMs);
      for (let i = pending.length - 1; i >= 0; i -= 1) {
        if (pending[i].at <= t) { const p = pending.splice(i, 1)[0]; brain.onMessage({ t: 'event', kind: 'done', id: p.id, ok: p.ok, why: p.ok ? null : 'no such spot' }); }
      }
      if (t >= nextState) { brain.onMessage(state()); nextState = t + 2000; }
      await brain.step();
      if (until && until()) return true;
    }
    return false;
  };
  sim.start = async () => { brain.onMessage({ t: 'hello', who: 'nana' }); brain.onMessage(state()); nextState = t + 2000; await brain.step(); };
  sim.cmds = (from = 0) => out.filter((o) => o.at >= from).map((o) => ({ ...o.cmd, at: o.at }));
  // longest stretch with no goto/act running (the body standing still), in ms
  sim.maxIdle = (from = start, to = t) => {
    const iv = out.filter((o) => o.cmd.op === 'act' || o.cmd.op === 'goto')
      .map((o) => [o.at, o.at + (o.cmd.op === 'act' ? o.cmd.sec * 1000 : (badSpots.has(o.cmd.spot) ? 500 : gotoMs))]).sort((a, b) => a[0] - b[0]);
    let worst = 0; let end = from; let at = from;
    for (const [a, b] of iv) { if (a > end) { if (a - end > worst) { worst = a - end; at = end; } } end = Math.max(end, b); }
    if (to - end > worst) { worst = to - end; at = end; }
    return { ms: worst, at };
  };
  return sim;
}
