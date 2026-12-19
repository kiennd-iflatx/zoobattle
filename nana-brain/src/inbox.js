// Durable inbox: every tab event is appended to data/inbox.jsonl before it is handled, and
// acked after. On restart, recent unacked events come back. Duplicates are dropped.
import fs from 'node:fs';
import path from 'node:path';
import { appendJsonl, readJsonl, normalize } from './util.js';

export class Inbox {
  constructor(file, { dedupeSec = 30, maxAgeMin = 10, maxBytes = 5e6 } = {}) {
    this.file = file;
    this.dedupeMs = dedupeSec * 1000;
    this.maxAgeMs = maxAgeMin * 60e3;
    this.maxBytes = maxBytes;
    this.seq = 0;
    this.recent = new Map(); // dedupe key -> ms
  }

  key(ev) {
    if (ev.kind === 'chat') return `chat|${normalize(ev.from)}|${normalize(ev.text)}`;
    if (ev.who) return `${ev.kind}|${ev.who.id}`;
    if (ev.kind === 'weather') return `weather|${ev.to}`;
    if (ev.kind === 'done') return `done|${ev.id}`;
    return null;
  }

  // Returns the stored record, or null when it is a duplicate.
  add(ev, now) {
    const k = this.key(ev);
    if (k) {
      const last = this.recent.get(k);
      if (last != null && now - last < this.dedupeMs) return null;
      this.recent.set(k, now);
      if (this.recent.size > 2000) for (const [kk, t] of this.recent) if (now - t > this.dedupeMs) this.recent.delete(kk);
    }
    this.seq += 1;
    const rec = { seq: this.seq, at: now, ev };
    if (this.file) { this.rotate(now); appendJsonl(this.file, rec); }
    return rec;
  }

  ack(seqs) {
    if (this.file && seqs.length) appendJsonl(this.file, { ack: seqs });
  }

  // Unacked events younger than maxAge, oldest first.
  recover(now) {
    if (!this.file) return [];
    const rows = readJsonl(this.file);
    const acked = new Set();
    for (const r of rows) if (Array.isArray(r.ack)) r.ack.forEach((s) => acked.add(s));
    const out = rows.filter((r) => r.seq && !acked.has(r.seq) && now - r.at < this.maxAgeMs);
    this.seq = Math.max(this.seq, ...rows.map((r) => r.seq || 0), 0);
    return out;
  }

  rotate(now) {
    try {
      if (fs.statSync(this.file).size < this.maxBytes) return;
      fs.renameSync(this.file, path.join(path.dirname(this.file), `inbox-${now}.jsonl`));
    } catch { /* no file yet */ }
  }
}
