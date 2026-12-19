/**
 * The duel's screen over the table: the two players (face, animals carried, eggs), the turn pips, ×1 / ×2 and close,
 * the fighters' health, the numbers and words that fly. It shows what it is told; it works nothing out.
 */
import gameData from '@shared/game-data';
import { el, btn } from '../../ui/dom.js';
import { pixelIcon } from '../../ui/icons.js';
import { drawAvatar } from '../../ui/avatar.js';
import { Registry } from '../../engine/registry.js';
import { Profile } from '../profile-state.js';
import { app } from '../player.js';
import { Settings } from '../settings.js';
import { dressLook, outfitOf } from '../wear.js';
import { t, shownName } from '../../i18n.js';
import { assetUrl } from '../../ui/asset-url.js';
import { Ring } from './ring.js';
import { coverCalm, coverDown } from './cover.js';
import { FIT, SHOUT, fitShout } from './shout.js';

const FOE_MS = 6000;   // how long the machine's line runs: its moves play in about this time (the next turn stops it)
const LAY = { wide: false, u: 1, left: 0, right: 0, labelTop: 154, cornerBottom: 0, popTop: 120 };

function eggIcon() {
  const i = el('i', 'du-egg');
  return i;
}

/** The painted ground of the first screen (two sizes, one for each way up): fetched at once, used when it is there. */
const vsPic = new Image();
const vsFile = () => (window.matchMedia('(orientation: portrait)').matches ? assetUrl('duel/vs-doc.webp') : assetUrl('duel/vs-ngang.webp'));
const vsReady = () => { if (!vsPic.src.endsWith(vsFile())) { vsPic.src = vsFile(); return false; } return vsPic.complete && vsPic.naturalWidth > 0; };
vsPic.src = vsFile();
/** Where the way out of the end screen leads: the zoo, a friend's home (visiting), or my own home. */
const homeKey = () => (document.body.classList.contains('in-plaza') ? 'duel.toZoo' : document.body.classList.contains('visiting') ? 'duel.toFriend' : 'duel.home');

export class Hud {
  constructor({ close, tap, speed, again }) {
    const root = this.root = el('section', 'duel');
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-label', t('duel.title'));
    this.lay = { ...LAY };
    this.area = el('div', 'du-area');
    this.tap = tap;
    this.area.addEventListener('pointerdown', tap);
    this.plates = [this.plate('me'), this.plate('foe')];
    this.pips = el('div', 'du-pips');
    const keys = el('div', 'du-keys');
    this.speed = btn('×1', () => { this.speed.textContent = `×${speed()}`; }, 'du-key');
    this.speed.setAttribute('aria-label', t('duel.speed'));
    this.shut = btn('✕', close, 'du-key');
    this.shut.setAttribute('aria-label', t('duel.close'));
    keys.append(this.speed, this.shut);
    this.floor = el('div', 'du-floor');   // what hangs over the world: health, numbers
    this.word = el('div', 'du-word'); this.name = el('b', 'du-shout'); this.name.hidden = true; this.flash = el('div', 'du-flash'); this.rim = el('div', 'du-rim');
    this.veil = el('div', 'du-veil');
    this.over = el('div', 'du-over');
    this.over.hidden = true;
    this.over.append(btn(t('duel.again'), again, 'gp-btn du-main'), btn(t('duel.home'), close, 'gp-btn'));
    this.bars = [this.bar(), this.bar()];
    root.append(this.area, this.floor, this.plates[0].el, this.plates[1].el, this.pips, keys, this.flash, this.rim, this.word, this.name, this.over, this.veil);
    document.body.append(root);
  }
  plate(who) {
    const e = el('div', `du-plate du-${who}`), face = el('canvas', 'du-face'), photo = el('span', 'du-photo'), side = el('div', 'du-side');
    const name = el('b', 'du-name'), row = el('div', 'du-row'), carried = el('span', 'du-carried'), eggs = el('span', 'du-eggs'), n = el('b', '', '0');
    eggs.title = t('duel.eggs'); carried.title = t('duel.carried');
    eggs.append(eggIcon(), n);
    row.append(eggs, carried);
    side.append(name, row);
    photo.append(face);
    e.append(photo, side);
    const ring = new Ring(photo, e, face);
    return { el: e, ring, face, name, carried, eggs, n, count: 0 };
  }
  /** The screen's shape: how big the buttons are (u), and the free strips the fight must keep clear. */
  layout(l) {
    this.lay = { ...LAY, ...l };
    this.w = this.root.clientWidth;
    for (const b of this.bars) b.px = null;
    this.root.classList.toggle('wide', !!l.wide);
    this.root.style.setProperty('--u', l.u);
  }
  /** Who plays: their faces and names. */
  players(foe, carry) {
    const me = Registry.characters.get(app.character) || [...Registry.characters.values()][0], other = Registry.characters.get(foe.character) || [...Registry.characters.values()][1] || me;
    const p = Profile.state;
    const draw = (c, look) => { try { drawAvatar(c, look, 4); } catch (e) { console.error(e); } };
    this.looks = [p ? dressLook(me.look, outfitOf(p.equipped), p.hair && p.hair.worn) : me.look, foe.worn || foe.hair ? dressLook(other.look, foe.worn && outfitOf(foe.worn), foe.hair) : other.look];
    this.snaps = [null, null]; this.vs = [null, null]; this.gen = (this.gen || 0) + 1;
    // the 2D face stands in until the real person's picture (outfit, hair, Phong cách: portrait.js) lands; a mood's own face is drawn flat
    this.redraw = side => {
      const c = this.plates[side].face, snap = this.snaps[side], flat = !snap || this.looks[side].face;
      c.classList.toggle('snap', !flat);
      if (flat) draw(c, this.looks[side]); else { c.width = snap.width; c.height = snap.height; c.getContext('2d').drawImage(snap, 0, 0); }
    };
    this.redraw(0); this.redraw(1);
    this.pictured(0, app.character, true, 0xbfe0f2);
    this.pictured(1, foe.character, foe.worn || foe.hair ? foe : null, 0xf2c9b4);
    this.plates[0].name.textContent = (app.playerName || '').replace(/^\[[^\]]*\]\s*/, '') || t('duel.me');
    this.plates[1].name.textContent = (foe.key && t(foe.key)) || shownName(foe.name) || t('duel.neighbour');
    for (const pl of this.plates) { pl.carried.replaceChildren(...Array.from({ length: carry }, () => el('i', 'du-cage'))); pl.count = 0; pl.n.textContent = '0'; }
  }
  /** Ask for a side's real picture (once it lands: its plate, and its VS canvas if one is up). */
  pictured(side, id, who, bg, c = null) {
    if (!this.portrait) return;
    const gen = this.gen;
    this.portrait(id, who, bg).then(snap => {
      if (!snap) return;
      if (c) { if (c.isConnected) { this.paintFace(c, snap); c.classList.add('snap'); } return; }
      if (gen !== this.gen) return; // (another match was dealt meanwhile)
      this.snaps[side] = snap; this.redraw(side);
      if (this.vs[side] && this.vs[side].isConnected) { this.paintFace(this.vs[side], snap); this.vs[side].classList.add('snap'); }
    });
  }
  paintFace(c, src) { c.width = src.width; c.height = src.height; c.getContext('2d').drawImage(src, 0, 0); }
  turns(n, last) {
    this.pips.title = t('duel.turns');
    this.pips.replaceChildren(...Array.from({ length: n }, (_, i) => el('i', i >= n - last ? 'late' : '')));
  }
  turn(side, n) {
    this.stretch(n);
    [...this.pips.children].forEach((c, i) => { c.classList.toggle('on', i === n - 1); c.classList.toggle('done', i < n - 1); });
    this.plates.forEach((p, s) => { p.el.classList.toggle('turn', s === side); if (s !== side) p.ring.stop(); });
    if (side === 1) this.theirs(FOE_MS);
  }
  /** Card rules v3: pips for turns past the end (overtime) are added, red; `n` = the turn that must have a pip. */
  stretch(n) { while (this.pips.children.length < n) this.pips.append(el('i', 'late ot')); }
  /** Card rules v3: each pip wears its act (game-data duelStage.actFrom). */
  markPips() { const from = gameData.duelStage.actFrom; [...this.pips.children].forEach((p, i) => { const a = from.filter(f => i + 1 >= f).length; p.dataset.act = a; }); }
  /**
   * (a played match) My turn ends by itself in `ms` (the shows' length included): the line starts when I may act (`mine`); null / 0: no limit.
   * `theirs` (a match with a person): it is the other's turn that ends then; their line runs while nothing is shown (`theirs()`).
   */
  deadline(ms, theirs = false) {
    this.foeUntil = theirs && ms > 0 ? performance.now() + ms : 0;
    if (theirs) { this.live = ms > 0; this.plates[0].ring.stop(); this.plates[1].ring.hold(); return; }
    this.until = ms > 0 ? performance.now() + ms : 0;
    this.live = ms > 0;
    if (!this.live) this.plates.forEach(p => p.ring.stop());
    else this.plates[0].ring.hold();   // (it stands still while the show plays)
  }
  /** I may act now: my line runs for what is left of the turn (full when the show took none of it). */
  mine() {
    const left = this.until - performance.now();
    if (!this.live || !(left > 0) || !this.plates[0].el.classList.contains('turn')) return;
    this.plates[0].ring.run(left / (gameData.duel.turnSeconds * 1000), left, true);
  }
  /** The other side thinks while its moves play: its line runs for as long as they take (`ms`, at most a turn); a person's, for what is left of their turn. */
  theirs(ms) {
    if (!this.live) return;
    const turn = gameData.duel.turnSeconds * 1000, left = this.foeUntil - performance.now();
    if (this.foeUntil) { if (left > 0 && this.plates[1].el.classList.contains('turn')) this.plates[1].ring.run(left / turn, left, false); return; }
    if (ms > 0) this.plates[1].ring.run(1, Math.min(ms, turn), false);
  }
  eggs(side, n) {
    const p = this.plates[side];
    p.n.textContent = n;
    p.eggs.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.35)' }, { transform: 'scale(1)' }], { duration: 240 });
  }
  /** How a player takes it: another face for `ms` (ui/avatar.js's), a hop or a shake, a few words by it. */
  mood(side, { face, move, say }, ms) {
    const pl = this.plates[side], photo = pl.el.firstChild;
    if (!this.looks) return;
    clearTimeout(pl.timer);
    pl.el.querySelectorAll('.du-cry').forEach(e => e.remove());
    const was = this.looks[side];
    if (face) { this.looks[side] = { ...was, face }; this.redraw(side); this.looks[side] = was; }
    if (say) this.cry(side, say).style.animationDelay = '0s';
    pl.el.classList.toggle('teary', face === 'crying');
    pl.timer = setTimeout(() => { this.redraw(side); pl.el.classList.remove('teary'); pl.el.querySelectorAll('.du-cry').forEach(e => e.remove()); }, ms);
    if (move === 'hop') photo.animate([{ transform: 'none' }, { transform: 'translateY(-13px) scale(1.14) rotate(-6deg)' }, { transform: 'none' }, { transform: 'translateY(-9px) scale(1.1) rotate(6deg)' }, { transform: 'none' }], { duration: ms * 0.5, iterations: 2, easing: 'ease-in-out' });
    else if (move === 'shake') photo.animate([-1, 1, -1, 1, -1, 1, 0].map(x => ({ transform: `translateX(${x * 4}px) rotate(${x * 3}deg) scale(${x ? 0.94 : 1})` })), { duration: ms * 0.8 });
  }
  /** A combo makes sport of a portrait: knocked off the screen | turned round | shaken | dropped. */
  plateGag(side, what, ms) {
    const e = this.plates[side].el, at = getComputedStyle(e).transform, base = at === 'none' ? '' : at, way = side === 0 ? 1 : -1, f = s => ({ transform: `${s} ${base}` });
    const frames = {
      knock: [f(''), { ...f('translate(-12px,0) rotate(6deg)'), offset: 0.06 }, { ...f(`translate(-340px,${way * 30}px) rotate(-50deg)`), offset: 0.34 }, { ...f(`translate(-340px,0)`), offset: 0.68 }, f('')],
      spin: [f(''), f('rotate(380deg) scale(1.15)'), f('rotate(720deg)')],
      shake: Array.from({ length: 9 }, (_, i) => f(i === 8 ? '' : `translate(${i % 2 ? 7 : -7}px,${i % 3 ? 3 : -3}px) rotate(${i % 2 ? 4 : -4}deg)`)),
      drop: [f(''), { ...f('rotate(24deg)'), offset: 0.15 }, { ...f('rotate(14deg)'), offset: 0.25 }, { ...f(`rotate(30deg) translate(0,${way * 260}px)`), offset: 0.5 }, { ...f(`translate(0,${way * 260}px)`), offset: 0.7 }, f('')],
    }[what];
    if (frames) e.animate(frames, { duration: ms, easing: 'ease-in-out' });
  }
  /** The screen's edge, red for a moment. */
  edge(colour, ms) {
    this.rim.style.setProperty('--rim', colour);
    this.rim.animate([{ opacity: 0 }, { opacity: 1, offset: 0.15 }, { opacity: 0 }], { duration: ms, easing: 'ease-out' });
  }
  /** Coins jump out round a player's face. */
  coins(side, n, ms) {
    const at = this.plateAt(side), x = at.x, y = at.y;
    for (let i = 0; i < n; i++) {
      const e = pixelIcon('coin'), a = (i / n) * Math.PI * 2, dx = Math.cos(a) * (46 + (i % 3) * 22), up = 60 + (i % 4) * 18;
      e.classList.add('du-coin');
      this.floor.append(e);
      e.animate([{ transform: `translate(${x}px,${y}px) scale(.4)` }, { transform: `translate(${x + dx * 0.7}px,${y - up}px) scale(1.2)`, offset: 0.45 }, { transform: `translate(${x + dx}px,${y + 26}px) scale(.9)`, opacity: 1, offset: 0.9 }, { transform: `translate(${x + dx}px,${y + 34}px) scale(.8)`, opacity: 0 }], { duration: ms, delay: i * 18, fill: 'backwards', easing: 'ease-out' }).finished.then(() => e.remove(), () => e.remove());
    }
  }
  /** What a player says at the end, in a bubble by the face. */
  cry(side, text) { const e = el('b', 'du-cry', text); this.plates[side].el.append(e); return e; }
  /** An egg flies from a spot on the screen to a player's plate. */
  flyEgg(x, y, side, ms) {
    const e = eggIcon(), r = this.plates[side].eggs.getBoundingClientRect(), o = this.root.getBoundingClientRect();
    e.classList.add('fly');
    this.floor.append(e);
    const tx = r.left - o.left + 10, ty = r.top - o.top + 10;
    e.animate([{ transform: `translate(${x}px,${y}px) scale(.4)` }, { transform: `translate(${x}px,${y - 34}px) scale(1.5)`, offset: 0.4 }, { transform: `translate(${tx}px,${ty}px) scale(.9)` }], { duration: Math.max(200, ms), easing: 'ease-in-out' }).finished.then(() => e.remove(), () => e.remove());
  }
  /** The n-th animal carried home. `picture`: a canvas. */
  carry(side, n, picture) {
    const c = this.plates[side].carried.children[n - 1];
    if (!c) return;
    c.classList.add('on');
    if (picture) { const k = document.createElement('canvas'); k.width = k.height = 64; k.getContext('2d').drawImage(picture, 0, 0, 64, 64); c.replaceChildren(k); }
    c.animate([{ transform: 'scale(2.4) rotate(-12deg)' }, { transform: 'scale(1)' }], { duration: 420, easing: 'cubic-bezier(.3,1.6,.5,1)' });
  }
  /** The animals carried home, all of them anew (one was taken back). */
  cages(side, pictures) {
    [...this.plates[side].carried.children].forEach(c => { c.classList.remove('on'); c.replaceChildren(); });
    pictures.forEach((p, i) => this.carry(side, i + 1, p));
  }
  /** Where a player's plate is on the screen. */
  plateAt(side) { const r = this.plates[side].el.getBoundingClientRect(), o = this.root.getBoundingClientRect(); return { x: r.left - o.left + r.width / 2, y: r.top - o.top + r.height / 2 }; }

  /* ── Over the beasts ─────────────────────────────── */
  bar() {
    const e = el('div', 'du-hp'), name = el('b', 'du-hpname'), track = el('span', 'du-track'), fill = el('i'), n = el('b', 'du-hpn');
    track.append(fill);
    const row = el('div', 'du-hprow');
    row.append(pixelIcon('heart'), n, track);
    e.append(name, row);
    e.hidden = true;
    this.floor.append(e);
    return { el: e, name, fill, n, of: 1 };
  }
  fighter(i, name, hp, max, colour) {
    const b = this.bars[i];
    b.name.textContent = name; b.of = max || 1; b.el.hidden = false;
    b.el.style.setProperty('--el', colour);
    this.hp(i, hp, true);
  }
  hp(i, hp, quiet) {
    const b = this.bars[i];
    b.n.textContent = hp; b.fill.style.width = `${Math.max(0, hp / b.of * 100)}%`;
    b.fill.classList.toggle('low', hp / b.of < 0.35);
    if (!quiet) b.el.animate([{ transform: `${b.at || ''} rotate(-3deg) scale(1.12)` }, { transform: `${b.at || ''} rotate(2deg)` }, { transform: b.at || 'none' }], { duration: 220 });
  }
  place(i, x, y) {
    // each keeps to its own half of the screen; up by the plates and the buttons, between them
    const b = this.bars[i], L = this.lay, w = this.w, mid = w / 2, hw = 72 * L.u, up = Math.max(L.labelTop, y), inset = hw + 8 + (up < L.cornerBottom ? L.left : 0);
    const X = i === 0 ? Math.min(Math.max(inset, x), Math.max(inset, mid - hw - 4)) : Math.max(Math.min(w - inset, x), Math.min(w - inset, mid + hw + 4));
    const px = Math.round(X), py = Math.round(up);
    if (px === b.px && py === b.py) return;
    b.px = px; b.py = py;
    b.at = `translate(${px}px,${py}px) translate(-50%,-100%) scale(${L.u})`;
    b.el.style.transform = b.at;
  }
  hideBars() { for (const b of this.bars) b.el.hidden = true; }
  /** A number or a short word that jumps off a spot. */
  pop(x, y, text, cls = '', mult = 1) {
    const e = el('b', `du-num ${cls}`, text), dx = (Math.random() - 0.5) * 40, room = Math.min(this.w / 2, (20 + text.length * 17) * this.lay.u);
    x = Math.max(room, Math.min(this.w - room, x)); y = Math.max(this.lay.popTop, y);
    this.floor.append(e);
    const k = this.lay.u * mult * (room < this.w / 2 ? 1 : Math.min(1, this.w * 0.9 / (e.offsetWidth * this.lay.u))); // (a long one: no wider than the screen)
    const peak = 1.45 * (mult > 1 ? 1.2 : 1); // (a big blow's number pops harder)
    const at = (px, py, s) => `translate(${x + px}px,${y + py}px) translate(-50%,-50%) scale(${s * k})`;
    e.animate([{ transform: at(0, 0, 0.3), opacity: 0 }, { transform: at(dx * 0.4, -26, peak), opacity: 1, offset: 0.18 }, { transform: at(dx * 0.6, -34, 1), opacity: 1, offset: 0.6 }, { transform: at(dx, -70, 0.9), opacity: 0 }], { duration: 900, easing: 'ease-out' }).finished.then(() => e.remove(), () => e.remove());
  }
  /** The big word across the middle. */
  say(text, cls = '', ms = 800) {
    const w = this.word;
    this.fit(text, `du-word ${cls}`);
    w.animate([{ transform: 'translate(-50%,-50%) scale(3) rotate(-8deg)', opacity: 0 }, { transform: 'translate(-50%,-50%) scale(.92) rotate(-4deg)', opacity: 1, offset: 0.22 }, { transform: 'translate(-50%,-50%) scale(1) rotate(-4deg)', opacity: 1, offset: 0.78 }, { transform: 'translate(-50%,-58%) scale(1.06) rotate(-4deg)', opacity: 0 }], { duration: ms, easing: 'ease-out' });
  }
  /** The word stays (the end). */
  keep(text, cls) { const w = this.word; w.getAnimations().forEach(a => a.cancel()); this.fit(text, `du-word stay ${cls}`); }
  /**
   * A name is shouted: big over the middle, then it hops up onto `sign` (the painted board's face on the screen, px) and
   * stays; without one, onto a wooden ribbon at the top. A long one goes in two lines. Read in time whatever the show under it (SHOUT.stay at least).
   */
  shout(text, cls, sign) {
    const e = this.name, { w, lay } = this;
    clearTimeout(this.hushing);
    e.getAnimations().forEach(a => a.cancel());
    e.className = `du-shout ${cls}`; e.hidden = false; e.style.fontSize = '';
    this.shouted = { at: performance.now(), text };
    const type = parseFloat(getComputedStyle(e).fontSize), g = this.pen || (this.pen = document.createElement('canvas').getContext('2d'));
    g.font = `italic 900 ${type}px ${getComputedStyle(e).fontFamily}`;
    const { lines, px } = fitShout(text.toUpperCase(), s => g.measureText(s).width / type, w, type);
    e.textContent = lines.join('\n'); e.style.fontSize = `${px}px`;
    const y = this.root.clientHeight * (lay.wide ? 0.36 : 0.58), big = k => `translate(${w / 2}px,${y}px) translate(-50%,-50%) rotate(-4deg) scale(${k})`;
    e.style.transform = big(1);
    e.animate([{ transform: big(2.2), opacity: 0 }, { transform: big(0.94), opacity: 1, offset: 0.4 }, { transform: big(1) }], { duration: SHOUT.big, easing: 'ease-out' }).finished.then(() => {
      // (up there it is in one line again)
      e.textContent = text;
      const to = this.shoutSpot(e, sign), from = big(Math.min(1, w * FIT / e.offsetWidth));
      e.style.transform = to;
      e.animate([{ transform: from }, { transform: to }], { duration: SHOUT.hop, easing: 'cubic-bezier(.5,0,.3,1.25)' });
    }, () => {});
  }
  /** Where a shouted name stays: on the sign (it may stand out of it a little), else on the ribbon. */
  shoutSpot(e, sign) {
    const { w, lay } = this, W = e.offsetWidth, H = e.offsetHeight;
    e.classList.toggle('ribbon', !sign);
    const box = sign ? { x: sign.x, y: sign.y, w: Math.min(w * 0.9, sign.w * 1.3), h: sign.h * 1.3 } : { x: w / 2, y: (lay.wide ? 30 : 84) * lay.u, w: w * (lay.wide ? 0.44 : 0.8), h: 40 * lay.u };
    return `translate(${box.x}px,${box.y}px) translate(-50%,-50%) scale(${Math.min(1, box.w / W, box.h / H)})`;
  }
  /** The name goes, once it could be read (`now`: at once). */
  hush(now = false) {
    const s = this.shouted;
    if (!s) return;
    clearTimeout(this.hushing);
    const off = () => { this.shouted = null; this.name.hidden = true; };
    if (now) { off(); return; }
    this.hushing = setTimeout(() => { if (this.shouted !== s) return; this.name.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160 }).finished.then(() => { if (this.shouted === s) off(); }, () => {}); }, Math.max(0, SHOUT.stay - (performance.now() - s.at)));
  }
  /** The screen turned: the name that stays goes to where it stays now. */
  reshout(sign) { if (this.shouted) { const e = this.name; e.getAnimations().forEach(a => a.cancel()); e.style.transform = this.shoutSpot(e, sign); } }
  /** The big word, smaller when it is a long one (a language's) on a narrow screen. */
  fit(text, cls) {
    const w = this.word, most = this.w * FIT;
    w.textContent = text; w.className = cls; w.style.fontSize = '';
    const wide = w.offsetWidth;
    if (wide > most) w.style.fontSize = `${Math.floor(parseFloat(getComputedStyle(w).fontSize) * most / wide)}px`;
  }
  flashOnce(colour, ms = 220, strength = 0.7) {
    if (Settings.get('reduceMotion')) return;
    this.flash.style.background = colour;
    this.flash.animate([{ opacity: Math.min(strength, gameData.duel.show.caps.flash) }, { opacity: 0 }], { duration: ms, easing: 'ease-out' });
  }
  /** The first screen: the two of them, VS. */
  intro(foe) {
    coverCalm(); // (the VS from the tap is up over this one: it lifts with it)
    const v = el('div', 'du-vs'), side = (i, text) => { const d = el('div', `du-vsside s${i}`), c = document.createElement('canvas'), src = this.plates[i].face; this.paintFace(c, src); this.vs[i] = c; d.append(c, el('b', '', text)); return d; };
    v.append(side(1, this.plates[1].name.textContent), el('b', 'du-vsword', 'VS'), side(0, this.plates[0].name.textContent));
    this.veil.replaceChildren(v);
    this.veil.className = 'du-veil on' + (vsReady() ? ' vs' : '');
    if (!this.veil.classList.contains('vs')) vsPic.addEventListener('load', () => { if (this.veil.classList.contains('on') && this.veil.querySelector('.du-vs')) this.veil.classList.add('vs'); }, { once: true }); // (its ground came late: put on, not a brown wait)
  }
  lift() { coverDown(); clearInterval(this.inviteTick); this.veil.className = 'du-veil'; }
  /** A friend is asked to play now (op 'inviting'): the painted VS ground, both faces, a ring of the seconds left, and a way to skip the wait. */
  inviting(d, skip) {
    coverDown(true);
    const reg = Registry.characters, me = reg.get(app.character) || [...reg.values()][0], other = reg.get(d.character) || [...reg.values()][1] || me, p = Profile.state;
    const side = (i, look, text, id, who) => { const s = el('div', `du-vsside s${i}`), c = document.createElement('canvas'); c.width = 48; c.height = 56; try { drawAvatar(c, look, 4); } catch (e) { console.error(e); } s.append(c, el('b', '', text)); this.pictured(i, id, who, i ? 0xf2c9b4 : 0xbfe0f2, c); return s; };
    const v = el('div', 'du-vs du-invite'), ring = el('div', 'du-invring'), left = el('b', '', ''), end = performance.now() + d.ms;
    ring.style.setProperty('--ms', `${d.ms}ms`);
    ring.append(left);
    const tick = () => { const s = Math.max(0, Math.ceil((end - performance.now()) / 1000)); if (left.textContent !== String(s)) left.textContent = String(s); };
    tick(); clearInterval(this.inviteTick); this.inviteTick = setInterval(() => { if (!ring.isConnected) clearInterval(this.inviteTick); else tick(); }, 250);
    const go = btn(t('duel.inviteSkip'), skip, 'gp-btn du-skip');
    v.append(side(1, d.worn || d.hair ? dressLook(other.look, d.worn && outfitOf(d.worn), d.hair) : other.look, shownName(d.name) || t('duel.neighbour'), d.character, d.worn || d.hair ? d : null), el('b', 'du-vsword', 'VS'), side(0, p ? dressLook(me.look, outfitOf(p.equipped), p.hair && p.hair.worn) : me.look, (app.playerName || '').replace(/^\[[^\]]*\]\s*/, '') || t('duel.me'), app.character, true));
    this.veil.replaceChildren(v, el('b', 'du-wait du-invwait', t('duel.inviting', { name: d.name })), ring, go);
    this.veil.className = 'du-veil on inv' + (vsReady() ? ' vs' : '');
  }
  /** The wait for a match: never a bare veil. The painted table is the ground and a few card backs slide onto it (CSS only), the words a small caption under them. */
  waiting(text) {
    const deal = el('div', 'du-deal');
    for (let i = 0; i < 5; i++) deal.append(el('i', ''));
    this.veil.replaceChildren(deal, el('b', 'du-wait du-dealcap', text));
    this.veil.className = 'du-veil on dealing';
  }
  /** (the match is over) The buttons: the way out (it names where it goes), and `again` (what it says; '' = not there). */
  end(again = t('duel.again')) { const b = this.over.firstChild; b.textContent = again; b.hidden = !again; this.over.lastChild.textContent = t(homeKey()); this.over.hidden = false; this.root.classList.add('ended'); this.hideBars(); }
  reset() { this.deadline(null); this.hush(true); for (const p of this.plates) { clearTimeout(p.timer); p.el.classList.remove('teary'); } this.over.hidden = true; this.root.classList.remove('ended', 'fin', 'rs-on', 'lost', 'friend', 'v3-ot'); for (const p of this.plates) p.el.classList.remove('v3-one'); this.root.querySelectorAll('.v3-chip, .v3-act, .v3-clinch, .v3-mult').forEach(e => e.remove()); this.root.querySelectorAll('.du-cry').forEach(e => e.remove()); this.word.className = 'du-word'; this.word.textContent = ''; delete this.word.dataset.sub; this.hideBars(); this.floor.querySelectorAll('.du-num, .fly, .du-coin').forEach(e => e.remove()); }
  free() { coverDown(true); clearInterval(this.tick); for (const p of this.plates) clearTimeout(p.timer); this.root.remove(); }
}
