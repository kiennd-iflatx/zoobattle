// Cost meter: tokens and estimated USD per call, rolled up per hour and per day.
import path from 'node:path';
import { appendJsonl, readJson, writeJson, dayStamp, hourStamp } from './util.js';

export function callCost(prices, model, u = {}) {
  const p = prices[model];
  if (!p) return 0;
  const m = 1e6;
  const searches = (u.server_tool_use?.web_search_requests || 0) * (prices.webSearchPerRequest ?? 0.01);
  return ((u.input_tokens || 0) * p.input + (u.output_tokens || 0) * p.output
    + (u.cache_creation_input_tokens || 0) * p.cacheWrite + (u.cache_read_input_tokens || 0) * p.cacheRead) / m + searches;
}

export class CostMeter {
  constructor(dataDir, cfg) {
    this.cfg = cfg;
    this.dir = dataDir;
    this.day = null;
    this.load(Date.now());
  }

  file(day) { return path.join(this.dir, 'cost', `${day}.json`); }

  load(now) {
    this.day = dayStamp(now);
    this.sum = readJson(this.file(this.day), { day: this.day, usd: 0, calls: 0, tokens: { in: 0, out: 0, cacheRead: 0, cacheWrite: 0 }, hours: {} });
  }

  add(model, usage, now, kind) {
    if (dayStamp(now) !== this.day) this.load(now);
    const usd = callCost(this.cfg.prices, model, usage);
    const t = this.sum.tokens;
    t.in += usage.input_tokens || 0; t.out += usage.output_tokens || 0;
    t.cacheRead += usage.cache_read_input_tokens || 0; t.cacheWrite += usage.cache_creation_input_tokens || 0;
    this.sum.usd += usd; this.sum.calls += 1;
    const h = hourStamp(now).slice(-2);
    const hs = this.sum.hours[h] || { usd: 0, calls: 0 };
    hs.usd += usd; hs.calls += 1;
    this.sum.hours[h] = hs;
    writeJson(this.file(this.day), this.sum);
    appendJsonl(path.join(this.dir, 'cost', 'calls.jsonl'), { at: now, kind, model, usage, usd });
    return usd;
  }

  overBudget(now) {
    if (dayStamp(now) !== this.day) this.load(now);
    return this.sum.usd >= this.cfg.budget.dailyUsd;
  }
}
