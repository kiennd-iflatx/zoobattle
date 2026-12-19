/**
 * The lesson on the screen: one line, the rest of the table dimmed, a hand that makes the gesture itself. What to do comes
 * from lesson-steps.js; the moves go through the player's own hand (play.js) like any match's, which is only told what may
 * be done now. Away with it: the match goes on as an ordinary one.
 */
import './lesson.css';
import { el, btn } from '../../ui/dom.js';
import { t } from '../../i18n.js';
import { lessonStep } from './lesson-steps.js';

const SETTLE_MS = 230; // the cards have moved to their places
const SVG = 'http://www.w3.org/2000/svg';
const HAND = '<svg viewBox="0 0 24 28" aria-hidden="true"><path d="M8 14V4.2a2.3 2.3 0 0 1 4.6 0V11l6 1.5a2.8 2.8 0 0 1 2.1 3.1l-.9 6.3a4 4 0 0 1-4 3.5h-4.6a4 4 0 0 1-3.2-1.6L3 17.8c-.9-1.4.7-3.3 2.3-2.4L8 17z" fill="#ffe2bd" stroke="#4a3320" stroke-width="2" stroke-linejoin="round"/></svg>';
const svg = (tag, a) => { const e = document.createElementNS(SVG, tag); for (const k of Object.keys(a)) e.setAttribute(k, a[k]); return e; };
const middle = pts => [pts.reduce((s, p) => s + p[0], 0) / pts.length, pts.reduce((s, p) => s + p[1], 0) / pts.length];

export class Lesson {
  /** @param show player.js Show @param play play.js Play @param {() => void} skip "Bỏ qua" */
  constructor(show, play, skip) {
    this.show = show; this.play = play; this.step = null; this.all = null; this.given = null;
    const root = this.root = el('div', 'ls');
    this.dim = svg('svg', { class: 'ls-dim' });
    this.mask = svg('mask', { id: 'ls-mask', maskUnits: 'userSpaceOnUse', x: 0, y: 0, width: 4000, height: 4000 });
    this.dim.append(this.mask, svg('rect', { width: 4000, height: 4000, fill: 'rgba(30,14,4,.58)', mask: 'url(#ls-mask)' }));
    this.hand = el('div', 'ls-hand');
    this.hand.innerHTML = HAND;
    this.line = el('div', 'ls-line');
    this.more = el('span', 'ls-more', '▼');
    this.words = el('b');
    this.line.append(this.words, this.more);
    this.skip = btn(t('duel.skip'), skip, 'ls-skip');
    root.append(this.dim, this.line, this.hand);
    show.hud.root.append(root, this.skip);
    show.hud.root.classList.add('lesson');
    root.addEventListener('pointerdown', e => e.preventDefault());
    play.onDress = () => this.place();
    show.onClip = ev => this.hear(ev);
    show.onIdle = () => this.next();
    this.quiet();
    if (play.on) this.next();
  }
  /** What happens on the table: the words of the moment are the screen's own (cut-ins, the chain); the lesson only goes quiet. */
  hear() { this.quiet(); }
  /** The player's hand again: what is there to do. */
  next() {
    const { play } = this;
    if (play.legal !== this.given) this.all = play.legal;
    this.step = this.show.dead ? null : lessonStep({ view: play.view, legal: this.all, goal: this.show.hud.plates[0].carried.children.length });
    const s = this.step;
    play.legal = this.given = (s && s.acts) || this.all;
    play.ready();
  }
  /** `z`: how near on the table (0 = between the two rows). */
  say(id, z = 0) {
    if (id === 'summon') { this.line.hidden = true; return; } // (the lit call button and the hand say it: no bubble that repeats its label)
    this.words.textContent = t(`duel.lesson_${id}`, { n: this.show.hud.plates[0].carried.children.length });
    const p = this.show.stage.toScreen(0, 0, z, {});
    this.line.style.top = `${Math.round(p.y)}px`;
    this.line.hidden = false;
  }
  quiet() {
    clearTimeout(this.late);
    this.root.classList.remove('look', 'on');
    this.line.hidden = true;
    this.hand.hidden = true;
  }
  /** Where an element of the screen is: its four corners, px, a little grown. */
  box(e, pad = 8) {
    const r = e.getBoundingClientRect(), o = this.root.getBoundingClientRect(), x = r.left - o.left, y = r.top - o.top;
    return [[x - pad, y - pad], [x + r.width + pad, y - pad], [x + r.width + pad, y + r.height + pad], [x - pad, y + r.height + pad]];
  }
  /** What stays lit, and the hand's way (from, to). */
  spots() {
    const { play, show, step } = this, hand = show.handsOf[0];
    if (step.id === 'end') return { lit: [this.box(play.end)], to: middle(this.box(play.end)) };
    if (step.id === 'summon') { const b = document.querySelector('.gl-call'); return b && !b.hidden ? { lit: [this.box(b, 10)], to: middle(this.box(b)) } : null; }
    const picked = play.pick, near = (pts, at) => pts.slice().sort((a, b) => Math.hypot(middle(a)[0] - at[0], middle(a)[1] - at[1]) - Math.hypot(middle(b)[0] - at[0], middle(b)[1] - at[1]))[0];
    if (step.id === 'drum') {
      const cards = hand.filter(c => step.acts.some(a => a.uid === c.uid)).map(c => play.ofObject(c)), to = [...new Set(step.acts.map(a => a.slot))].map(s => play.corners(0, s, 1.05));
      if (!cards.length || !to.length) return null;
      return picked ? { lit: [play.ofObject(picked.c), ...to], to: middle(to[0]) } : { lit: [...cards, ...to], from: middle(cards[0]), to: middle(to[0]) };
    }
    const from = [...new Set(step.acts.map(a => a.from))].map(s => play.corners(0, s, 1.08)), to = [...new Set(step.acts.map(a => a.to))].map(s => play.corners(1, s, 1.05));
    return { lit: [...from, ...to], from: picked ? null : middle(from[0]), to: middle(near(to, middle(from[0]))) };
  }
  /** Shows the step where things are now (again once they have moved there). */
  place(again = true) {
    clearTimeout(this.late);
    const { step, play } = this, on = !!step && play.on, at = on ? this.spots() : null;
    this.root.classList.toggle('on', !!at);
    this.hand.hidden = !at;
    if (!on) { this.quiet(); return; }
    this.say(step.id);
    this.more.hidden = true;
    if (!at) { if (again || step.id === 'summon') this.late = setTimeout(() => this.place(false), SETTLE_MS * 2); return; } // (the call button comes a moment after the table is still)
    this.mask.replaceChildren(svg('rect', { width: 4000, height: 4000, fill: '#fff' }), ...at.lit.map(pts => svg('polygon', { points: pts.map(p => p.map(Math.round).join()).join(' '), fill: '#000', stroke: '#000', 'stroke-width': 10, 'stroke-linejoin': 'round' })));
    const st = this.hand.style, from = at.from || at.to, px = v => `${Math.round(v)}px`;
    const way = [px(from[0]), px(from[1]), px(at.to[0]), px(at.to[1])].join();
    if (way !== this.way) { this.way = way; st.setProperty('--x0', px(from[0])); st.setProperty('--y0', px(from[1])); st.setProperty('--x1', px(at.to[0])); st.setProperty('--y1', px(at.to[1])); }
    this.hand.classList.toggle('drag', !!at.from);
    this.hand.classList.toggle('above', at.to[1] > this.show.stage.size.h - 90);
    if (again) this.late = setTimeout(() => this.place(false), SETTLE_MS);
  }
  free() {
    this.gone = true;
    clearTimeout(this.late);
    if (this.play.onDress) this.play.onDress = null;
    this.show.onClip = null;
    this.show.hud.root.classList.remove('lesson');
    this.root.remove(); this.skip.remove();
  }
}
