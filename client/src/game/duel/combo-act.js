/**
 * A combo's show (game-data comboActs: the same scores as the skills', act.js), with what only a combo has: beasts on a
 * stage of their own before the camera (as big as is wished on any screen), paintings, crowds of toy beasts and things
 * (flock.js), the cards that made it rising and joining, the screen cracking like glass, the players' portraits.
 * `me` is the middle of the cards that made it, `foe` the middle of the other row; a shape or a spark may be on every
 * card of a group (set, own, foes, hits: the cards it did something to).
 */
import * as THREE from 'three';
import { Act, ONCE, EASE as E, lerp, part, rgb, at } from './act.js';
import { glass } from './glass.js';
import { WAYS } from './flock.js';
import { feel } from './moods.js';
import { colourOf } from './cards.js';
import { call } from './sounds.js';

const RAD = Math.PI / 180, PI = Math.PI, FLAT = -PI / 2;
/** The stage before the camera is this tall, m (then as much smaller as it takes to stand clear of the table: `fit`); seen a little from above; a painting stands this far behind it. */
const TALL = 4, TIP = 0.2, BACK = 1.5, CLEAR = 0.86;
const GROUPS = ['set', 'own', 'foes', 'hits'];
const _v = new THREE.Vector3(), _c = new THREE.Vector3(), _r = new THREE.Vector3(), _u = new THREE.Vector3(), _a = new THREE.Vector3();

/** One who only stands for a place on the table (`home.obj`, `obj`: the card there). */
export function place(home, obj = home.obj || null) {
  const m = { x: home.x, y: 0, z: home.z, s: 1 };
  return { home, obj, face: 0, beast: { m, floor: 0.06, height: 0.6, length: 1, width: 1, gone: false, still: false, id: null, paint() {} } };
}
const middle = list => ({ x: list.reduce((n, p) => n + p.x, 0) / list.length, z: list.reduce((n, p) => n + p.z, 0) / list.length });
/** The cards of each group: { name: [[side, slot]] }. */
function groupsOf(show, ev) {
  const all = s => show.board[s].map((c, i) => (c && c.card && c.card.kind !== 'trick' ? [s, i] : null)).filter(Boolean), hit = [];
  for (const f of ev.fx) if (f.on && !hit.some(h => h[0] === f.on.side && h[1] === f.on.slot)) hit.push([f.on.side, f.on.slot]);
  const foes = all(1 - ev.side), theirs = hit.filter(h => h[0] !== ev.side);
  return { set: ev.slots.map(i => [ev.side, i]), own: all(ev.side), foes, hits: theirs.length ? theirs : foes.length ? foes.slice(0, 1) : [[1 - ev.side, 1]] };
}
/** A beat on a group, once a card of it (`gap`: one after the other). */
function spread(score, groups) {
  const beats = [];
  for (const b of score.beats) {
    const [when, what, p = {}] = b, key = what === 'shape' ? 'on' : 'who', g = GROUPS.includes(p[key]) && ['shape', 'sparks', 'dust'].includes(what) ? groups[p[key]] : null;
    if (!g) beats.push(b); else g.forEach(([s, i], n) => beats.push([when + n * (p.each || 0), what, { ...p, [key]: `c${s}${i}` }]));
  }
  return { ...score, beats };
}

export class ComboAct extends Act {
  /** @param {object} show @param {object} score game-data comboActs.<id> @param {object} ev the event `combo` @param {{ rate?: number, happen: () => void, el?: string }} how */
  constructor(show, score, ev, how) {
    const groups = groupsOf(show, ev), T = show.table, seat = ([s, i]) => place(T.slot(s, i), show.board[s][i]), me = place(middle(groups.set.map(([s, i]) => T.slot(s, i)))), foe = place(middle([0, 1, 2].map(i => T.slot(1 - ev.side, i))));
    me.card = { el: how.el || 'tho' };
    super(show, spread(score, groups), { me, foe }, { ...how, ev });
    this.ev = ev; this.groups = groups; this.left = true; this.mirror = 1;
    for (const s of [0, 1]) for (let i = 0; i < T.slots; i++) { const f = seat([s, i]); this.cast[`c${s}${i}`] = { f, beast: f.beast, home: f.home, face: 0, x: 0, z: 1, spot: this.cast.me.spot, small: 1 }; }
    const of = (...names) => this.all.filter(b => names.includes(b.what));
    this.deck = of('deck'); this.pictures = of('picture'); this.breaks = of('glass'); this.flocks = of('flock');
    const there = groups.set.filter(([s, i]) => show.board[s][i]);
    this.set = there.map(([s, i]) => show.board[s][i]);
    this.rest = there.map(([s, i]) => ({ ...T.slot(s, i), roll: 0, pitch: FLAT, flip: 0, s: 1 }));
    for (const b of this.flocks) b.crowd = show.ready.flock(this.idOf(b.p.of));
  }
  get verbs() { return MORE; }
  /** '@0' = the first of the cards that made it. */
  idOf(of) {
    if (of[0] !== '@') return of;
    const ev = this.how.ev, c = this.show.board[ev.side][ev.slots[Math.min(+of[1], ev.slots.length - 1)]];
    return (c && c.card && c.card.id) || 'lion';
  }

  /* ── The stage before the camera ────────────────────── */
  get rig() {
    if (!this.stand3d) { this.stand3d = new THREE.Group(); this.show.stage.scene.add(this.stand3d); }
    return this.stand3d;
  }
  /** How much smaller the stage is, so that it and what stands behind it are nearer than the table. */
  get fit() {
    if (!this.fitted) {
      const S = this.show.stage, v = S.views.board, half = S.fov * RAD / 2, h = Math.tan(half), tip = Math.min(PI / 2, v.pitch + half), near = v.pos.y / Math.sin(tip) * Math.cos(half);
      this.fitted = Math.min(1, near * CLEAR / (TALL / 2 / h + BACK + 0.2));
    }
    return this.fitted;
  }
  /** How far before the camera it is, and (`back`) what stands behind it. */
  far(cam, back = 0) { return (TALL / 2 / Math.tan(cam.fov * RAD / 2) + back) * this.fit; }
  get half() { const { w, h } = this.show.stage.size; return { x: TALL / 2 * w / h, y: TALL / 2 }; }
  /** A beast on it: `tall` of the screen's height (never much wider than it), its middle `at` [x, y] (-1..1 of the screen), facing `face` degrees (0 right, -90 the one who watches). */
  actor({ beast, tall = 0.7, at: [x, y, z = 0] = [0, 0], face = -50 }) {
    const id = this.idOf(beast), b = this.show.beast(id, 1), { half } = this;
    b.fit(1);
    const size = Math.min(tall * TALL, half.x * 2.6 * tall) / Math.max(b.height, b.length * 0.8, b.width * 0.8);
    b.fit(size);
    b.flies = true; b.glow = false;
    b.floor = y * half.y - b.height / 2;
    this.rig.add(b.root);
    this.show.beasts.add(b);
    const home = { x: x * half.x, z }, f = { beast: b, home, face: face * RAD };
    return { f, beast: b, home, face: f.face, x: Math.cos(f.face) < 0 ? -1 : 1, z: 0, small: 1, extra: true, hidden: true, rigged: true, spot: name => this.stageSpot(name, b, home) };
  }
  /** Where on it: [x, y, z], of the screen; or over a place of the table: me, foe, hit, card (the first that made it), `@1`. */
  stageSpot(name, b, home) {
    const { half } = this, low = b.height / 2 + b.floor, on = (px, py, pz = 0) => ({ x: px * half.x, y: py * half.y - low, z: pz });
    if (Array.isArray(name)) return on(...name);
    if (name === 'home') return { x: home.x, y: 0, z: home.z };
    const i = name[0] === '@' ? +name[1] : 0, g = this.how.ev ? groupsOf(this.show, this.how.ev) : null, cell = name === 'hit' ? g.hits[0] : name === 'card' || name[0] === '@' ? g.set[Math.min(i, g.set.length - 1)] : null;
    const p = cell ? this.show.table.slot(...cell) : (this.cast[name] || this.cast.me).home, s = this.show.stage, at = s.toScreen(p.x, 0.1, p.z, {});
    return { x: (at.x / s.size.w * 2 - 1) * half.x, y: (1 - at.y / s.size.h * 2) * half.y - b.floor, z: 0 }; // (its feet there)
  }
  aim3d(cam) {
    if (!this.stand3d) return;
    const g = this.stand3d, d = this.far(cam);
    g.scale.setScalar(this.fit);
    cam.getWorldDirection(_a);
    g.position.copy(cam.position).addScaledVector(_a, d); g.quaternion.copy(cam.quaternion); g.rotateX(TIP);
    g.updateMatrixWorld(true);
  }
  deep(cam) { return this.far(cam, BACK + 0.2); }
  unitOf(p) { const c = this.cast[p.on]; return c && c.rigged ? TALL / 3.4 * this.fit : this.size; }
  spot(out, on, p, high) {
    const c = this.cast[on];
    if (!c || !c.rigged) return super.spot(out, on, p, high);
    const b = c.beast, m = b.m;
    if (p.follow) out.set(m.x, m.y + b.floor + b.height * m.s * high, m.z); else out.set(c.home.x, b.floor + b.height * high, c.home.z);
    out.applyMatrix4(this.rig.matrixWorld);
    if (p.behind) out.addScaledVector(_a, BACK * 0.8 * this.fit);
    return out;
  }

  /* ── Every frame ────────────────────────────────────── */
  step(r) { super.step(r); this.cards(this.t); for (const b of this.flocks) this.crowd(b, this.t); }
  /** The cards that made it, over the table. */
  cards(t) {
    if (!this.deck.length || !this.set.length) return;
    const n = this.set.length;
    for (let i = 0; i < n; i++) {
      const c = this.set[i], q = { ...this.rest[i], show: 1 };
      for (const b of this.deck) if (t >= b.at) DECK[b.p.way](q, part(t, b.at, b.p.ms), b.p, i, n, this.rest[i]);
      c.run = (c.run || 0) + 1;
      Object.assign(c.p, { x: q.x, y: q.y, z: q.z, roll: q.roll, flip: q.flip, pitch: q.pitch, s: q.s });
    }
  }
  crowd(b, t) {
    const k = part(t, b.at, b.p.ms), f = b.crowd;
    if (!f) return;
    const on = t >= b.at && k < 1;
    if (on && !b.out) { b.out = f.open(this.show.stage.scene, b.p.n || 10, b.p.back ? 1 : 0); }
    if (on) { WAYS[b.p.way](b.out, k, b.p, this); b.out.end(); } else if (b.out && k >= 1) { b.out.close(); b.out = null; }
  }
  /** The table spots a crowd goes to (a group with no cards, a foe with an empty row: the cards that are hit). */
  spots(group) { const T = this.show.table, g = this.groups[group]; return (g && g.length ? g : this.groups.hits).map(([s, i]) => T.slot(s, i)); }
  draw(cam) {
    this.aim3d(cam);
    super.draw(cam);
    const t = this.t;
    _r.setFromMatrixColumn(cam.matrixWorld, 0); _u.setFromMatrixColumn(cam.matrixWorld, 1); cam.getWorldDirection(_a);
    this.pictures.forEach((b, i) => { const k = (t - b.at) / b.p.ms; if (k >= 0 && k < 1) this.picture(cam, b.p, k, i); });
    for (const b of this.breaks) { const k = (t - b.at) / b.p.ms; if (k >= 0 && k < 1) glass(this.show.shapes, cam, _r, _u, _a, b.p, k); }
  }
  /** A painting: `at` [x, y] its middle (-1..1 of the screen), `size` [w, h] (2 = the whole screen), leaning `lean`, sliding in `from` and out `to`. */
  picture(cam, p, k, i) {
    const S = this.show.shapes, pic = this.show.cutin.pictures.get(this.idOf(p.of)), h = Math.tan(cam.fov * RAD / 2), d = this.far(cam, BACK), hy = h * d, hx = hy * cam.aspect;
    const inn = p.in || 0.2, out = p.out || 0.2, a = Math.min(1, k / inn), z = Math.max(0, (k - 1 + out) / out), ea = E.out(a), ez = E.in(z), show = Math.min(1, a * 2) * (p.to ? 1 : 1 - z) * (p.power ?? 1);
    const [x, y] = p.at || [0, 0], [w, hh] = p.size || [1, 1], from = p.from || [0, 0], to = p.to || [0, 0], grow = at(p.zoom, k, p, 1), drift = (p.drift || 0) * k;
    const X = (x + from[0] * (1 - ea) + to[0] * ez + drift) * hx, Y = (y + from[1] * (1 - ea) + to[1] * ez) * hy, H = (p.card || hh) * hy / 2 * grow, W = p.card ? H / 1.36 : w * hx / 2 * grow, turn = (p.turn || 0) * RAD, c = Math.cos(turn), s = Math.sin(turn), lean = (p.lean || 0) * H;
    _c.copy(cam.position).addScaledVector(_a, d).addScaledVector(_r, X).addScaledVector(_u, Y);
    const m = [W * c, W * s, lean * c - H * s, lean * s + H * c];
    if (p.frame) { const f = rgb(p.frame), e = 0.07 * Math.min(W, H) ; S.put(S.low, 'white', _c, _r, _u, [(W + e) * c, (W + e) * s, (lean * c - (H + e) * s), (lean * s + (H + e) * c)], f.map(v => v * show), show); }
    if (!pic || !pic.map) return;
    // as much of the square painting as the band shows
    const wide = W / H, look = 1 - (p.look ?? 46) / 100, uw = Math.min(1, wide), uh = Math.min(1, 1 / wide), v = Math.max(uh / 2, Math.min(1 - uh / 2, look)), l = 0.5 - uw / 2, r = 0.5 + uw / 2;
    S.paint(pic.map, p.flip ? [r, v - uh / 2, l, v + uh / 2] : [l, v - uh / 2, r, v + uh / 2], _c, _r, _u, m, show, i % 2);
  }
  over() {
    super.over();
    for (const b of this.flocks) if (b.out) { b.out.close(); b.out = null; }
    const { show } = this; // (every card where it lies)
    show.board.forEach((row, s) => row.forEach((c, i) => { if (c) { c.hop = (c.hop || 0) + 1; Object.assign(c.p, show.table.slot(s, i), { roll: 0, s: 1 }); } }));
    if (this.stand3d) { this.show.stage.scene.remove(this.stand3d); this.stand3d = null; }
  }
}

/** What the cards that made it do: `q` (where the beat before left one) as it is at `k`; the `i`-th of `n`. */
const DECK = {
  /** Up and into a ring, turning; `y` how high, `r` how wide, `turns`, `s` how big. */
  gather(q, k, p, i, n) {
    const u = E.both(k), a = i / n * PI * 2 + E.in(k) * 0.4 * (p.turns ?? 1) * PI * 2 + k * (p.turns ?? 1) * PI, r = p.r ?? 1.1;
    Object.assign(q, { x: lerp(q.x, Math.cos(a) * r, u), z: lerp(q.z, Math.sin(a) * r * 0.8 + (p.z ?? 0.3), u), y: lerp(q.y, p.y ?? 1.3, u), s: lerp(q.s, p.s ?? 1.1, u), roll: q.roll + Math.sin(k * PI * 2) * 0.3 * (i % 2 ? 1 : -1) });
  },
  /** All into one, in the middle. */
  join(q, k, p, i, n) {
    const u = E.in(k), a = Math.atan2(q.z - 0.3, q.x) + k * PI * 2 * (p.turns ?? 1.5), r = Math.hypot(q.x, q.z - 0.3) * (1 - u);
    Object.assign(q, { x: Math.cos(a) * r, z: Math.sin(a) * r + 0.3, y: lerp(q.y, p.y ?? 1.8, u), s: lerp(q.s, p.s ?? 0.3, u), roll: q.roll + k * PI * 2, flip: 0 });
  },
  /** Straight up, one after the other, shaking. */
  rise(q, k, p, i) { const u = E.back(Math.max(0, Math.min(1, k * 1.4 - i * 0.2))); Object.assign(q, { y: q.y + (p.y ?? 0.9) * u, s: lerp(q.s, p.s ?? 1.15, u), roll: q.roll + Math.sin(k * 40 + i) * 0.04 * u }); },
  hide(q) { q.s = 0.01; },
  /** Back where it lies. */
  back(q, k, p, i, n, rest) { const u = E.back(k); for (const key of ['x', 'z', 'y', 'roll', 'flip', 's']) q[key] = lerp(q[key], rest[key], key === 'y' ? E.out(k) : u); },
};

/* ── What happens once ──────────────────────────────────── */
const MORE = {
  ...ONCE,
  /** What it did to the cards and the eggs is seen. */
  happen(act) { act.how.happen(); },
  hit(act) { act.how.happen(); },
  /** The cards of a group jump (all of them: every card on the table). */
  cards(act, p) {
    const { show } = act, list = p.of && p.of !== 'all' ? act.groups[p.of].map(([s, i]) => show.board[s][i]) : show.board.flat();
    list.filter(c => c && !(act.deck.length && act.set.includes(c))).forEach((o, i) => {
      const s = show.board[0].includes(o) ? 0 : 1, rest = show.table.slot(s, show.board[s].indexOf(o)), way = i % 2 ? -1 : 1, hop = o.hop = (o.hop || 0) + 1, roll = (p.roll ?? 0.15) * way, whole = Math.abs(roll) > 1.2;
      show.clock.wait(i * (p.gap || 0) || 1).then(() => show.clock.run(p.ms, k => {
        if (o.hop !== hop) return; // (it jumps again)
        o.run = (o.run || 0) + 1;
        Object.assign(o.p, { x: rest.x, z: rest.z, s: 1, y: rest.y + E.hop(k) * (p.high ?? 0.4), roll: whole ? Math.round(roll / PI / 2 || way) * PI * 2 * E.both(k) : Math.sin(k * PI) * roll });
        if (k >= 1) o.p.roll = 0;
      }, E.line));
    });
  },
  sparks(act, p, c) { const m = c.beast.m; act.show.fx.sparks(c.rigged ? c.home.x : m.x, (c.rigged ? 1 : m.y) + c.beast.height * 0.5, m.z, { count: p.count || 14, color: p.tint ? parseInt(p.tint.slice(1), 16) : colourOf(act.cast.me.f.card.el).getHex(), speed: p.speed || 3.4, up: p.up || 3, glow: 0.8, size: p.size || 1, dur: 0.7 }); },
  sound(act, p, c) { if (p.name === 'cry' && !act.show.clock.fast) call(c ? c.beast.id : p.who); else ONCE.sound(act, p, c); },
  /** A film of the game's library over every card of a group. */
  film(act, p) { for (const [s, i] of act.groups[p.who]) { const at = act.show.table.slot(s, i); act.show.fx.film(p.id, at.x, 0.35, at.z, { scale: 0.7, lean: 0.8 }); } },
  /** The portraits: the caller's gloats, the other's is afraid. */
  mood(act) { feel(act.show, 'combo', act.ev.side); },
  /** Something happens to the other's portrait: knock | spin | shake | drop. */
  plate(act, p) { act.show.hud.plateGag(p.mine ? act.ev.side : 1 - act.ev.side, p.do, p.ms / act.show.speed); },
};
