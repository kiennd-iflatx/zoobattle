// Safety layer outside the model: crisis words, blocked words, personal data, fair chat queue.
import { normalize, guessLang } from './util.js';

const stripMarks = (s) => normalize(s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd');

export class Safety {
  constructor(cfg) {
    this.cfg = cfg;
    const s = cfg.safety;
    this.crisis = s.crisisWords.map((w) => [normalize(w), stripMarks(w)]);
    this.blocked = s.blockedWords.map(normalize);
    this.personal = s.personalDataPatterns.map((p) => new RegExp(p, 'i'));
    this.perPerson = new Map(); // name -> [ms of lines answered]
  }

  isCrisis(text) {
    const n = normalize(text);
    const b = stripMarks(text);
    return this.crisis.some(([w, wb]) => n.includes(w) || (wb.length >= 6 && b.includes(wb)));
  }

  crisisReply(text) {
    const lang = guessLang(text);
    return this.cfg.safety.crisisReply[lang] || this.cfg.safety.crisisReply.vi;
  }

  hasBlocked(text) {
    const n = normalize(text);
    return this.blocked.some((w) => new RegExp(`(^|[^\\p{L}])${escapeRe(w)}([^\\p{L}]|$)`, 'u').test(n));
  }

  hasPersonalData(text) { return this.personal.some((r) => r.test(text)); }

  hasLink(text) { return /(https?:\/\/|www\.|\.(com|net|vn|org|io|gg)\b)/i.test(text); }

  // Output check for anything Nana says.
  sayIsSafe(text) {
    return !this.hasBlocked(text) && !this.hasLink(text) && !/[<>]/.test(text);
  }

  // A fact may be remembered only when harmless.
  factIsSafe(text) {
    return !this.hasBlocked(text) && !this.hasPersonalData(text) && !this.hasLink(text) && !this.isCrisis(text);
  }

  // Fair queue: round-robin over people, at most perPersonPerBatch lines each, and a soft
  // per-person budget per 10 min. Returns { take, skipped }.
  fairPick(lines, now) {
    const { perPersonPerBatch, perPersonLinesPer10Min } = this.cfg.limits;
    const byPerson = new Map();
    for (const l of lines) {
      const k = normalize(l.from);
      if (!byPerson.has(k)) byPerson.set(k, []);
      byPerson.get(k).push(l);
    }
    const take = [];
    const skipped = [];
    const queues = [...byPerson.entries()].map(([k, arr]) => ({ k, arr: arr.slice() }));
    for (let round = 0; round < perPersonPerBatch; round += 1) {
      for (const q of queues) {
        const l = q.arr.shift();
        if (!l) continue;
        const hist = (this.perPerson.get(q.k) || []).filter((t) => now - t < 10 * 60e3);
        if (hist.length >= perPersonLinesPer10Min) { skipped.push({ ...l, why: 'per-person limit' }); continue; }
        hist.push(now);
        this.perPerson.set(q.k, hist);
        take.push(l);
      }
    }
    for (const q of queues) for (const l of q.arr) skipped.push({ ...l, why: 'batch share' });
    return { take, skipped };
  }
}

function escapeRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
