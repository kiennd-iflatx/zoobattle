/**
 * Xu Trong Trận on the table: the "Hũ trận" (match jar) by my plate. Every good moment of the match (a beast carried, a fight won, a chain
 * hop, a foe in my trap, a combo, the finishing carry) pops its coins off its spot, they fly into the jar, a "ting" rings (higher with each
 * one in a turn) and the number rolls up. The jar is only a counter: everything is paid ONCE, at the end of the match, and the server's
 * number is the one the result screen says. The counting is the server's own function (shared/duel/moments.ts) over the events the show
 * plays, at the day's share the server told with the match, so the coins that fly are the coins paid. A jar that is full says so and stops.
 * Low quality: numbers and sound only (no flying coins); reduced motion: one coin.
 */
import gameData from '@shared/game-data';
import { momentsOf, momentsFresh, momentPaid } from '@shared/duel/moments';
import { el } from '../../ui/dom.js';
import { pixelIcon } from '../../ui/icons.js';
import { formatBig, formatGain } from '../../ui/big-number.js';
import { t } from '../../i18n.js';
import { planNow } from './v3/mood.js';
import { snd } from './sounds.js';
import './jar.css';
import { nextFrame } from '../frame-hooks.js';

const HINT = 'duel_jar_hint', STEPS = 7, FLY_MS = 620;

/** A number counted up (or down) from `from` to `to` in `ms` by frames: `write(n)`. @returns a stop function */
export function roll(write, from, to, ms = 380) {
  if (from === to || ms <= 0) { write(to); return () => {}; }
  let cancel = null;
  const t0 = performance.now(), step = now => {
    const k = Math.min(1, (now - t0) / ms), e = 1 - (1 - k) * (1 - k);
    write(Math.round((from + (to - from) * e) / 1000) * 1000);
    if (k < 1) cancel = nextFrame(step); else write(to);
  };
  cancel = nextFrame(step);
  return () => { if (cancel) cancel(); };
}

export class Jar {
  constructor(show) { this.show = show; this.reset(); }
  reset() { this.box = null; this.counts = null; this.share = 1; this.shown = 0; this.step = 0; this.full = false; this.skip = null; this.stopRoll = null; this.timers = new Set(); }
  /** A match is dealt (`match`: the server's op 'match'): a jar when this match pays in-match coins (it told its `share`); on a rejoin it resumes from the server's running counts. */
  begin(match) {
    this.free();
    if (!match || match.share === undefined || !match.hunt || match.auto) return;
    this.share = match.share;
    this.counts = { ...momentsFresh(), ...(match.moments || {}) }; // (a rejoin: the server's counts, and only `start` is replayed: nothing counted twice)
    this.skip = match.lesson ? new Set(match.events) : null;      // (the lesson's made table has carries the server does not count either)
    const paid = this.paid();
    this.shown = paid.coins; this.full = paid.full;
    const box = this.box = el('div', 'du-jar'), label = el('b', 'du-jar-label', t('duel.jar')), n = el('b', 'du-jar-n', formatBig(this.shown));
    this.num = n; this.label = label;
    box.append(pixelIcon('coin'), el('span', 'du-jar-col'));
    box.lastChild.append(label, n);
    box.title = t('duel.jarHint');
    box.setAttribute('aria-label', t('duel.jarLabel', { coins: formatBig(this.shown) }));
    if (this.share < 1) box.append(el('i', 'du-jar-share', t('duel.jarShare', { pct: Math.round(this.share * 100) })));
    if (this.full) this.setFull();
    const plate = this.show.hud.plates && this.show.hud.plates[0];
    if (plate && plate.name && plate.name.parentElement) { box.classList.add('in-plate'); plate.el.classList.add('has-jar'); plate.name.parentElement.append(box); } // (inside my name bar's right end: never over the Hết lượt button)
    else this.show.hud.root.append(box);
  }
  paid() { return momentPaid(this.counts, gameData.rewards.duel.moments, this.share); }
  setFull() { this.full = true; this.label.textContent = t('duel.jarFull'); this.box.classList.add('full'); }
  /** A new turn: the ting starts low again. */
  turn() { this.step = 0; }
  /** An event's clip has played: its moments, if it has any, are counted here exactly as the server counts them. @param {object} ev */
  moment(ev) {
    if (!this.counts || this.show.dead) return;
    if (this.skip && this.skip.has(ev)) return;
    const found = momentsOf(ev, 0);
    if (!found.length) return;
    if (this.full) return; // (nothing more flies once the jar is full: the counts stop with it, as the server's cap does)
    for (const [k, n] of found) this.counts[k] += n;
    const was = this.shown, paid = this.paid(), gain = paid.coins - was;
    this.shown = paid.coins;
    if (gain > 0) this.fly(ev, gain, was, paid.coins);
    if (paid.full) this.later(() => this.setFull(), gain > 0 ? FLY_MS : 0);
  }
  /** The spot a moment pops from: its card's place on the board, else a little above the middle of the table. @returns {{ x: number, y: number }} */
  spot(ev) {
    const { stage, table, hud } = this.show, w = hud.w || hud.root.clientWidth, h = hud.root.clientHeight;
    const cell = ev.e === 'carry' ? [1 - ev.side, ev.slot] : ev.e === 'trap' ? [ev.side, ev.slot] : ev.e === 'chain' && ev.hops && ev.hops[0] ? [ev.hops[0].side, ev.hops[0].slot] : ev.e === 'combo' && ev.slots ? [ev.side, ev.slots[0]] : null;
    if (cell && cell[1] >= 0 && stage.now === 'board') {
      const at = table.slot(cell[0], cell[1]), p = stage.toScreen(at.x, 0.2, at.z, {});
      if (p.x > 0 && p.x < w && p.y > 0 && p.y < h) return { x: p.x, y: p.y };
    }
    return { x: w / 2 + (Math.random() - 0.5) * 60, y: h * 0.42 };
  }
  fly(ev, gain, from, to) {
    const { hud } = this.show, plan = planNow(), at = this.spot(ev), step = Math.min(this.step++, STEPS - 1);
    hud.pop(at.x, at.y, formatGain(gain), 'mini jar');
    if (plan.fx <= 0 || !this.box) { this.land(gain, from, to, step, 0); return; } // (Low: the number and the sound)
    const r = this.box.getBoundingClientRect(), o = hud.root.getBoundingClientRect(), tx = r.left - o.left + 16, ty = r.top - o.top + r.height / 2;
    const coins = plan.confetti >= 1 && gain >= 5000 ? 3 : plan.confetti > 0 && gain >= 3000 ? 2 : 1;
    for (let i = 0; i < coins; i++) {
      const c = pixelIcon('coin');
      c.classList.add('du-coin', 'du-jarcoin');
      hud.floor.append(c);
      const dx = (i - (coins - 1) / 2) * 16;
      c.animate([{ transform: `translate(${at.x + dx}px,${at.y}px) scale(.5)`, opacity: 1 }, { transform: `translate(${at.x + dx}px,${at.y - 40}px) scale(1.25)`, opacity: 1, offset: 0.3 }, { transform: `translate(${tx}px,${ty}px) scale(.7)`, opacity: 1, offset: 0.97 }, { transform: `translate(${tx}px,${ty}px) scale(.4)`, opacity: 0 }], { duration: FLY_MS, delay: i * 70, fill: 'backwards', easing: 'cubic-bezier(.45,0,.55,1)' }).finished.then(() => c.remove(), () => c.remove());
    }
    this.land(gain, from, to, step, FLY_MS + (coins - 1) * 70 - 60);
  }
  /** The coins arrive: the number rolls up, the jar bumps, the ting. */
  land(gain, from, to, step, ms) {
    this.later(() => {
      if (!this.box) return;
      if (this.stopRoll) this.stopRoll();
      this.stopRoll = roll(n => { if (this.num) this.num.textContent = formatBig(n); }, from, to);
      this.box.setAttribute('aria-label', t('duel.jarLabel', { coins: formatBig(to) }));
      if (planNow().fx > 0) this.box.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.18)' }, { transform: 'scale(1)' }], { duration: 220, easing: 'ease-out' });
      snd('duel_ting', { step });
      this.hint();
    }, ms);
  }
  /** The very first time: the jar's label says for a moment that it pays at the end (in the jar's own place: it covers no card, no button). */
  hint() {
    let seen = false;
    try { seen = !!localStorage.getItem(HINT); localStorage.setItem(HINT, '1'); } catch { /* private mode: it shows each time */ }
    if (seen || !this.box) return;
    this.box.classList.add('hint');
    this.label.textContent = t('duel.jarHint');
    this.later(() => { if (!this.box) return; this.box.classList.remove('hint'); this.label.textContent = t(this.full ? 'duel.jarFull' : 'duel.jar'); }, 4200);
  }
  later(fn, ms) {
    if (ms <= 0) { fn(); return; }
    const id = setTimeout(() => { this.timers.delete(id); fn(); }, ms);
    this.timers.add(id);
  }
  free() {
    for (const id of this.timers) clearTimeout(id);
    if (this.stopRoll) this.stopRoll();
    if (this.box) this.box.remove();
    const plate = this.show && this.show.hud && this.show.hud.plates && this.show.hud.plates[0];
    if (plate) plate.el.classList.remove('has-jar');
    this.reset();
  }
}
