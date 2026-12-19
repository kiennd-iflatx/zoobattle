// Lớp Ý định (SCENES-DEV §3, §7): what to do next. Sources: a viewer's request (queue), Nana's multi-day projects,
// the hour, the weather, her mood, and the novelty score (what she did lately scores lower). Code builds and scores
// the candidates; the real mind sees the top few in the planner call and picks or invents (one call, not two).
import path from 'node:path';
import { appendJsonl, readJsonl, dayStamp, clip, normalize } from '../util.js';

// Everyday jobs: hours = [from, to) in game hours (to may pass 24), w = base weight.
export const JOBS = [
  { kind: 'hens', title: 'Cho gà ăn sáng', hours: [5, 10], w: 3 },
  { kind: 'hens', title: 'Nhặt trứng gà', hours: [14, 18], w: 1.4 },
  { kind: 'garden', title: 'Chăm luống bí', topic: 'bí đỏ', spot: 'bedPumpkin', hours: [6, 11], w: 2.5, outdoor: true },
  { kind: 'garden', title: 'Tưới luống cà rốt', spot: 'bedCarrot', hours: [15, 18], w: 2, outdoor: true },
  { kind: 'garden', title: 'Nhổ cỏ luống bắp cải', spot: 'bedCabbage', hours: [7, 11], w: 1.5, outdoor: true },
  { kind: 'garden', title: 'Chăm luống củ dền', spot: 'bedBeet', hours: [15, 18], w: 1.2, outdoor: true },
  { kind: 'cook', title: 'Nấu canh bí trưa', topic: 'canh bí', hours: [10, 13], w: 3 },
  { kind: 'cook', title: 'Làm bánh flan', topic: 'bánh flan', hours: [14, 17], w: 1.4 },
  { kind: 'cook', title: 'Nấu cơm chiều', topic: 'cơm chiều', hours: [17, 20], w: 3 },
  { kind: 'cook', title: 'Làm bánh bông lan', topic: 'bánh bông lan', hours: [14, 17], w: 1 },
  { kind: 'read', title: 'Đọc sách buổi chiều', topic: 'Hoàng tử bé', hours: [13, 17], w: 2 },
  { kind: 'read', title: 'Đọc truyện trước khi ngủ', topic: 'truyện cổ tích', hours: [20, 23], w: 1.4 },
  { kind: 'write', title: 'Viết nhật ký', hours: [19, 23], w: 2.4 },
  { kind: 'tea', title: 'Uống trà nghỉ tay', hours: [9, 21], w: 1.3 },
  { kind: 'walk', title: 'Đi dạo quanh nhà', hours: [7, 19], w: 1.4, outdoor: true },
  { kind: 'sweep', title: 'Quét sân', hours: [7, 17], w: 1.4, outdoor: true },
  { kind: 'sweep', title: 'Dọn nhà cho gọn', hours: [9, 21], w: 1.1 },
  { kind: 'stargaze', title: 'Ngắm sao', hours: [20, 24], w: 1.6, outdoor: true },
  { kind: 'fish', title: 'Câu cá ở cầu tàu', hours: [15, 19], w: 0.8, outdoor: true },
  { kind: 'sleep', title: 'Đi ngủ', hours: [23, 30], w: 7 },
  { kind: 'rainwatch', title: 'Ngồi hiên nghe mưa', hours: [6, 22], w: 4, rainOnly: true },
];

const inHours = (h, [a, b]) => (h >= a && h < b) || (h + 24 >= a && h + 24 < b);
export const isRain = (w) => /rain|storm|mua|mưa|drizzle/i.test(w || '');

export class SceneHistory {
  constructor(dataDir) {
    this.file = dataDir ? path.join(dataDir, 'scenes', 'history.jsonl') : null;
    this.rows = this.file ? readJsonl(this.file).slice(-400) : [];
  }

  add(row) {
    this.rows.push(row);
    if (this.rows.length > 600) this.rows = this.rows.slice(-400);
    if (this.file) appendJsonl(this.file, row);
  }

  since(ms) { return this.rows.filter((r) => r.at >= ms); }
}

export class IntentLayer {
  constructor({ history, rand, memory }) {
    this.history = history;
    this.rand = rand;
    this.memory = memory;
    this.recallDay = null;
  }

  // -> candidates sorted best first: [{ kind, title, topic, spot, score, why, mood }]
  candidates({ now, hour = 12, weather = '', mood = null }) {
    const rain = isRain(weather);
    const recent = this.history.since(now - 24 * 3600e3);
    const last = this.history.rows.slice(-3);
    const out = [];
    const add = (j, why) => {
      if (j.rainOnly && !rain) return;
      if (!inHours(hour, j.hours)) return; // only what fits the hour
      let s = j.w;
      if (rain && j.outdoor) s *= 0.25;
      if (mood && mood.energy < 0.3 && /tea|read|sleep|write|rainwatch/.test(j.kind)) s *= 1.4;
      if (mood && mood.joy > 0.7 && /walk|garden|hens|cook/.test(j.kind)) s *= 1.2;
      const doneToday = recent.filter((r) => r.title === j.title).length;
      if (j.kind !== 'sleep') s *= 1 / (1 + doneToday * 1.5);
      if (doneToday && /cook|hens/.test(j.kind)) s *= 0.04; // a meal, the hens' breakfast: once a day
      if (last.some((r) => r.kind === j.kind) && j.kind !== 'sleep') s *= 0.5;
      if (last.length && last[last.length - 1].kind === j.kind && j.kind !== 'sleep') s *= 0.4;
      s *= 0.85 + this.rand() * 0.3;
      out.push({ ...j, score: s, why: why || `${hour} giờ${rain ? ', trời mưa' : ''}` });
    };
    for (const j of JOBS) add(j);
    if (!out.length) add({ kind: 'tea', title: 'Uống trà nghỉ tay', hours: [0, 24], w: 1 });
    for (const p of (this.memory?.projects || []).filter((x) => !x.finished)) {
      const step = p.steps.find((x) => !x.done);
      if (!step) continue;
      add({ kind: 'project', title: clip(p.goal, 50), topic: p.goal, step: step.text, projectId: p.id, hours: [7, 18], w: 2.6, outdoor: /vườn|hoa|đất|cỏ|gieo/i.test(step.text) }, `dự án dài ngày: ${p.id}`);
    }
    out.sort((a, b) => b.score - a.score);
    return out;
  }

  // The next job when no viewer request waits.
  choose(ctx) {
    const c = this.candidates(ctx);
    const top = c[0] || { kind: 'tea', title: 'Uống trà nghỉ tay', why: '' };
    const hour = ctx.hour ?? 12;
    const intent = { kind: top.kind, title: top.title, topic: top.topic || null, spot: top.spot || null, step: top.step || null, projectId: top.projectId || null, why: top.why, mood: top.kind === 'sleep' ? 'night' : null, requestedBy: null };
    // sleeping on: each stretch of the night is its own short scene, named by the hour
    const prev = this.history.rows[this.history.rows.length - 1];
    if (intent.kind === 'sleep' && prev?.kind === 'sleep') {
      const d = new Date(ctx.now);
      intent.title = `Ngủ say (${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')})`;
      intent.cheap = true;
      intent.asleep = true;
    }
    return { intent, candidates: c.slice(0, 5) };
  }

  // "Hôm qua làm bánh bông lan cho Bin, hơi xẹp, hôm nay thử lại không ta?" once a day, from yesterday's requested jobs.
  recallLine(now) {
    const today = dayStamp(now);
    if (this.recallDay === today) return null;
    const y = dayStamp(now - 24 * 3600e3);
    const row = [...this.history.rows].reverse().find((r) => r.day === y && r.requestedBy && r.result === 'done');
    this.recallDay = today;
    if (!row) return null;
    const how = row.note ? `, ${row.note}` : '';
    const what = row.topic || normalize(row.title).replace(/ cho .*/, '').replace(/^làm /, '');
    return clip(`Hôm qua Nana làm ${what} cho ${row.requestedBy}${how}, hôm nay thử lại không ta?`, 140);
  }
}
