/**
 * Playing by hand: what a finger does on the table. The server's `legal` list drives all of it (which cards stand out,
 * where the one picked up may go); no rule of the game is known here. Tap a card and tap where it goes, or drag it there;
 * a long press shows a card big. While the events of a move play a card of the hand can still be looked at, and one picked
 * beforehand (it stands up, and is the one picked as my turn comes); a tap anywhere else hurries them, as ever.
 */
import './play.css';
import { CW, CH } from './cards.js';
import { E } from './clock.js';
import { snd } from './sounds.js';
import { clawIcon } from './pics.js';
import { Glow } from './glow.js';
import { Preview } from './v3/preview.js';
import { vibe } from './v3/vibe.js';
import './v3/sounds.js';
import { pixelIcon } from '../../ui/icons.js';
import gameData from '@shared/game-data';
import { el, btn } from '../../ui/dom.js';
import { t } from '../../i18n.js';

/** A card held up: a little back and to the side, as a hand holds it. */
const TILT = { pitch: 0.12, roll: 0.06 };
const LONG_MS = 400, DRAG_PX = 12, FINGER = 46;
const SURE_MS = 3000, HURRY_MS = 5000, BOB_MS = 2200; // the hunts left: how long the end button asks, when it asks no more, how often a hunter hops
const SVG = 'http://www.w3.org/2000/svg';
const _a = {};
const inside = (pts, x, y) => { let on = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [ax, ay] = pts[i], [bx, by] = pts[j]; if ((ay > y) !== (by > y) && x < (bx - ax) * (y - ay) / (by - ay) + ax) on = !on; } return on; };
const middle = pts => [pts.reduce((s, p) => s + p[0], 0) / pts.length, pts.reduce((s, p) => s + p[1], 0) / pts.length];

export class Play {
  /** @param {import('./player.js').Show} show @param {(action: object) => void} send @param {(card: object | null) => void} look a card is to be seen big (null: no more) */
  constructor(show, send, look) {
    this.show = show; this.send = send; this.look = look;
    this.legal = []; this.on = false; this.pick = null; this.press = null;
    this.onDress = null; // what is drawn over the table follows the cards (lesson.js, nudge.js)
    const L = this.layer = el('div', 'dp');
    this.marks = document.createElementNS(SVG, 'svg');
    this.marks.setAttribute('class', 'dp-marks');
    this.faces = el('div', 'dp-faces');
    this.faces.hidden = true;
    this.tags = el('div', 'dp-tags');
    this.until = 0; // when the server ends my turn by itself (performance.now; 0: never)
    this.end = btn('', () => this.endTurn(), 'dp-end');
    this.endWord = el('span', '', t('duel.endTurn'));
    this.left = el('span', 'dp-left'); this.leftN = el('b');
    this.left.append(pixelIcon('paw'), this.leftN);
    this.end.append(this.endWord, this.left);
    this.end.hidden = true;
    this.hatch = btn('', () => this.act({ do: 'hatch' }), 'dp-hatch'); // (card rules v3: 3 eggs for a card, once a turn: small, over my plate)
    this.hatch.append(el('b', '', t('duel.hatch')), el('i', '', t('duel.hatchHint', { n: gameData.duel.hatch.eggs })));
    this.hatch.hidden = true;
    L.append(this.marks, this.tags);
    show.hud.area.after(L); // (under the plates and the buttons)
    show.hud.root.append(this.end, this.faces, this.hatch);
    this.glow = new Glow(this); // (the combos)
    this.preview = new Preview(L, (side, slot) => this.corners(side, slot, 1)); // (card rules v3: what a hunt would come to)
    L.addEventListener('pointerdown', e => this.down(e));
    L.addEventListener('pointermove', e => this.move(e));
    L.addEventListener('pointerup', e => this.up(e));
    L.addEventListener('pointercancel', e => { if (this.press && this.press.id === e.pointerId) this.drop(); });
    L.addEventListener('lostpointercapture', e => { if (this.press && this.press.id === e.pointerId) this.drop(); }); // (after a pointerup the press is gone already)
    show.onIdle = () => this.ready();
    show.onArrange = () => this.rearrange();
  }
  /** The screen turned: a drag is cancelled (its card goes back), then all is dressed where things now lie. */
  rearrange() {
    const p = this.press, { show } = this;
    if (p) {
      clearTimeout(p.timer); this.press = null;
      if (p.drag && p.moves && this.pick) {
        const { c, slot } = this.pick;
        c.run = (c.run || 0) + 1;
        if (slot !== undefined) Object.assign(c.p, this.restOf(slot));
        this.pick = null;
      }
    }
    if (this.on) this.dress(0); else if (this.onDress) this.onDress();
  }
  /** What the server says may be done now. */
  set(view, legal) { this.view = view; this.legal = legal || []; }
  /** The temporary ×N of the units in the view onto the faces: only when the show is still, so what rests on the table always matches the view (the events repaint cards while they play). */
  boosts() {
    const view = this.view;
    for (const side of [0, 1]) (view ? view.players[side].slots : []).forEach((u, slot) => {
      const c = this.show.board[side][slot], now = u && !u.hid && u.boost > 1 ? u.boost : 0;
      if (c && c.known && (c.card.boost > 1 ? c.card.boost : 0) !== now) c.set({ ...c.card, boost: now || undefined });
    });
  }
  ready() {
    this.boosts();
    const v = this.view;
    if (v && !v.mine && !v.over && this.show.hud.foeUntil) this.show.hud.theirs(); // (a person plays the other side: their line runs again)
    if (!v || !v.mine || v.over || !this.legal.length || this.show.dead) return;
    const hand = this.show.handsOf[0], pre = hand.find(c => c.raised);
    for (const c of hand) c.raised = false;
    this.on = true; this.pick = null;
    this.show.hud.mine();
    this.layer.classList.add('on'); this.layer.classList.remove('wait');
    this.dress();
    if (pre && this.ofCard(pre.uid).length) this.choose({ c: pre, uid: pre.uid });
    clearInterval(this.bobs);
    this.bobs = setInterval(() => { if (this.on && !this.pick && !this.press) this.hop(); }, BOB_MS);
  }
  /** Nothing can be picked any more (a move is on its way, the turn is over). */
  off() {
    this.look(null); this.drop();
    this.on = false; this.pick = null;
    this.layer.classList.remove('on');
    this.layer.classList.toggle('wait', !!this.view && !this.view.over);
    this.end.hidden = this.faces.hidden = this.hatch.hidden = true;
    this.marks.replaceChildren(); this.tags.replaceChildren(); this.glow.clear(); this.preview.clear();
    clearInterval(this.bobs); this.calm();
    for (const c of this.show.handsOf[0]) { this.dim(c, false); c.rim(null); }
    for (const c of this.show.board[0]) if (c) c.rim(null);
    if (this.onDress) this.onDress();
  }
  act(action) {
    if (!this.on) return;
    const p = this.pick, held = p && p.uid !== undefined && action.uid === p.uid ? p.c : null; // (the card played or used: it stays where the finger left it, the rest close up)
    if (held && action.do === 'play') held.move(this.show.clock, { ...this.show.table.slot(0, action.slot), pitch: -Math.PI / 2, flip: action.up === false ? Math.PI : 0, roll: 0, s: 1.14 }, 140, { ease: E.out });
    this.off();
    this.show.layHands(200, held);
    this.send(action);
  }
  free() { this.onDress = null; this.off(); this.glow.free(); this.preview.free(); this.hatch.remove(); this.layer.remove(); this.end.remove(); this.faces.remove(); this.show.onIdle = this.show.onArrange = null; }

  /* ── What may be done ───────────────────────────────── */
  ofCard(uid) { return this.legal.filter(a => a.uid === uid); }
  ofSlot(slot) { return this.legal.filter(a => (a.do === 'hunt' && a.from === slot) || (a.do === 'turnup' && a.slot === slot)); }
  /** Where the picked one may go: [{ side, slot, act }]. */
  targets() {
    const p = this.pick;
    if (!p) return [];
    if (p.slot !== undefined) return this.ofSlot(p.slot).filter(a => a.do === 'hunt').flatMap(act => (act.to >= 0 ? [{ side: 1, slot: act.to, act }] : this.show.board[1].length ? this.slots(1).map(slot => ({ side: 1, slot, act })) : []));
    const acts = this.ofCard(p.uid), both = acts.some(a => a.up === true) && acts.some(a => a.up === false);
    return acts.filter(a => !both || a.up === p.up).flatMap(act => (act.do === 'use' ? act.slot < 0 ? this.slots() : [act.slot] : [act.slot]).map(slot => ({ side: act.do === 'use' ? act.side : 0, slot, act }))); // (slot -1: the foe itself, anywhere on its side)
  }
  slots() { return Array.from({ length: this.show.table.slots }, (_, i) => i); }

  /* ── Where things are on the screen ─────────────────── */
  corners(side, slot, k = 1) {
    const at = this.show.table.slot(side, slot), S = this.show.stage, s = (at.s || 1) * k;
    return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, z]) => { const p = S.toScreen(at.x + x * CW / 2 * s, at.y, at.z + z * CH / 2 * s, _a); return [p.x, p.y]; });
  }
  ofObject(c) {
    const S = this.show.stage, p = c.p, w = CW * p.s / 2, h = CH * p.s / 2, sin = Math.sin(p.pitch), cos = Math.cos(p.pitch);
    return [[-w, h], [w, h], [w, -h], [-w, -h]].map(([x, y]) => { const q = S.toScreen(p.x + x, p.y + y * cos, p.z + y * sin, _a); return [q.x, q.y]; });
  }
  hit(x, y) {
    const hand = this.show.handsOf[0];
    for (let i = hand.length - 1; i >= 0; i--) if (inside(this.ofObject(hand[i]), x, y)) return { c: hand[i], uid: hand[i].uid };
    for (const side of [0, 1]) for (const slot of this.slots()) if (this.show.board[side][slot] && inside(this.corners(side, slot, 1.1), x, y)) return { c: this.show.board[side][slot], side, slot };
    return null;
  }
  targetAt(x, y) {
    let best = null, d = Infinity;
    for (const g of this.targets()) {
      const pts = this.corners(g.side, g.slot, 1.15), [mx, my] = middle(pts), far = Math.hypot(mx - x, my - y);
      if ((inside(pts, x, y) || far < FINGER) && far < d) { best = g; d = far; }
    }
    return best;
  }
  /** A card held up to the eye, its middle at a spot of the screen, `px` wide. */
  held(x, y, px, flip = 0) {
    const S = this.show.stage, v = S.views.board, depth = v.d * 0.5, p = S.fromScreen('board', x, y, depth);
    return { x: p.x, y: p.y, z: p.z, pitch: -v.pitch, flip, roll: 0, s: px * S.perPx(depth) };
  }

  /* ── How it looks ───────────────────────────────────── */
  dim(c, dark) { if (c.texture) c.g.material.color.setScalar(dark ? 0.5 : 1); }
  wake(ms = 400) { this.show.stage.awake = performance.now() + ms; } // (a still table is drawn a few times a second only)
  /** My hand in its place, what can be played a little higher, what cannot dark. */
  dress(ms = 170) {
    const { show } = this, hand = show.handsOf[0], y = show.handY, p = this.pick;
    hand.forEach((c, i) => {
      const can = this.ofCard(c.uid).length > 0;
      this.dim(c, !can);
      c.rim(p && p.c === c ? 'sel' : can ? 'can' : null); // (its own light: it goes wherever the card goes)
      if (p && p.c === c) { this.lift(c, ms); return; }
      show.handY = y - (can ? show.handW * 0.14 : 0);
      const to = show.handPlace(0, i, hand.length);
      show.handY = y;
      if (ms) c.move(show.clock, to, ms); else { c.run = (c.run || 0) + 1; Object.assign(c.p, to); }
    });
    for (const s of this.slots()) { const c = show.board[0][s]; if (c) c.move(show.clock, this.restOf(s, p && p.c === c), 120); } // (a card dropped nowhere goes home: all of its pose, not only where it stood)
    this.wake();
    this.mark();
    this.sides();
    this.endLook();
    this.hatchBtn();
    if (this.onDress) this.onDress();
  }
  /** How my card on the table lies in its slot, the whole pose (a drag changes its size, its tilt and its face as well as its place). */
  restOf(slot, up = false) { const at = this.show.table.slot(0, slot); return { ...at, s: 1, roll: 0, pitch: -Math.PI / 2, flip: this.faceOf(slot), y: at.y + (up ? 0.22 : 0) }; }
  lift(c, ms = 140) {
    const { show } = this, i = show.handsOf[0].indexOf(c), at = show.handPlace(0, i, show.handsOf[0].length), s = show.stage.toScreen(at.x, at.y, at.z, {}), px = show.handW * 1.2;
    const x = Math.max(px * 0.62, Math.min(show.stage.size.w - px * 0.62, s.x)), y = s.y - show.handW * 0.24;
    const to = this.held(x, y, px, this.pick.up === false && this.pick.two ? Math.PI : 0);
    c.move(show.clock, { ...to, pitch: to.pitch + TILT.pitch, roll: TILT.roll }, ms, { ease: E.out }); // (lifted, tilted a little, as a hand holds a card)
  }
  /** Rush hatch: its button stands over my plate while the rule lets me (legal says so) and nothing is picked. */
  hatchBtn() {
    const can = this.on && !this.pick && this.legal.some(a => a.do === 'hatch'), hud = this.show.hud;
    this.hatch.hidden = !can;
    if (!can) return;
    const r = hud.plates[0].el.getBoundingClientRect(), o = hud.root.getBoundingClientRect();
    this.hatch.style.left = `${Math.round(r.left - o.left + 4)}px`; this.hatch.style.bottom = `${Math.round(o.bottom - r.top + 8)}px`;
  }
  mark() {
    this.tag();
    this.glow.draw();
    this.pv();
    const g = this.pick ? this.targets() : [], list = [];
    for (const s of this.slots()) { const c = this.show.board[0][s]; if (c) c.rim(this.pick ? (this.pick.slot === s && this.pick.side === 0 ? 'sel' : null) : this.mayHunt(s) ? 'can' : null); } // (my beasts' own light: it hops with them)
    if (this.pick) for (const x of g) list.push([x.side, x.slot, 'go']); // (where it may go: the places, which stand still)
    this.marks.replaceChildren(...list.map(([side, slot, cls]) => {
      const e = document.createElementNS(SVG, 'polygon');
      e.setAttribute('points', this.corners(side, slot, 1.03).map(p => p.map(v => v.toFixed(1)).join()).join(' '));
      e.setAttribute('class', cls);
      return e;
    }));
  }
  /** A hunter of mine is picked: a small panel by each foe card it may hunt says what it would come to. */
  pv() {
    const p = this.pick;
    if (!p || p.slot === undefined || !this.view) { this.preview.clear(); return; }
    this.preview.draw(this.view, { side: 0, slot: p.slot }, this.targets().filter(g => g.side === 1), 88 * this.show.hud.lay.u);
  }
  /** My beasts that may hunt: a claw over each; one just laid, or resting: it sleeps. */
  tag() {
    const V = this.view, list = [];
    for (const s of this.slots()) {
      const u = V && V.players[0].slots[s];
      if (!u || u.kind !== 'beast') continue;
      const hunts = this.mayHunt(s), sleeps = !hunts && (u.dazed > 0 || u.rest > 0 || V.turn - u.since < gameData.duel.hunt.wait);
      if (!hunts && !sleeps) continue;
      const pts = this.corners(0, s), e = el('span', hunts ? 'dp-tag' : 'dp-tag zzz');
      if (hunts) e.append(clawIcon()); else e.textContent = 'z z z';
      e.style.left = `${Math.round((pts[0][0] + pts[1][0]) / 2)}px`; e.style.top = `${Math.round((pts[0][1] + pts[1][1]) / 2)}px`;
      list.push(e);
    }
    this.tags.replaceChildren(...list);
  }
  mayHunt(slot) { return this.legal.some(a => a.do === 'hunt' && a.from === slot); }
  hunters() { return this.slots().filter(s => this.mayHunt(s) && this.show.board[0][s]); }
  /** Those that may hunt hop in their places. */
  hop(high = 0.14) {
    for (const s of this.hunters()) {
      const c = this.show.board[0][s], k = this.show.clock, y = this.show.table.slot(0, s).y;
      c.move(k, { y: y + high }, 130, { ease: E.out }).then(() => { if (!this.pick || this.pick.c !== c) c.move(k, { y }, 150, { ease: E.in }); });
    }
    this.wake();
  }

  /* ── The end of the turn ────────────────────────────── */
  /** Dull while a hunt is left (how many: on it), plain with cards left to play, green when nothing is. */
  endLook() {
    const hunts = this.hunters().length > 0, cards = this.legal.some(a => a.do === 'play' || a.do === 'use'), c = this.end.classList;
    c.toggle('dull', hunts); c.toggle('now', !hunts && !cards);
    this.left.hidden = !hunts;
    this.leftN.textContent = Math.max(1, gameData.duel.hunt.perTurn - (this.view ? this.view.hunts : 0));
  }
  /** Pressed: with a hunt left it asks once, on itself (the turn's last seconds: it does not). */
  endTurn() {
    if (!this.on) return;
    const hurry = this.until > 0 && this.until - performance.now() < HURRY_MS;
    if (this.sure || hurry || !this.hunters().length) { this.act({ do: 'end' }); return; }
    this.pick = null; this.dress();
    this.sure = setTimeout(() => this.calm(), SURE_MS);
    this.end.classList.add('sure');
    this.endWord.textContent = t('duel.endSure');
    this.hop(0.5);
    snd('boing');
  }
  calm() { clearTimeout(this.sure); this.sure = 0; this.end.classList.remove('sure'); this.endWord.textContent = t('duel.endTurn'); }

  /** Two pictures by the hand, in the end button's corner: face up, face down (or, for a card on the table, turn it up). */
  sides() {
    const p = this.pick, box = this.faces;
    box.replaceChildren();
    if (!p) { box.hidden = true; this.end.hidden = false; return; }
    const one = (up, on, fn) => {
      const b = btn('', fn, `dp-side${on ? ' on' : ''}`), k = document.createElement('canvas'), src = p.c.canvas;
      k.width = 64; k.height = 87;
      if (src) k.getContext('2d').drawImage(src, up ? 0 : src.width / 2, 0, src.width / 2, src.height, 0, 0, 64, 87);
      b.append(k);
      b.setAttribute('aria-label', t(up ? 'duel.faceUp' : 'duel.faceDown')); b.title = t(up ? 'duel.faceUp' : 'duel.faceDown');
      box.append(b);
    };
    if (p.two) for (const up of [true, false]) one(up, p.up === up, () => { if (this.pick !== p) return; p.up = up; snd('duel_flip'); this.dress(); });
    else if (p.slot !== undefined) { const turn = this.ofSlot(p.slot).find(a => a.do === 'turnup'); if (turn) one(true, false, () => this.act(turn)); }
    box.hidden = !box.children.length;
    this.end.hidden = !box.hidden;
  }

  /* ── Picking ────────────────────────────────────────── */
  choose(h) {
    if (h.uid !== undefined) {
      const acts = this.ofCard(h.uid), two = acts.some(a => a.up === true) && acts.some(a => a.up === false);
      this.pick = { c: h.c, uid: h.uid, two, up: two ? true : undefined };
    } else this.pick = { c: h.c, side: h.side, slot: h.slot };
    snd('duel_lift'); vibe('pick');
    this.dress();
  }
  /** (not my turn yet) This one, as soon as it is. */
  ahead(c) {
    const was = c.raised, { show } = this;
    for (const x of show.handsOf[0]) x.raised = false;
    c.raised = !was;
    snd('duel_draw');
    show.layHands(140);
  }
  cancel() { if (!this.pick) return; this.pick = null; this.dress(); }
  can(h) { return !!h && (h.uid !== undefined ? this.ofCard(h.uid).length > 0 : h.side === 0 && this.ofSlot(h.slot).length > 0); }
  /** Not now: it shakes its head (too dear: the eggs jump). */
  no(h) {
    const { c } = h, r = c.p.roll, k = this.show.clock;
    c.move(k, { roll: r + 0.08 }, 60).then(() => c.move(k, { roll: r - 0.08 }, 80)).then(() => c.move(k, { roll: r }, 60));
    this.wake();
    if (h.uid !== undefined && this.view && c.card && c.card.eggs > this.view.players[0].eggs) this.show.hud.plates[0].eggs.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.5) rotate(-6deg)' }, { transform: 'scale(1)' }], { duration: 320 });
  }
  tap(h, x, y) {
    const bubble = !this.pick && !(h && this.can(h)) ? this.glow.tagAt(x, y, true) : null; // (the bubble on an empty slot, nothing picked and nothing there to play)
    if (bubble) { this.glow.explain(bubble); return; }
    if (this.pick) {
      const g = this.targetAt(x, y);
      if (g) { this.act(g.act); return; }
      if (!h || h.c === this.pick.c) { this.cancel(); return; }
    }
    if (this.can(h)) this.choose(h);
    else if (this.pick) this.cancel();
    else if (h && (h.uid !== undefined || h.side === 0)) { this.no(h); if (h.side === 0 && h.c.known && this.faceDown(h)) this.look(this.seen(h)); } // (a card of mine that does nothing now, laid face down: a tap shows me what it is)
  }
  /** A card on the table as the view has it (its `up`), for the big view. */
  seen(h) { const u = h.slot !== undefined && this.view && this.view.players[h.side].slots[h.slot]; return u && u.up === false ? { ...h.c.card, up: false } : h.c.card; }
  faceDown(h) { return this.seen(h).up === false; }
  down(e) {
    if (e.target.closest('button')) return;
    if (this.press) { if (this.layer.hasPointerCapture(this.press.id) && this.press.id !== e.pointerId) return; this.drop(); } // (a second finger waits; a press whose finger is gone is dropped)
    e.preventDefault();
    const r = this.layer.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, h = this.hit(x, y);
    if (!this.on && !(h && h.uid !== undefined)) { if (h && h.side === 0 && h.c.known && this.faceDown(h)) this.look(this.seen(h)); else this.show.hud.tap(); return; } // (not my turn: my face-down card, tapped, shows what it is)
    this.press = { id: e.pointerId, x, y, h, left: r.left, top: r.top };
    try { this.layer.setPointerCapture(e.pointerId); } catch { /* gone already */ }
    const bubble = this.on && !this.pick ? this.glow.tagAt(x, y) : null; // (the "1 more!" bubble held: what the combo is; a plain tap still goes to the card or the slot under it)
    if (bubble) this.press.timer = setTimeout(() => { if (this.press) { this.press.long = true; this.glow.explain(bubble); } }, LONG_MS);
    else if (h && h.c.known) this.press.timer = setTimeout(() => { if (this.press) { this.press.long = true; this.look(this.seen(h), true); } }, LONG_MS);
  }
  move(e) {
    const p = this.press;
    if (!p || p.id !== e.pointerId || p.long || !this.on) return;
    const x = e.clientX - p.left, y = e.clientY - p.top;
    if (!p.drag) {
      if (Math.hypot(x - p.x, y - p.y) < DRAG_PX) return;
      clearTimeout(p.timer);
      p.drag = true;
      p.moves = this.can(p.h) && (p.h.uid !== undefined || this.ofSlot(p.h.slot).some(a => a.do === 'hunt'));
      if (p.moves && (!this.pick || this.pick.c !== p.h.c)) this.choose(p.h);
    }
    if (!p.moves || !this.pick) return;
    const c = this.pick.c, to = this.held(x, y - 24, this.show.handW * (this.pick.uid !== undefined ? 1.05 : 0.8), this.pick.two && !this.pick.up ? Math.PI : 0);
    c.run = (c.run || 0) + 1;
    Object.assign(c.p, to, { pitch: to.pitch + TILT.pitch, roll: Math.max(-0.22, Math.min(0.22, (x - p.x) / this.show.stage.size.w * 0.9)) }); // (it leans into the drag)
    this.preview.hot(this.targetAt(x, y));
    this.wake();
  }
  up(e) {
    const p = this.press;
    if (!p || p.id !== e.pointerId) return;
    clearTimeout(p.timer);
    this.press = null;
    if (p.long) return;
    if (!this.on) { this.ahead(p.h.c); return; }
    const x = e.clientX - p.left, y = e.clientY - p.top;
    if (!p.drag) { this.tap(p.h, x, y); return; }
    if (!p.moves || !this.pick) return;
    const g = this.targetAt(x, y), c = this.pick.c, slot = this.pick.slot;
    if (g && slot !== undefined) c.move(this.show.clock, this.restOf(slot), 120); // (the hunter steps back to its place, the hunt is shown from there)
    if (g) this.act(g.act); else this.cancel();
  }
  /** How my card on the table lies: 0 face up, π face down. */
  faceOf(slot) { const u = this.view && this.view.players[0].slots[slot]; return u && u.up ? 0 : Math.PI; }
  /** The finger is gone for good (cancelled, lost, a turn over): what it held goes home, exactly, and the table is dressed again. */
  drop() {
    const p = this.press;
    if (p) clearTimeout(p.timer);
    this.press = null;
    if (p && p.drag && p.moves && this.pick) { this.pick = null; this.look(null); if (this.on) this.dress(); else this.home(p.h); }
  }
  /** (not my turn any more) A card the finger held lies where it belongs. */
  home(h) {
    const { show } = this, c = h && h.c;
    if (!c) return;
    if (h.uid !== undefined) show.layHands(120);
    else if (h.slot !== undefined) c.move(show.clock, this.restOf(h.slot), 120);
  }
}
