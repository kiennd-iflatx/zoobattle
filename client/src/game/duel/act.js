/**
 * A skill's show, played from its score (game-data duelActs: a list of [when, what, how] in ms, read on one timeline).
 * Everything continuous is worked out anew each frame from the time alone (where the beasts stand, the shapes, the
 * dimmed light, the camera), so ×2, a skip or a screen turned in the middle can leave nothing half done; what happens
 * once (a sound, a word, the blow itself) is fired as its time goes by. `freeze` holds the timeline still.
 * Who plays: `me`, `foe`, and the score's own `actors` (a beast that is neither of the two, sized by the screen).
 */
import * as THREE from 'three';
import gameData from '@shared/game-data';
import { Settings } from '../settings.js';
import { E } from './clock.js';
import { MOVES } from './moves.js';
import { SHAPES } from './shapes-map.js';
import { colourOf } from './cards.js';
import { snd, call } from './sounds.js';
import { t as word } from '../../i18n.js';
import { keepShapes, qualityOf } from './impact-rules.js';
import { holdOf } from './impact.js';

const RAD = Math.PI / 180, REST = { y: 0, spin: 0, tilt: 0, roll: 0, sx: 1, sy: 1, s: 1, head: 0, paw: 0, wing: 0, run: 0 };
const lerp = (a, b, k) => a + (b - a) * k;
const part = (t, at, ms) => Math.max(0, Math.min(1, ms > 0 ? (t - at) / ms : t >= at ? 1 : 0));
/** A repeatable throw of the dice, -1..1. */
const dice = n => { const v = Math.sin(n * 127.1 + 11.7) * 43758.5453; return (v - Math.floor(v)) * 2 - 1; };
const colour = new Map();
/** '#rrggbb' → [r, g, b] 0..1 */
function rgb(hex) {
  let c = colour.get(hex);
  if (!c) { const n = parseInt(hex.slice(1), 16); colour.set(hex, c = [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]); }
  return c;
}
/** A number, [from, to], or [first, held, last]: what it is at `k` of a shape's life. */
function at(v, k, p, or) {
  if (v === undefined) return or;
  if (typeof v === 'number') return v;
  if (v.length === 2) return lerp(v[0], v[1], (E[p.ease] || E.out)(k));
  const i = p.in || 0.2, o = p.out || 0.3;
  return k < i ? lerp(v[0], v[1], E.out(k / i)) : k > 1 - o ? lerp(v[1], v[2], E.in((k - 1 + o) / o)) : v[1];
}
/** The shapes that cover what is behind them; the rest are light. */
const COVER = { rocks: 1, smoke: 1, ice: 1, crack: 1, leaves: 1, wave: 1, whirlpool: 1, feather: 1, fireburst: 0.85, firetrail: 0.85,
  tentacle: 1, coins: 1, gear: 1, butterflies: 0.6, moon: 1, ghostfire: 0.6, vines: 1, blizzard: 1, meteor: 1, petals: 1, sun: 0.9, sandstorm: 1, ink: 1 };
const GROUND = 0.145;     // the shapes on the ground: over the cards, under the beasts' feet
const NEAR = 1.2;         // a shape across the screen hangs this far before the camera
const WIDE = 70;          // the dimmed ground reaches past every edge
const SKY = 5.5;
const ASIDE = 0.6, ASIDE_MS = 120; // upright, the near one acts turned this much of the way to the side: its flank is seen, not its back

/** From this heading towards the nearer side of the screen. */
const aside = h => (Math.round(h / Math.PI) * Math.PI - h) * ASIDE;

/** The score of a card's skill: its own, else its element's. */
export const scoreOf = card => gameData.duelActs[card.id] || gameData.duelActs[`el_${card.el}`] || gameData.duelActs.el_tho;
/** The beasts a card's show brings in. */
export const actorsOf = card => Object.values((gameData.duelActs[card.id] || {}).actors || {}).map(a => a.beast);

const _c = new THREE.Vector3(), _d = new THREE.Vector3(), _right = new THREE.Vector3(), _up = new THREE.Vector3(), _ahead = new THREE.Vector3(), _v = new THREE.Vector3();
const EAST = new THREE.Vector3(1, 0, 0), NORTH = new THREE.Vector3(0, 0, -1);

export class Act {
  /**
   * @param {object} show player.js Show
   * @param {object} score game-data duelActs.<id>
   * @param {{ me: object, foe?: object }} cast the fighters (fight.js sides)
   * @param {{ rate?: number, hit?: (share: number) => void, band?: boolean }} how `hit`: the blow lands (share of it so far, 0..1); `band`: with its painting (cutin.js)
   */
  constructor(show, score, { me, foe = null }, how = {}) {
    const { rate = 1, hit = () => {}, band = false, tier = 'skill', rarity } = how;
    this.tier = tier;
    this.how = how; this.show = show; this.score = score; this.rate = rate; this.hit = hit; this.band = band; this.t = 0; this.next = 0;
    this.calm = !!Settings.get('reduceMotion');
    this.left = !foe || show.stage.toScreen(me.home.x, 0, me.home.z, {}).x <= show.stage.toScreen(foe.home.x, 0, foe.home.z, {}).x;
    this.size = (show.tall ? 1.4 : 1.5) * show.T.beast; // a shape's size 1, m: a fighter
    const L = show.stage.lens;
    this.colour = me.card ? colourOf(me.card.el).toArray() : [1, 1, 1];
    this.lens = { near: 0, roll: 0, make: 0, x: L.x, y: L.y, z: L.z };
    this.cast = { me: this.player(me, foe), foe: foe && this.player(foe, me) };
    for (const [name, a] of Object.entries(score.actors || {})) this.cast[name] = this.actor(a);
    const Q = this.quality = qualityOf(gameData.duelFeel, Settings.get('quality'));
    // a graphics level keeps fewer of the show's shapes (the biggest and longest), the blow itself is never touched
    const all = keepShapes(score.beats.map(([when, what, p = {}], i) => ({ at: when, what, p, i })).sort((a, b) => a.at - b.at || a.i - b.i), Q.shapes);
    const kind = (...names) => all.filter(b => names.includes(b.what));
    this.moves = all.filter(b => MOVES[b.what] && this.cast[b.p.who || 'me']);
    this.shapes = kind('shape'); this.dims = kind('dim', 'flash'); this.zooms = kind('zoom', 'grow'); this.paints = kind('paint');
    // the stand-still of the blow that lands holds as long as its tier says (a hit a little, a skill more, a Thần Thú most)
    const last = all.filter(b => b.what === 'hit' && (b.p.share ?? 1) >= 1).pop(), stop = holdOf(tier, rarity);
    this.freezes = kind('freeze').map(f => (last && Math.abs(f.at - last.at) <= 40 ? { ...f, p: { ...f.p, ms: stop } } : f));
    this.all = all;
    this.once = all.filter(b => this.verbs[b.what]);
    this.end = score.ms;
    this.ms = (score.ms + this.freezes.reduce((n, b) => n + b.p.ms, 0)) / rate;
    const big = this.moves.find(b => b.what === 'grow' && b.p.to > 1);
    if (big) this.room(this.cast[big.p.who || 'me'], big.p.to);
  }
  /** What happens once (combo-act.js has more). */
  get verbs() { return ONCE; }
  /** One who moves: the way to the other, and the spots it can go to. */
  player(f, other) {
    const a = other ? other.home : { x: f.home.x + 1, z: f.home.z }, dx = a.x - f.home.x, dz = a.z - f.home.z, far = Math.hypot(dx, dz) || 1, x = dx / far, z = dz / far;
    const gap = other ? Math.min(far * 0.85, (f.beast.length + other.beast.length) * 0.54) : 0, S = this.show.stage;
    let off = null;
    const spot = name => {
      if (Array.isArray(name)) { const [along, aside, y] = name; return { x: f.home.x + x * far * along - z * aside, y, z: f.home.z + z * far * along + x * aside }; } // [how far along the way to the other (1 = there), m aside, m up]
      switch (name) {
        case 'me': case 'foe': { const o = (this.cast && this.cast[name] || { home: f.home }).home; return { x: o.x, y: 0, z: o.z }; }
        case 'home': return { x: f.home.x, y: 0, z: f.home.z };
        case 'behind': return { x: a.x + x * 0.95, y: 0, z: a.z + z * 0.95 };
        case 'over': return { x: a.x, y: 2, z: a.z };
        case 'sky': return { x: f.home.x, y: SKY, z: f.home.z };
        case 'mid': return { x: (f.home.x + a.x) / 2, y: 0, z: (f.home.z + a.z) / 2 };
        case 'on': return { x: a.x, y: 0, z: a.z };
        case 'off': { // past the screen's edge on its own side, up and towards the camera
          if (off) return off;
          const { w, h } = S.size, left = S.toScreen(f.home.x, 0, f.home.z, {}).x <= w / 2, v = S.views.fight, p = S.fromScreen('fight', left ? -0.4 * Math.max(w, 300) : w + 0.4 * Math.max(w, 300), h * 0.12, v.d * 0.62);
          return off = { x: p.x, y: p.y, z: p.z };
        }
        default: return { x: a.x - x * gap, y: 0, z: a.z - z * gap }; // 'other': where a blow lands
      }
    };
    return { f, beast: f.beast, home: f.home, face: f.face + aside(this.show.tall && other && f.home.z > other.home.z ? f.face : 0), x, z, spot, small: this.show.T.beast };
  }
  /** A beast of the show's own: `tall` of the screen's height, standing in the middle (`at`: [x, z] metres from it); unseen until a move shows it. */
  actor({ beast, tall = 0.8, at: [x, z] = [0, 0] }) {
    const S = this.show.stage, v = S.views.fight, b = this.show.beast(beast, 1), home = { x, z };
    b.fit(tall * S.perPx(v.d) * S.size.h);
    b.floor = GROUND; b.glow = true;
    this.show.beasts.add(b);
    const f = { beast: b, home, face: -Math.PI / 2 };
    return { ...this.player(f, null), extra: true, hidden: true };
  }
  /** The camera's frame for a beast grown `to` times: it and the other, whole, up to the plates. */
  room(c, to) {
    const { show } = this, S = show.stage, { w, h } = S.size, b = c.beast, k = to / c.small, u = Math.max(1, Math.min(w, h) / 420), pts = [];
    const rx = Math.max(b.length, b.width) * k * 0.5, top = b.height * k * 1.04;
    for (const s of [-1, 1]) pts.push([c.home.x + s * rx, top, c.home.z], [c.home.x + s * rx * 0.9, 0, c.home.z + rx * 0.4]);
    const o = c === this.cast.me ? this.cast.foe : this.cast.me;
    if (o) for (const s of [-1, 1]) pts.push([o.home.x + s * 0.7, o.beast.height, o.home.z], [o.home.x + s * 0.7, 0, o.home.z + 0.6]);
    S.setView('act', { pitch: 0.72, points: pts, margin: { top: 66 * u, bottom: 14 * u, left: 6, right: 6 } });
  }

  /* ── Time ───────────────────────────────────────────── */
  async play() {
    const { show } = this;
    show.act = this;
    await show.clock.run(this.ms, k => { if (show.act === this) this.step(k * this.ms * this.rate); }, E.line);
    show.act = null;
    this.over();
  }
  /** @param {number} r ms played, the freezes counted in */
  step(r) {
    const was = this.t;
    let t = r, held = false;
    for (const f of this.freezes) { if (t <= f.at) break; const after = Math.max(f.at, t - f.p.ms); held = after === f.at; t = after; }
    this.t = t = Math.max(was, Math.min(this.end, t));
    for (const name of Object.keys(this.cast)) this.stand(this.cast[name], name, held);
    while (this.next < this.once.length && this.once[this.next].at <= t) {
      const b = this.once[this.next++];
      try { this.verbs[b.what](this, b.p, this.cast[b.p.who || (b.what === 'hit' ? 'foe' : 'me')]); } catch (e) { console.error('duel act', b.what, e); }
    }
    this.camera(t);
  }
  /** Where one of them stands now. */
  stand(c, name, held) {
    if (!c || c.beast.gone) return;
    const m = c.beast.m;
    Object.assign(m, REST, { x: c.home.x, z: c.home.z, h: lerp(c.f.face, c.face, part(this.t, 0, ASIDE_MS)) });
    let seen = !c.hidden;
    for (const b of this.moves) {
      if ((b.p.who || 'me') !== name || this.t < b.at) continue;
      seen = true;
      MOVES[b.what](m, part(this.t, b.at, b.p.ms), b.p, c);
    }
    if (!seen) m.s = 0.001;
    c.beast.still = held;
    let paint = null;
    for (const b of this.paints) if ((b.p.who || 'me') === name && this.t >= b.at && this.t < b.at + b.p.ms) paint = b.p.as;
    if (held && this.white === c) paint = 'white';
    if (paint !== (c.paint || null)) { c.beast.paint(paint); c.paint = paint; }
  }
  camera(t) {
    const L = this.lens, S = this.show.stage;
    L.near = L.roll = L.make = 0;
    for (const b of this.zooms) {
      if (t < b.at) continue;
      const p = b.p, u = E.both(part(t, b.at, p.ms));
      if (b.what === 'grow') { L.make = lerp(L.make, p.to > 1 ? 1 : 0, u); continue; }
      L.near = lerp(L.near, p.near || 0, u); L.roll = lerp(L.roll, (p.roll || 0) * RAD * (this.left ? 1 : -1), u);
      const on = this.cast[p.on]; // (nobody: the middle)
      const x = on ? on.home.x : S.shot.at.x, y = on ? on.beast.height * 0.5 : S.shot.at.y, z = on ? on.home.z : S.shot.at.z;
      L.x = lerp(L.x, x, u); L.y = lerp(L.y, y, u); L.z = lerp(L.z, z, u);
    }
    if (this.calm) L.near = L.roll = 0;
    for (const c of this.show.handsOf[0]) c.g.visible = L.make < 0.08; // (my hand hangs before the fight's camera only)
    Object.assign(S.lens, L);
  }
  /** It is over: the light and the camera are as they were; the beasts are left where they ended. */
  over() {
    const { show } = this;
    Object.assign(show.stage.lens, { near: 0, roll: 0, make: 0 });
    for (const c of show.handsOf[0]) c.g.visible = true;
    for (const c of Object.values(this.cast)) {
      if (!c) continue;
      c.beast.still = false;
      if (c.paint) c.beast.paint(null);
      if (c.extra) show.dropBeast(c.beast);
    }
  }

  /* ── The shapes of this frame ───────────────────────── */
  draw(cam) {
    const G = this.show.shapes, t = this.t;
    _right.setFromMatrixColumn(cam.matrixWorld, 0); _up.setFromMatrixColumn(cam.matrixWorld, 1); cam.getWorldDirection(_ahead);
    let dim = 0, tint = null;
    for (const b of this.dims) {
      if (t < b.at) continue;
      const p = b.p;
      if (b.what === 'flash') { // over everything, fading at once
        const k = part(t, b.at, p.ms);
        if (k < 1 && !this.calm) this.sheet(G.high, cam, rgb(p.tint || '#ffffff'), Math.min(p.power ?? 0.5, this.show.T.caps.flash) * (1 - k) * (1 - k));
        continue;
      }
      const u = part(t, b.at, p.ms), c = p.tint && rgb(p.tint);
      dim = lerp(dim, p.to || 0, u);
      if (c) tint = tint ? tint.map((v, i) => lerp(v, c[i], u)) : c;
    }
    if (dim > 0.002 && tint) G.put(G.low, 'white', _c.set(0, GROUND - 0.012, 0), EAST, NORTH, [WIDE, 0, 0, WIDE], tint.map(v => v * dim), dim);
    const T = this.show.T;
    if (this.band && t < T.cutin) this.show.cutin.draw(t / T.cutin, { card: this.cast.me.f.card, home: this.cast.me.home, left: this.left, size: this.size, colour: this.colour });
    for (const b of this.shapes) {
      const p = b.p, n = p.count || 1;
      for (let i = 0; i < n; i++) {
        const k = (t - b.at - i * (p.gap || 0)) / p.ms;
        if (k >= 0 && k < 1) this.shape(G, cam, p, k, i, n, b.i);
      }
    }
  }
  sheet(layer, cam, c, power) {
    const h = Math.tan(cam.fov * RAD / 2) * NEAR * 1.1;
    this.show.shapes.put(layer, 'white', _c.copy(cam.position).addScaledVector(_ahead, NEAR), _right, _up, [h * cam.aspect, 0, 0, h], c.map(v => v * power), power);
  }
  /** A shape's spot in the world: `on` someone (`high` of its height), between the two, or the middle of the ground. */
  spot(out, on, p, high) {
    const { me, foe } = this.cast, c = this.cast[on];
    if (c) { const m = c.beast.m; return p.follow ? out.set(m.x, m.y + c.beast.floor + c.beast.height * m.s * high, m.z) : out.set(c.home.x, c.beast.floor + c.beast.height * high, c.home.z); }
    if (on === 'mid' && foe) return out.set((me.home.x + foe.home.x) / 2, high * this.size, (me.home.z + foe.home.z) / 2);
    return out.set(0, 0, 0);
  }
  unitOf() { return this.size; }
  /** How far before the camera a shape of the screen is that stands `behind`. */
  deep() { return NEAR; }
  shape(G, cam, p, k, i, n, seed) {
    const s = SHAPES[p.pic];
    if (!s) return;
    const screen = p.on === 'screen', flat = !!p.flat, side = this.left ? 1 : -1;
    const show = Math.min(1, k / (p.in || 0.12)) * Math.min(1, (1 - k) / (p.out || 0.3)) * (p.power ?? 1);
    if (show <= 0) return;
    // where
    let unit = this.unitOf(p), dx = at(p.x, k, p, 0), dy = at(p.y, k, p, 0), angle = at(p.turn, k, p, 0) * RAD, mirror = side;
    if (p.spread) { dx += dice(seed * 7 + i * 3) * p.spread; dy += dice(seed * 5 + i * 11 + 1) * p.spread; }
    if (p.fan && n > 1) angle += p.fan * RAD * (i - (n - 1) / 2);
    if (p.row) { dx += p.row[0] * (i - (n - 1) / 2); dy += p.row[1] * (i - (n - 1) / 2); }
    if (p.ring !== undefined) { // round a ring (or `span` degrees of it), each turned outwards
      const a = ((p.start || 0) + (p.span ? p.span * i / Math.max(1, n - 1) : 360 * i / n)) * RAD, r = at(p.ring, k, p, 0);
      dx += Math.cos(a) * r; dy += Math.sin(a) * r;
      if (!p.upright) angle += a;
    }
    let halfW = 0, halfH = 0; // (the screen's own, for a `full` one)
    if (screen) {
      const near = p.behind ? this.deep(cam) : NEAR, h = Math.tan(cam.fov * RAD / 2) * near, w = h * cam.aspect;
      unit = Math.hypot(w, h) * 2; // (size 1 = the screen's diagonal)
      if (p.full) { halfW = w * 1.04; halfH = h * 1.04; }
      if (p.diag) angle += Math.atan2(h, w);
      _c.copy(cam.position).addScaledVector(_ahead, near).addScaledVector(_right, dx * w * side).addScaledVector(_up, dy * h);
    } else {
      this.spot(_c, p.on || 'me', p, p.high ?? (flat ? 0 : 0.5));
      if (p.to) { this.spot(_d, p.to, {}, p.high ?? (flat ? 0 : 0.5)); _c.lerp(_d, p.step ? (i + 1) / n : (E[p.go] || E.in)(k)); if (p.arc) _c.y += E.hop(k) * p.arc; }
      if (flat) { _c.x += dx * unit * side; _c.z -= dy * unit; _c.y = GROUND; } else _c.addScaledVector(_right, dx * unit * side).addScaledVector(_up, dy * unit);
    }
    if (p.aim && this.cast.foe) { // turned the way from me to the other, as the screen shows it
      const { me, foe } = this.cast;
      _v.set(foe.home.x - me.home.x, 0, foe.home.z - me.home.z);
      angle += Math.atan2(_v.dot(flat ? NORTH : _up), _v.dot(flat ? EAST : _right)); mirror = 1;
    }
    if (p.spin) angle += p.spin * RAD * k * p.ms / 1000;
    if (p.flip) mirror *= -1;
    // its half width and half height in the plane: stretched along the way it points (`long`) and across it (`wide`)
    const size = at(p.size, k, p, 1) * unit, hx = halfW || size / 2 * Math.min(1, s.wide), hy = halfH || size / 2 * Math.min(1, 1 / s.wide), long = at(p.long, k, p, 1), wide = at(p.wide, k, p, 1);
    const lie = s.lie * RAD, cl = Math.cos(lie), sl = Math.sin(lie), ct = Math.cos(angle), st = Math.sin(angle), aimed = p.turn !== undefined || p.aim || p.diag || p.long !== undefined;
    const put = (x, y) => {
      let a = x, b = y;
      if (aimed) { a = (x * cl + y * sl) * long; b = (-x * sl + y * cl) * wide; } else { a *= long; b *= wide; }
      return [(a * ct - b * st) * mirror, a * st + b * ct];
    };
    const [a, b] = put(hx, 0), [c, d] = put(0, hy);
    if (p.slide) { const v = at(p.slide, k, p, 0) * size; _c.addScaledVector(flat ? EAST : _right, ct * v * mirror).addScaledVector(flat ? NORTH : _up, st * v); }
    const tint = rgb(p.tint || '#ffffff'), cover = p.cover ?? COVER[p.pic] ?? 0;
    G.put(flat || p.behind ? G.low : G.high, p.pic, _c, flat ? EAST : _right, flat ? NORTH : _up, [a, b, c, d], [tint[0] * show, tint[1] * show, tint[2] * show], cover * Math.min(1, show));
  }
}

/* ── What happens once ──────────────────────────────────── */
const ONCE = {
  hit(act, p, c) { if (!act.calm && (p.share ?? 1) >= 1) act.white = c; act.hit(p.share ?? 1); if ((p.share ?? 1) >= 1 && act.tier === 'big') snd('duel_big'); },
  shake(act, p) { act.show.stage.kick(p.by ?? 0.06, act.calm ? 0 : p.push || 0); },
  sound(act, p, c) { if (act.show.clock.fast) return; if (p.name === 'cry') call(c.beast.id); else snd(p.name); },
  word(act, p) { if (!act.show.clock.fast) act.show.hud.say(word(p.key), `low ${act.cast.me.f.card ? act.cast.me.f.card.el : ''}`, (p.ms || 800) / act.show.speed); },
  /** The cards of the two jump (`who`: one's only). */
  cards(act, p, c) {
    const { clock } = act.show;
    for (const f of p.who ? [c] : [act.cast.me, act.cast.foe]) {
      const o = f && f.f.obj;
      if (!o) continue;
      const y = o.p.y, roll = o.p.roll, way = f === act.cast.foe ? -1 : 1;
      o.move(clock, { y: y + (p.high ?? 0.4), roll: roll + (p.roll ?? 0.2) * way }, p.ms * 0.4, { ease: E.out }).then(() => o.move(clock, { y, roll }, p.ms * 0.6, { ease: E.back }));
    }
  },
  sparks(act, p, c) { const m = c.beast.m; act.show.fx.sparks(m.x, m.y + c.beast.height * 0.5, m.z, { count: Math.max(1, Math.round((p.count || 14) * act.quality.fx)), color: p.tint ? parseInt(p.tint.slice(1), 16) : colourOf(act.cast.me.f.card.el), speed: p.speed || 3.4, up: p.up || 3, glow: 0.8, size: p.size || 1, dur: 0.7 }); },
  dust(act, p, c) { const m = c.beast.m; act.show.fx.puffs(m.x, m.z, { count: Math.max(1, Math.round((p.count || 10) * act.quality.fx)), base: 0.12, spread: p.size || 1, color: p.tint ? parseInt(p.tint.slice(1), 16) : 0xe8d2a6, dur: 0.6 }); },
};
export { ONCE, E as EASE, lerp, part, rgb, at };
