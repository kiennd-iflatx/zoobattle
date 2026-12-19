// Mood: three numbers 0..1 (energy, joy, social) nudged by events, decaying to a baseline.
// The baseline for energy follows the game hour (sleepy at night).

const clamp = (v) => Math.max(0, Math.min(1, v));

export const MOOD_DELTAS = {
  chat: { joy: 0.04, social: 0.06 },
  visitor: { joy: 0.08, social: 0.12 },
  near: { joy: 0.03, social: 0.05 },
  left: { social: -0.04 },
  khia_targeted: { joy: -0.05, energy: 0.05 },
  khia_start: { energy: 0.08 },
  khia_won: { joy: 0.15, energy: -0.05 },
  khia_lost: { joy: -0.15, energy: -0.08 },
  rain: { energy: -0.04 },
  sun: { joy: 0.04, energy: 0.03 },
  act_done: { energy: -0.01 },
  act_failed: { joy: -0.03 },
};

export class Mood {
  constructor({ energy = 0.6, joy = 0.6, social = 0.5, halfLifeMin = 20 } = {}, now = Date.now()) {
    this.v = { energy, joy, social };
    this.halfLifeMs = halfLifeMin * 60e3;
    this.hour = 12;
    this.at = now;
  }

  baseline() {
    const h = this.hour;
    const night = h >= 22 || h < 6;
    const evening = h >= 19 && h < 22;
    return { energy: night ? 0.2 : evening ? 0.45 : 0.65, joy: 0.6, social: 0.45 };
  }

  setHour(h) { if (typeof h === 'number') this.hour = h; }

  // Exponential decay toward the baseline.
  decay(now) {
    const dt = Math.max(0, now - this.at);
    this.at = now;
    if (!dt) return;
    const k = 1 - Math.pow(0.5, dt / this.halfLifeMs);
    const b = this.baseline();
    for (const key of Object.keys(this.v)) this.v[key] = clamp(this.v[key] + (b[key] - this.v[key]) * k);
  }

  apply(kind, now) {
    this.decay(now);
    const d = MOOD_DELTAS[kind];
    if (!d) return;
    for (const [key, val] of Object.entries(d)) this.v[key] = clamp(this.v[key] + val);
  }

  // Nudge from the mind ("mood hint"): small, bounded.
  nudge(delta, now) {
    this.decay(now);
    for (const key of Object.keys(this.v)) if (typeof delta[key] === 'number') this.v[key] = clamp(this.v[key] + Math.max(-0.1, Math.min(0.1, delta[key])));
  }

  face() {
    const { energy, joy, social } = this.v;
    if (energy < 0.25) return 'sleepy';
    if (joy < 0.3) return 'sad';
    if (joy > 0.8 && social > 0.7) return 'love';
    if (joy > 0.7) return 'happy';
    return 'neutral';
  }

  word() {
    const { energy, joy, social } = this.v;
    const parts = [];
    parts.push(energy < 0.25 ? 'buồn ngủ' : energy < 0.45 ? 'hơi mệt' : energy > 0.75 ? 'tràn năng lượng' : 'khoẻ');
    parts.push(joy < 0.3 ? 'buồn' : joy > 0.7 ? 'vui' : 'bình yên');
    parts.push(social < 0.3 ? 'muốn yên tĩnh' : social > 0.7 ? 'thích trò chuyện' : 'thoải mái');
    return parts.join(', ');
  }

  snapshot() {
    const r = (x) => Math.round(x * 100) / 100;
    return { energy: r(this.v.energy), joy: r(this.v.joy), social: r(this.v.social), word: this.word(), face: this.face() };
  }
}
