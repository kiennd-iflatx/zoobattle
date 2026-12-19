/**
 * The show: it plays a list of duel events (shared/duel) one clip after the other, and works nothing out itself. A
 * watched match is one long list; a played one hands its events over as they come (`push`).
 */
import { portrait } from './portrait.js';
import gameData from '@shared/game-data';
import { Stage } from './stage.js';
import { Table } from './table.js';
import { Cards, preloadPictures, CW, CH, CT } from './cards.js';
import { Hud } from './hud.js';
import { Clock, E } from './clock.js';
import { freePaints } from './beast.js';
import { freeProps, prop, putAway } from './props.js';
import { freeFlocks } from './flock.js';
import { Ready } from './ready.js';
import { Shapes } from './shapes.js';
import { CutIn } from './cutin.js';
import { memory } from '../skill-show/cut-rules.js';
import { fight, facing, carry, trap, bait, nameOf, hatOn } from './fight.js';
import { rob, raid } from './prize.js';
import { showCombo } from './combo-show.js';
import { showPerk } from './perk-show.js';
import { comboName } from './combos.js';
import { snd } from './sounds.js';
import { feel } from './moods.js';
import { t } from '../../i18n.js';
import { V3 } from './v3/handlers.js';
import { Mood } from './v3/mood.js';
import { Budget, named } from './v3/rules.js';
import { vibe } from './v3/vibe.js';
import { squashCard } from './juice.js';
import { Score } from '../../audio/score.js';
import { Jar } from './jar.js';

const FLAT = -Math.PI / 2;

export class Show {
  constructor({ close, again }) {
    this.T = gameData.duel.show;
    this.hud = new Hud({ close, again, tap: () => { if (this.T.skip) this.clock.skip(); this.hurryEnd(); }, speed: () => this.setSpeed() });
    this.speed = 1;
    this.clock = new Clock();
    this.stage = new Stage((dt, resized, renderer) => this.frame(dt, resized, renderer));
    this.hud.portrait = (id, who, bg) => portrait(this.stage, id, who, bg);
    this.fx = this.stage.fx;
    this.jar = new Jar(this); // (Xu Trong Trận: the match jar by my plate)
    this.cards = new Cards(this.stage.scene);
    preloadPictures([...gameData.duel.mine.beasts, ...gameData.duel.mine.tricks]); // (the lesson's cards: asked for now, and again if one is lost)
    this.spot = {};
    this.shapes = new Shapes(this.stage.scene);
    this.cutin = new CutIn(this.shapes);
    this.act = null; // the skill being shown (act.js)
    this.stage.late = cam => { if (this.act) this.act.draw(cam); this.shapes.end(); };
    this.ready = new Ready(this);
    this.beasts = new Set(); this.people = new Set();
    this.poses = () => { for (const b of this.beasts) b.update(this._k); for (const p of this.people) p.update(this._dt); };
    this.empty();
    this.table = new Table(this.stage.scene, gameData.duel.slots, t('duel.title').toUpperCase());
    this.mood = new Mood(this); // (card rules v3: the light and the music of the three acts)
    this.fx.load();
    this.ready.begin();
  }
  empty() {
    this.ready.empty();
    if (this.fighters) for (const f of this.fighters) if (f.hat) f.hat.free();
    this.v3 = this.freshV3(); this.budget = this.budget ? (this.budget.reset(), this.budget) : new Budget(gameData.duelStage.budget);
    if (this.cutRules) { memory.save(this.cutRules.played); this.cutRules = null; } // (a match is over: its skills are remembered for the next ones' cut-ins)
    this.board = [[], []]; this.handsOf = [[], []]; this.carried = [[], []]; this.piles = [null, null];
    this.fighters = null; this.duo = null; this.after = null; this.after3 = null; this.bumped = false; this.idle = null; this.handShow = 1; this.peek = null; this.bare = false; this.spent = 0; this.played = new Set(); this.queue = []; this.playing = false; clearTimeout(this.rushTimer); this.endAt = 0; this.rush = false;
  }
  start() { this.stage.start(); }
  setSpeed() { this.speed = this.speed === 1 ? 2 : 1; this.clock.speedTo(this.speed, 0); return this.speed; }

  /* ── The frame ─────────────────────────────────────── */
  frame(dt, resized, renderer) {
    if (resized) this.arrange();
    const k = dt * this.speed * (this.clock.fast ? 6 : 1);
    this.stage.rate = this.speed;
    this.clock.update(dt);
    if (this.idle) { this.idleT = (this.idleT || 0) + dt; this.idle(this.idleT); }
    this._k = k; this._dt = dt;
    this.stage.inside(this.poses); // (their poses ask the world how high the ground is)
    this.cards.pictures.step(renderer);
    this.cards.update();
    const { cardShades: cs, beastShades: bs, marks } = this.table;
    cs.begin(); bs.begin(); marks.begin();
    if (!this.bare) for (let side = 0; side < 2; side++) for (let i = 0; i < this.table.slots; i++) if (!this.board[side][i]) { const at = this.table.spots[side][i]; marks.put(at.x, 0.006, at.z, CW, CH); }
    for (const c of this.cards.all) { const p = c.p; if (c.shade && c.g.visible && p.y < 2 && p.pitch < -1.2) { const w = p.s * Math.max(0.15, Math.abs(Math.cos(p.flip)) * 0.6 + 0.4), far = 1.3 + p.y * 0.25; cs.put(p.x + p.y * 0.25 + 0.05, 0.004, p.z + p.y * 0.2 + 0.07, w * far * CW, p.s * far * CH); } }
    for (const b of this.beasts) if (b.root.parent && !b.flies && b.m.y < 1.2) { const w = Math.max(0.4, b.length * 1.05) * b.m.s / (1 + Math.max(0, b.m.y)); bs.put(b.m.x, b.floor + 0.006, b.m.z, w, w * 0.75); }
    for (const p of this.people) bs.put(p.x, 0.012, p.z, 0.8 * (p.s || 1), 0.7 * (p.s || 1));
    cs.end(); bs.end(); marks.end();
    if (this.fighters) for (const f of this.fighters) {
      if (f.hat) hatOn(f);
      if (!f.beast || f.beast.gone || this.hud.bars[f.side].el.hidden) continue;
      const b = f.beast, s = this.spot, S = this.stage, r = Math.max(b.length, b.width) * 0.55, y = b.floor + b.height * 1.06 + (this.act ? 0 : Math.max(0, b.m.y)), z = f.home.z - r * 0.75;
      const top = Math.min(S.toScreen(f.home.x - r, y, z, s).y, S.toScreen(f.home.x + r, y, z, s).y); // the highest its box comes on the screen
      S.toScreen(f.home.x, b.floor, f.home.z, s);
      this.hud.place(f.side, s.x, top - 6);
    }
    if (this.table.painting.sign) this.table.painting.sign.visible = this.table.painting.shown > 0 && !this.hud.shouted; // (a name stands on it)
    // (held: nothing is drawn until the warm-up ends, so it is stepped even while things move: the chooser of a prize left
    // unchosen opens with its beasts at once, and a warm-up waiting for a calm frame never ended)
    const held = this.stage.hold;
    const moves = (held && this.ready.step()) || this.clock.moving || this.beasts.size > 0 || this.people.size > 0 || !!this.idle || (!held && this.ready.step()) || this.cards.dirty;
    this.cards.dirty = false;
    return moves;
  }
  /** (a watched match) The beasts of the next fight, in the calm before it. */
  ahead() {
    for (let i = 0; i < this.queue.length && i < 14; i++) {
      const e = this.queue[i];
      if (e.e === 'combo') this.ready.wantCombo(e.id);
      if (e.e !== 'fight') continue;
      this.ready.want(e.a.card); this.ready.want(e.b.card);
      return;
    }
  }
  /** The screen's shape changed: the layout, the cameras, every card where it now belongs. */
  arrange() {
    const { w, h } = this.stage.size, tall = h >= w * 0.95;
    this.clock.settle();
    const fighters = this.duo ? this.duo.map(f => ({ f, x: f.home.x, z: f.home.z })) : [];
    if (!this.duo) this.table.span = 0;
    this.tall = tall;
    if (tall) this.arrangeTall(w, h); else this.arrangeWide(w, h);
    const S = this.stage;
    S.look(S.now && S.views[S.now] ? S.now : 'board');
    // (the camera itself, now: what is placed below is measured on the screen through it)
    S.camera.aspect = w / h; S.camera.fov = S.fov; S.camera.updateProjectionMatrix();
    S.camera.position.copy(S.shot.pos); S.camera.lookAt(S.shot.at); S.camera.updateMatrixWorld(true);
    // the two in a fight stand on the new ring, the camera frames their beasts again
    for (const { f, x, z } of fighters) {
      const to = this.table.ring[f.side], dx = to.x - x, dz = to.z - z, o = this.table.ring[1 - f.side];
      f.home.x = to.x; f.home.z = to.z; f.face = facing((o.x - to.x) * (this.tall ? 2.2 : 1), o.z - to.z);
      f.beast.m.x += dx; f.beast.m.z += dz; f.beast.m.h = f.face; f.obj.p.x += dx; f.obj.p.z += dz;
    }
    this.board.forEach((row, s) => row.forEach((c, i) => { if (c && !fighters.some(x => x.f.obj === c)) Object.assign(c.p, this.table.slot(s, i)); }));
    this.layHands(0);
    this.piles.forEach((c, s) => { if (c) Object.assign(c.p, this.table.deck(s), { y: c.p.y, s: this.table.deckSize }); });
    this.hud.reshout(this.signFace());
    if (this.mood) this.mood.apply(); // (a painting made again wears the act's tint again)
    if (this.onArrange) this.onArrange();
  }
  /** The painted table under the screen's shape, the cards on it as big as fit above my hand, then the board's camera. */
  layTable(kind, margin, low = false) {
    const S = this.stage, T = this.table, { w } = S.size, view = () => ({ pitch: T.painting.pitch, points: T.boardPoints(low), margin });
    T.use(kind);
    S.setViewAt('board', T.painting.eye, view());
    T.fit(S.groundAt('board', w / 2, this.handTop - 8).z);
    S.setViewAt('board', T.painting.eye, view());
    // the decks: on the painted mats, or as far out as the screen shows them whole
    const deck = T.deck(0), edge = S.groundAt('board', w - 8, S.size.h / 2);
    T.deckX = edge.x * (deck.z > edge.z ? 0.97 : 1) - T.deckSize * CW * 0.62;
    S.look('board');
    S.camera.position.copy(S.views.board.pos); S.camera.lookAt(S.views.board.at); S.camera.updateMatrixWorld(true);
    const near = T.slot(0, 1), l = S.toScreen(near.x - CW / 2, 0, near.z, {}).x;
    return S.toScreen(near.x + CW / 2, 0, near.z, {}).x - l; // how wide a near card is, px
  }
  /** Upright: the plates above and below, the rows far apart (u = how much bigger than a 390x844 phone). */
  arrangeTall(w, h) {
    const S = this.stage, u = Math.max(1, Math.min(w / 390, h / 844)), low = h < 500, hud = this.hud;
    hud.layout({ wide: false, u, left: 0, right: 0, labelTop: (low ? 108 : 160) * u, popTop: 120 * u });
    const plate = 10 + hud.plates[0].el.offsetWidth * u, keys = 10 + hud.shut.parentNode.offsetWidth * u;
    this.handW = Math.min(104 * u, Math.max(64, Math.min(w * 0.235, h * 0.15)));
    const handH = this.handW * 1.36;
    this.handRoom = Math.min(w * 0.94, 720 * u);
    this.handY = h - 82 * u - handH * 0.5;
    this.handTop = this.handY - handH * 0.5 - 4;
    this.peekDown = 74 * u;
    this.foeHandW = 34 * u;
    this.foeHand = { x: (plate + w - keys) / 2, y: 10 + 30 * u, room: Math.max(40, w - plate - keys - 16) };
    const top = 86 * u;
    // (the picture goes up as far as it may: what is left over is the floor under the table, behind my hand)
    this.layTable('tall', { top, bottom: Math.max(8, h - top - w * 1.55), left: 0, right: 0 });
    this.fitFight({ top: 150 * u, bottom: Math.max(44 * u, handH * 0.8), left: 8, right: 8 }); // (over my hand, kept at the bottom edge)
  }
  /** Sideways: the plates and the buttons in the corners, my hand along the bottom between them, the foe's by its plate. */
  arrangeWide(w, h) {
    const S = this.stage, T = this.table, hud = this.hud, pad = 10, low = h < 500;
    const u = Math.min(1.5, 1 + (Math.min(w / 844, h / 390) - 1) * 0.5);
    hud.layout({ wide: true, u });
    const side = pad * 2 + hud.plates[0].el.offsetWidth * u;
    hud.layout({ wide: true, u, left: side, right: side, labelTop: 66 * u, cornerBottom: 150 * u, popTop: 40 * u });
    let handW = Math.min(150 * u, Math.max(52, h * (low ? 0.185 : 0.165)));
    for (let pass = 0; pass < 2; pass++) {
      const handH = handW * 1.36;
      this.handW = handW;
      this.handRoom = Math.min(w - 2 * side, handW * 9);
      this.handY = h - (low ? 8 : 14) - handH * 0.5;
      this.handTop = this.handY - handH * 0.5 - 4;
      this.peekDown = handH * (low ? 0.4 : 0.12);
      const card = this.layTable('wide', { top: 0, bottom: 0, left: 0, right: 0 }, low);
      if (handW <= card * 1.2) break;
      handW = card * 1.2;
    }
    this.foeHandW = 34 * u;
    // between its plate and its row of cards
    const far = T.slot(1, 0), room = Math.min(120 * u, S.toScreen(far.x - CW / 2, 0, far.z, {}).x - side - 8);
    this.foeHand = { x: side - 6 + room / 2, y: pad + 26 * u, room };
    // (my hand peeks at the bottom edge of the fight: the two and their cards stand between the keys and it, nothing over them)
    this.fitFight({ top: 74 * u, bottom: low ? 16 : Math.max(40 * u, h - (this.handTop + this.peekDown) + 12 * u), left: 24 * u, right: 24 * u });
  }
  /** The fight's camera, pushed in on the grass: the real beasts when they are out, else a standard frame. */
  fitFight(margin) {
    const S = this.stage, T = this.table, beasts = this.duo && this.duo.every(f => f.beast) ? this.duo.map(f => f.beast) : null;
    this.fightMargin = margin;
    S.setView('fight', { pitch: this.tall ? 1.0 : 0.9, points: beasts ? T.beastPoints(beasts, this.T.beast) : T.fightPoints(), margin });
  }

  /* ── Hands ─────────────────────────────────────────── */
  /** Where the i-th of n cards in a hand lies. */
  handPlace(side, i, n) {
    const S = this.stage, { w } = S.size, peek = side === 0 && this.peek && S.views[this.peek] ? this.peek : null, v = S.views[peek || 'board'], depth = v.d * (side === 0 ? 0.6 : 0.8), px = side === 0 ? this.handW : this.foeHandW;
    const room = side === 0 ? this.handRoom - px : this.foeHand.room - px, gap = n > 1 ? Math.min(px * (side === 0 ? 0.98 : 0.5), room / (n - 1)) : 0, mid = i - (n - 1) / 2;
    const x = (side === 0 ? w / 2 : this.foeHand.x) + mid * gap, y = side === 0 ? this.handY + mid * mid * 2 + (peek ? this.peekDown : (1 - this.handShow) * this.handW * 3.4) : this.foeHand.y - (1 - this.handShow) * 220;
    const p = S.fromScreen(peek || 'board', x, y - (this.handsOf[side][i] && this.handsOf[side][i].raised ? px * 0.34 : 0), depth - i * 0.02);
    return { x: p.x, y: p.y, z: p.z, pitch: -v.pitch, flip: side === 0 ? 0 : Math.PI, roll: side === 0 ? -mid * 0.055 : mid * 0.06, s: px * S.perPx(depth) };
  }
  /** `held`: a card of my hand that is on its way elsewhere (a card played): it is left where it is and the others close up without it. */
  layHands(ms = 220, held = null) {
    if (!this.stage.views.board) return;
    for (const side of [0, 1]) {
      const hand = this.handsOf[side].filter(c => c !== held);
      hand.forEach((c, i) => { const p = this.handPlace(side, i, hand.length); c.shade = false; if (ms) c.move(this.clock, p, ms); else { c.run = (c.run || 0) + 1; Object.assign(c.p, p); } });
    }
  }
  /** A skill's or a combo's name (its text), big, then on the painted sign till `hud.hush`; `element`: its colour. */
  shout(text, element) { this.hud.shout(text, element, this.signFace()); }
  /** The sign's face on the screen, px (its middle and its size); null: too small or out of sight. */
  signFace() {
    if (!this.tall) return null;
    const S = this.stage, P = this.table.painting, [x0, y0, x1, y1] = P.P.sign, spot = (px, py) => S.toScreen(...P.at(px, py)), l = spot(x0, (y0 + y1) / 2), r = spot(x1, (y0 + y1) / 2), t = spot(P.cx, y0), b = spot(P.cx, y1);
    return t.y > 50 && r.x - l.x > 110 ? { x: (l.x + r.x) / 2, y: (t.y + b.y) / 2, w: r.x - l.x, h: b.y - t.y } : null;
  }
  /** The name on the painted sign fades while labels pass over it, and comes back. */
  sign(on) { const P = this.table.painting, from = P.shown; this.clock.run(320, k => P.name(from + (on - from) * k)); }
  /** A fight: only these two cards stay on the table, the players' plates step back; null: all is there again. */
  arena(two) {
    this.hud.root.classList.toggle('fighting', !!two);
    this.bare = !!two;
    for (const row of this.board) for (const c of row) if (c && !(two && two.includes(c))) c.move(this.clock, { s: two ? 0.01 : 1 }, 240);
  }
  /** Both hands leave the screen while the beasts are out, and come back; `peek`: mine stays at the bottom edge of that view, to be looked at (`ms`: as long as the camera takes). */
  hands(on, peek = null, ms = 300) { if (!!this.handShow === on) return; this.handShow = on ? 1 : 0; this.peek = on ? null : peek; this.layHands(ms); }

  /* ── Things on the table ───────────────────────────── */
  beast(id, size = 1.5) {
    const b = this.ready.take(id).fit(size);
    b.toCamera = true;
    this.stage.scene.add(b.root); b.m.s = 0.001; b.update(0); return b;
  }
  /** Stars round a spot, once. */
  dizzy(x, z) { this.fx.film('stunned', x, 0.2, z, { scale: 0.65, span: [0, 1.2], lean: 0.6 }); }
  dropBeast(b) { this.beasts.delete(b); if (!b.gone) this.ready.put(b); }
  dropCard(c) { c.run = (c.run || 0) + 1; c.free(); }
  cardAt(side, slot, card) {
    let c = this.board[side][slot];
    if (c) { if (card && card.id && !c.known) c.set(card); return c; }
    // out of a hand (the last showdown)
    const hand = this.handsOf[side], i = hand.findIndex(x => card && x.card && x.card.uid === card.uid);
    c = i >= 0 ? hand.splice(i, 1)[0] : this.cards.make(card);
    c.shade = true;
    if (card && card.id) c.set(card);
    return c;
  }
  /** (a rice cooker) A card wears its pot, till it swallows a blow: KENG! it flies off whoever wears it (a card, a fighter). */
  helmet(c) { c.wear(prop('ricecooker', this.stage.scene)); }
  clang(at, wearer) {
    const h = wearer && wearer.hat, s = this.stage.toScreen(at.x, 1, at.z);
    this.hud.pop(s.x, s.y, t('duel.clang'), 'skill'); snd('clang'); snd('bonk'); this.stage.kick(0.09, 0.04);
    this.fx.ring(at.x, at.z, { color: 0xfff0c0, from: 0.3, to: 1.6, dur: 0.4, y: 0.25, width: 0.2 });
    if (!h) return;
    wearer.hat = null;
    const { x, y, z } = h.position, k0 = h.scale.x, way = x > 0 ? 1 : -1;
    h.visible = true;
    this.clock.run(560, k => { h.position.set(x + way * k * 1.5, y + E.hop(k) * 1.2 - k * 0.5, z + k * 0.5); h.rotation.set(k * 7, 0, -way * k * 9); h.scale.setScalar(Math.max(0.01, k0 * (1 - E.in(k)))); }, E.line).then(() => h.free());
  }
  /** A card on the table goes to its owner's hand, whole again; the foe's is only a back there. */
  toHand(side, slot, obj) {
    if (!obj) return;
    const uid = obj.uid ?? (obj.card && obj.card.uid);
    let c = obj;
    this.clearSlot(side, slot, obj);
    if (side === 1) { c = this.cards.make(null); Object.assign(c.p, obj.p); this.dropCard(obj); } else { c.wear(null); if (c.known) c.set({ ...c.card, hpNow: c.card.hp }); }
    c.uid = uid; c.shade = false;
    this.handsOf[side].push(c);
    this.layHands(380);
  }
  clearSlot(side, slot, obj) { if (this.board[side][slot] === obj) this.board[side][slot] = null; }
  fromHand(side, card) {
    const hand = this.handsOf[side];
    let i = hand.findIndex(c => c.uid === card.uid);
    if (i < 0) i = hand.length - 1;
    const c = i >= 0 ? hand.splice(i, 1)[0] : this.cards.make(null);
    c.shade = true;
    return c;
  }
  pile(side, left) {
    if (!this.piles[side]) { const c = this.piles[side] = this.cards.make(null); c.shade = false; Object.assign(c.p, this.table.deck(side), { pitch: FLAT, flip: Math.PI, s: this.table.deckSize }); }
    const c = this.piles[side];
    c.g.visible = left > 0;
    c.thick = Math.max(1, left * 0.8);
    c.shade = left > 0;
    c.p.y = CT * c.thick * c.p.s / 2 + 0.004;
    return c;
  }

  /* ── Playing ───────────────────────────────────────── */
  /** @param {object[]} events @param {{ foe: object }} match */
  async open(events, match) {
    named(events);
    this.foe = match.foe || { character: 'dad' };
    this.reset();
    this.opening = true;
    const D = gameData.duel, start = events.find(e => e.e === 'start') || {};
    this.hud.players(this.foe, start.carry || D.carry);
    this.hud.turns(start.turns || D.turns, D.revealTurns);
    this.jar.begin(match);
    this.hud.markPips();
    this.hud.intro();
    // every picture is taken, every film baked, behind the first screen
    const ids = new Set(events.flatMap(e => [e.card, e.a && e.a.card, e.b && e.b.card, ...(e.view ? e.view.players.flatMap(p => [...p.hand, ...p.slots, ...p.carried]) : [])]).filter(c => c && c.id && c.kind === 'beast').map(c => c.id));
    for (const id of ids) this.cards.picture(id);
    await this.clock.wait(this.T.intro);
    const until = performance.now() + 3500;
    const came = this.queue;
    this.queue = events.filter(e => e.e === 'fight').slice(0, 1); this.ahead(); this.queue = came;
    while (!(this.cards.pictures.idle && this.ready.idle) && performance.now() < until && !this.dead) await this.clock.wait(60);
    if (this.dead) return;
    this.hud.lift();
    this.opening = false;
    this.queue.unshift(...events); // (before what came meanwhile)
    this.push([]);
  }
  /** The match is decided but its last clips still play: a tap after `endTap` ms (or `endWait` ms of waiting) runs the rest at full speed up to the win. */
  hurryEnd(auto = false) {
    if (!this.endAt || this.rush) return;
    if (!auto && performance.now() - this.endAt < this.T.endTap) return;
    this.rush = true; this.clock.fast = true;
  }
  push(events) {
    named(events);
    if (!this.endAt && events.some(e => e.e === 'win')) { this.endAt = performance.now(); this.rushTimer = setTimeout(() => this.hurryEnd(true), this.T.endWait); }
    this.queue.push(...events);
    if (!this.playing && !this.opening) { this.playing = true; this.run(); }
  }
  async run() {
    while (this.queue.length && !this.dead) {
      const ev = this.queue.shift(), clip = this[`on_${ev.e}`];
      this.clock.fast = this.rush;
      if (this.onClip) this.onClip(ev); // (lesson.js)
      if (ev.e !== 'fight') { this.ready.want(ev.card); this.ahead(); }
      if (ev.e === 'turn') this.jar.turn();
      if (clip) { try { await clip.call(this, ev, this.queue[0]); } catch (e) { console.error('duel clip', ev.e, e); } }
      try { this.jar.moment(ev); } catch (e) { console.error('duel jar', e); }
      this.guardBoard();
    }
    this.playing = false;
    if (!this.dead && this.onIdle) this.onIdle(); // (play.js: the player's hand again)
  }

  /**
   * After every clip: a card on the board with no move on its way and not at its slot's place (a move cut short, an event
   * that came early, a clip that threw) goes there at once. Whatever a clip did, the next one starts from a tidy table.
   */
  guardBoard() {
    if (this.dead || this.duo || this.bare) return;
    this.board.forEach((row, side) => row.forEach((c, slot) => {
      if (!c || c.goal || c.p.s < 0.5) return;
      const at = this.table.slot(side, slot), p = c.p;
      if (Math.abs(p.x - at.x) > 0.02 || Math.abs(p.z - at.z) > 0.02 || Math.abs(p.y - at.y) > 0.02) { Object.assign(p, { x: at.x, y: at.y, z: at.z }); this.snapped = (this.snapped || 0) + 1; }
    }));
  }

  /* ── One clip an event ─────────────────────────────── */
  async on_start(ev) {
    this.first = ev.side;
    this.mood.music();
    for (const s of [0, 1]) this.pile(s, ev.deck[s]);
    await this.clock.wait(250);
    if (!ev.help) return;
    // (one of two friends is helped: home-friends)
    const me = ev.help.side === 0;
    snd(me ? 'fanfare' : 'alarm');
    this.shout(t(me ? 'duel.aid_me' : `duel.aid_${Math.min(5, ev.help.n)}`), me ? 'moc' : 'hoa');
    await this.clock.wait(this.T.help);
    this.hud.hush();
  }
  /** (a match come back to) Everything where it is now, at once. */
  async on_back({ view }) {
    this.dealt = true;
    view.players.forEach((p, side) => {
      const put = k => { const c = this.cards.make(k); c.uid = k.uid; if (k.id) { c.set(k); this.ready.want(k); } return c; };
      this.pile(side, p.deck);
      p.slots.forEach((u, slot) => { if (u) { const c = this.board[side][slot] = put(u); c.shade = true; if (side === 0) c.own(); if (u.shield) this.helmet(c); Object.assign(c.p, this.table.slot(side, slot), { pitch: FLAT, flip: u.up ? 0 : Math.PI, roll: 0, s: 1 }); } });
      for (const k of p.hand) this.handsOf[side].push(put(k));
      this.carried[side] = p.carried.map(c => c.id);
      this.hud.cages(side, p.carried.map(c => this.cards.picture(c.id)));
      this.hud.eggs(side, p.eggs);
    });
    this.hud.turn(view.side, view.turn);
    this.layHands(0);
    await this.clock.wait(250);
  }
  async on_turn(ev) {
    this.hud.turn(ev.side, ev.turn);
    this.budget.newTurn(ev.turn); this.v3.side = ev.side;
    this.spent = 0; // (ms of fighting shown this turn)
    this.dealt = true;
    if (!this.v3.saw && ev.left === gameData.duel.revealTurns && ev.side === this.first && ev.left > 0) { this.hud.say(t('duel.lastTurns'), 'fire', 1100); snd('alarm'); await this.clock.wait(800); }
    await this.clock.wait(this.T.turn);
  }
  async on_eggs(ev) {
    let n = 0;
    for (const g of ev.got || []) if (g.slot !== undefined) {
      const at = this.table.slot(ev.side, g.slot), s = this.stage.toScreen(at.x, 0.1, at.z), c = this.board[ev.side][g.slot];
      this.hud.flyEgg(s.x, s.y, ev.side, 520 / this.speed);
      if (c) c.move(this.clock, { s: 1.08 }, 90).then(() => c.move(this.clock, { s: 1 }, 110));
      n++;
    }
    if (n) { snd('duel_egg'); await this.clock.wait(this.T.egg); }
    this.hud.eggs(ev.side, ev.now);
  }
  async on_draw(ev) {
    const pile = this.pile(ev.side, (ev.left || 0) + 1), c = this.cards.make(ev.card);
    c.uid = ev.card.uid;
    Object.assign(c.p, pile.p, { y: pile.p.y * 2 + 0.1, flip: Math.PI });
    this.handsOf[ev.side].push(c);
    this.pile(ev.side, ev.left || 0);
    snd('duel_draw');
    const ms = this.dealt ? this.T.draw : this.T.draw * 0.75;
    this.layHands(ms);
    await this.clock.wait(this.dealt ? ms * 0.9 : ms * 0.5);
  }
  async on_play(ev) {
    const c = this.fromHand(ev.side, ev.card), slot = this.table.slot(ev.side, ev.slot);
    c.uid = ev.card.uid;
    if (ev.card.id) c.set(ev.card);
    if (ev.side === 0 && ev.card.id) c.own();
    this.board[ev.side][ev.slot] = c;
    this.hud.eggs(ev.side, ev.now);
    this.layHands(240);
    const ms = this.T.play, flip = ev.up ? 0 : Math.PI;
    await c.move(this.clock, { x: slot.x, z: slot.z, y: 0.95, pitch: FLAT, flip, roll: 0, s: 1.14 }, ms * 0.62, { ease: E.out });
    await c.move(this.clock, { y: slot.y, s: 1 }, ms * 0.22, { ease: E.in });
    snd('duel_cop'); if (ev.side === 0) vibe('place'); // (card rules v3: wood on wood, a tiny squash, a buzz)
    squashCard(this.clock, c, 0.16, 50, 130);
    this.stage.kick(ev.up ? 0.045 : 0.02);
    this.fx.puffs(slot.x, slot.z + 0.2, { count: ev.up ? 9 : 5, spread: 0.85, base: 0.04, y: 0.08, rise: 0.3, color: 0xe8d2a6, dur: 0.5 });
    await c.move(this.clock, { y: slot.y + 0.1, roll: 0.03 }, ms * 0.12, { ease: E.out });
    await c.move(this.clock, { y: slot.y, roll: 0 }, ms * 0.12, { ease: E.in });
    if (!ev.up) { await this.clock.wait(160); await c.move(this.clock, { roll: 0.07 }, 70); await c.move(this.clock, { roll: -0.06 }, 80); await c.move(this.clock, { roll: 0 }, 70); }
    await this.clock.wait(this.T.gap);
  }
  async flipUp(ev) {
    const c = this.cardAt(ev.side, ev.slot, ev.card);
    c.set(ev.card);
    snd('duel_flip');
    await c.move(this.clock, { flip: 0 }, this.T.flip, { arc: 0.7, ease: E.back });
    c.p.y = this.table.slot(ev.side, ev.slot).y;
  }
  async on_turnup(ev) { await this.flipUp(ev); await this.clock.wait(this.T.gap); }
  async on_bare(ev) { await this.flipUp(ev); }
  async on_reveal(ev, next) { if (next && next.e === 'fight') { const c = this.cardAt(ev.side, ev.slot, ev.card); c.set(ev.card); } else await this.flipUp(ev); } // (a fight turns its cards itself)
  async on_peek(ev) {
    const c = this.cardAt(ev.on.side, ev.on.slot, ev.card), g = this.after3;
    this.after3 = null;
    const mine = !!(ev.card && ev.card.id);
    if (mine) c.set(ev.card);
    const y = this.table.slot(ev.on.side, ev.on.slot).y;
    await c.move(this.clock, { y: 0.75, pitch: mine ? -0.95 : -1.2, flip: mine ? 0 : Math.PI, s: 1.15 }, 300);
    await this.clock.wait(mine ? 750 : 300);
    await c.move(this.clock, { y, pitch: FLAT, flip: Math.PI, s: 1 }, 260);
    if (g) { await this.clock.run(260, k => { g.position.x -= k * 0.2; g.position.y += k * 0.1; }); g.free(); }
  }
  async on_use(ev) {
    const c = this.fromHand(ev.side, ev.card), loot = ev.fx.find(f => f.op === 'steal');
    this.hud.eggs(ev.side, ev.now - (loot ? loot.n : 0)); // (what it steals: once it is stolen)
    this.layHands(240);
    await bait(this, ev, c);
    if (ev.card.id !== 'spyglass') await this.clock.wait(this.T.gap);
  }
  async on_hunt(ev) {
    const c = this.board[ev.side][ev.from], a = this.table.slot(ev.side, ev.from), b = this.table.slot(1 - ev.side, ev.to), target = this.board[1 - ev.side][ev.to];
    if (!c) return;
    const T = this.T.aim;
    snd('charge');
    this.fx.ring(b.x, b.z, { color: 0xe8402c, from: 1.15, to: 0.55, dur: 0.5, y: 0.2, width: 0.2 });
    await c.move(this.clock, { y: 0.45, s: 1.1 }, T * 0.35, { ease: E.out });
    if (target) target.move(this.clock, { roll: 0.06 }, 70).then(() => target.move(this.clock, { roll: -0.06 }, 80)).then(() => target.move(this.clock, { roll: 0 }, 70));
    this.fx.ring(b.x, b.z, { color: 0xe8402c, from: 1.15, to: 0.55, dur: 0.4, y: 0.2, width: 0.25 });
    await c.move(this.clock, { x: a.x - (b.x - a.x) * 0.06, z: a.z - (b.z - a.z) * 0.1 }, T * 0.25, { ease: E.out });
    snd('duel_dash');
    await c.move(this.clock, { x: a.x + (b.x - a.x) * 0.55, z: a.z + (b.z - a.z) * 0.55, y: 0.7 }, T * 0.28, { ease: E.in });
    this.stage.kick(0.05);
    c.move(this.clock, { ...a, s: 1 }, T * 0.4);
  }
  on_fight(ev) { return fight(this, ev); }
  on_carry(ev) { this.carried[ev.side].push(ev.card.id); return carry(this, ev); }
  on_trap(ev) { return trap(this, ev); }
  on_combo(ev) { return showCombo(this, ev); }
  on_perk(ev) { return showPerk(this, ev); }
  /** A big combo is held: its beasts light up; ready, they do again. */
  async on_charge(ev) {
    this.ready.wantCombo(ev.id);
    for (const s of ev.slots) { const at = this.table.slot(ev.side, s), c = this.board[ev.side][s]; this.fx.ring(at.x, at.z, { color: ev.side ? 0xff5a3c : 0xffd23f, from: 1.3, to: 0.6, dur: 0.5, y: 0.2, width: 0.2 }); if (c) c.move(this.clock, { y: at.y + 0.3 }, 160, { ease: E.out }).then(() => c.move(this.clock, { y: at.y }, 180, { ease: E.in })); }
    snd('duel_glow');
    if (ev.ready) { await this.clock.wait(this.T.charge * 0.5); return; }
    this.hud.say(ev.side ? t('duel.beware') : comboName(ev.id), ev.side ? 'fire' : '', this.T.charge * 1.4);
    await this.clock.wait(this.T.charge);
  }
  async on_uncharge(ev) { this.hud.say(t('duel.comboBroken'), ev.side ? '' : 'lose', 620); snd('poof'); await this.clock.wait(420); }
  /** A beast caught comes back to its owner's hand. */
  async on_saved(ev) {
    const foe = 1 - ev.side, list = this.carried[foe], i = list.lastIndexOf(ev.card.id), at = this.hud.plateAt(foe), p = this.stage.groundAt('board', at.x, at.y);
    if (i >= 0) list.splice(i, 1);
    this.hud.cages(foe, list.map(id => this.cards.picture(id)));
    const c = this.cards.make(ev.card);
    c.uid = ev.card.uid;
    Object.assign(c.p, { x: p.x * 0.9, z: p.z * 0.95, y: 0.4, pitch: FLAT, flip: 0, s: 0.3 });
    this.handsOf[ev.side].push(c);
    snd('kart_ding');
    this.layHands(this.T.saved * 0.8);
    await this.clock.wait(this.T.saved);
  }
  /** The machine's taunt, thrown while the show goes on (`onSticker`: stickers.js). */
  on_sticker(ev) { if (this.onSticker) this.onSticker(ev); }
  async on_showdown() { this.hud.say(t('duel.showdown'), 'fire', 1300); snd('alarm'); await this.clock.wait(1100); }
  on_rob(ev) { return rob(this, ev); }
  on_raid(ev) { return raid(this, ev); }
  /** (`onWin`: a hunt's victory, prize.js) */
  async on_win(ev) {
    clearTimeout(this.rushTimer); this.rush = false; this.clock.fast = false; // (the win itself is shown in full)
    const drawn = ev.side === null || ev.side === undefined || ev.why === 'draw';
    this.mood.heart(false); Score.stop(1800);
    this.mood.spot(false); this.mood.to(1, 600); // (the last act left its orange sky, sun and table tint on the scene: the end screens are lit as in act 1)
    for (const p of this.hud.plates) p.el.classList.remove('v3-one');
    if (!drawn) { await this.endFinisher(); feel(this, 'win', ev.side); }
    return this.onWin ? this.onWin(ev) : null;
  }

  /* ── The end of it ─────────────────────────────────── */
  /** Bare table again, for another match. */
  reset() {
    this.clock.stop();
    this.clock = new Clock();
    this.clock.speedTo(this.speed, 0);
    for (const b of [...this.beasts]) b.free();
    for (const p of [...this.people]) p.free();
    this.beasts.clear(); this.people.clear();
    for (const c of [...this.cards.all]) c.free();
    putAway();
    if (this.act) { this.act.over(); this.act = null; }
    this.endRoom = 0;
    if (this.result) this.result.free();
    this.jar.free();
    this.empty();
    this.mood.set(1); this.mood.spot(false); Score.stop(400);
    this.dealt = false;
    this.hud.reset();
    if (this.table) { this.table.rays(null); this.table.painting.name(1); }
    this.duo = null;
    if (this.stage.views.board) this.stage.look('board');
  }
  free() {
    this.dead = true;
    this.reset();
    this.clock.stop();
    this.stage.stop();
    this.cards.free(); this.table.free(); this.shapes.free(); this.cutin.free(); if (this.skillV) this.skillV.dispose(); freePaints(); freeFlocks(); freeProps();
    this.mood.free();
    this.hud.free();
  }
  /** (dev: what is on screen) */
  get stats() { return { calls: this.stage.engine.drawStats(), cards: this.cards.all.size, beasts: this.beasts.size, queue: this.queue.length }; }
}
Object.assign(Show.prototype, V3);
export { nameOf };
