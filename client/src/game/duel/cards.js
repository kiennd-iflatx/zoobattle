/**
 * The cards: real objects with a thickness (one shared rounded slab, one draw call each) whose face and back are one
 * picture painted on a canvas: the creature, big numbers (white heart, crossed swords, eggs), stars, the painted wood and gold frame
 * in the element's tint with its gem, the painted back (ui/card-*.webp in client/public/duel). The creature's picture is a painting (<id>.webp there) or, without one, one shot of its own 3D model.
 */
import * as THREE from 'three';
import gameData from '@shared/game-data';
import { drawPixelIcon } from '../../ui/icons.js';
import { Settings } from '../settings.js';
import { makeBeast } from './beast.js';
import { pictureUrl, pictureLargeUrl, bigArt, uiUrl } from './art.js';
import { writeTrick } from './trick-face.js';
import { TRICK_ICON, isSpirit } from './pics.js';
import { stached, drawStache, bandaged, drawBandage } from './stache.js';

/** Safari keeps a canvas's pixels (counted against its ~384 MB canvas budget, after which new canvases come out blank until a reload) until the page is collected: a canvas that leaves is emptied at once. */
const releaseCanvas = c => { if (c && c.getContext) c.width = c.height = 0; };
export const releaseTexture = t => { if (t) { t.dispose(); releaseCanvas(t.image); } };
export const CW = 1, CH = 1.36, CT = 0.055;
const W = 256, H = 348, PIC = 256;
let FINE = 1.25; // a face is painted in W × H, this many times as fine (set from the graphics level and the screen: 1 Low, up to 1.5 Medium, up to 2 High)
/** An iPad (Safari: ~384 MB of canvases for the whole page, 2 GB class): its faces stay at the size they were. */
const IPAD = typeof navigator !== 'undefined' && (/iPad/.test(navigator.userAgent) || (/Mac/.test(navigator.platform || '') && navigator.maxTouchPoints > 1));
/** A hand or board card is ~100-120 CSS px wide (phone) and the duel draws at up to 3 pixels per CSS pixel (frame-budget holdRatio): the face is painted about that fine, never more than 2.25 (576 px wide). */
const fineFor = () => { const q = Settings.get('quality'); return q === 'low' ? 1 : Math.min(Math.max(window.devicePixelRatio || 1, 1.25), q === 'medium' || IPAD ? (IPAD ? 1.5 : 1.75) : 2.25); };
/** How many of the 640 px paintings are kept at once (each ~1.6 MB decoded): none on Low, fewer on Medium and an iPad. */
const largeKeep = () => { const q = Settings.get('quality'); return !bigArt() ? 0 : IPAD ? 8 : q === 'medium' ? 12 : 24; };
/** A face's texture: no mip chain (the face is painted at about the size it shows: bilinear stays sharp, a third less memory), the same on WebGL and WebGPU. */
const faceTexture = canvas => { const t = new THREE.CanvasTexture(canvas); t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; return t; };
const ELEMENT = { hoa: ['#e8603c', '#a83a22'], thuy: ['#3f9fdc', '#2a659a'], moc: ['#62ad38', '#3f7420'], kim: ['#d9cfae', '#8d8466'], tho: ['#d09a4c', '#8c5a2e'] };
/** The gem of a rarity (a card of the plain one has none). */
const GEM = { uncommon: '#c9803f', rare: '#7fb6e0', epic: '#a565ea', legendary: '#ffc21f' };
const SKY = { hoa: [0xffdcae, 0xe8a565], thuy: [0xc4e8ff, 0x74badf], moc: [0xdcf2b8, 0x8dbf57], kim: [0xf3eedd, 0xcdc2a0], tho: [0xf6e2b8, 0xcfa162] };
const STONE = { hoa: 'stone_fire', thuy: 'stone_water', moc: 'stone_wood', kim: 'stone_metal', tho: 'stone_rock' };
/** The frame by how rare the card is: [its colour (null: the wood as painted), how much of it, the inner line]. */
const RANK = { common: [null, 0, null], uncommon: ['#b8632a', 0.6, '#d8894a'], rare: ['#6fa8d8', 0.85, '#bfe0ff'], epic: ['#8a3fd0', 0.8, '#d3a6ff'], legendary: ['#ffb400', 0.8, '#fff0a0'] };
const FONT = "900 %spx Nunito, 'Segoe UI', sans-serif";
const font = px => FONT.replace('%s', px);
export const colourOf = el => new THREE.Color((ELEMENT[el] || ELEMENT.tho)[0]);

function rounded(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r);
  g.closePath();
}
function outlined(g, text, x, y, fill, line = '#33210f', width = 9) {
  g.lineJoin = 'round'; g.lineWidth = width; g.strokeStyle = line; g.strokeText(text, x, y);
  g.fillStyle = fill; g.fillText(text, x, y);
}
/** What its stars add round the card (duel.stars, from copies caught again): ★2 a silver line, ★3 a gold one, ★4 gold with
 *  sparks at the corners, ★5 a rainbow with the sparks. */
const STAR_LINE = [null, null, '#e6eef4', '#ffd23f', '#ffd23f'];
function starFrame(g, n) {
  if (!(n >= 2)) return;
  let line = STAR_LINE[Math.min(n, 4)];
  if (n >= 5) { line = g.createLinearGradient(0, 0, W, H); ['#ff7a7a', '#ffd23f', '#8fe06a', '#6ad0ff', '#c58aff', '#ff7a7a'].forEach((c, i, all) => line.addColorStop(i / (all.length - 1), c)); }
  g.strokeStyle = '#33200f'; g.lineWidth = 10; rounded(g, 5, 5, W - 10, H - 10, 16); g.stroke();
  g.strokeStyle = line; g.lineWidth = 6; g.stroke();
  if (n < 4) return;
  g.fillStyle = '#fffbe0';
  for (const [x, y] of [[9, 9], [W - 9, 9], [9, H - 9], [W - 9, H - 9]]) { const r = n >= 5 ? 13 : 10; g.beginPath(); g.moveTo(x, y - r); g.quadraticCurveTo(x, y, x + r, y); g.quadraticCurveTo(x, y, x, y + r); g.quadraticCurveTo(x, y, x - r, y); g.quadraticCurveTo(x, y, x, y - r); g.fill(); }
}
function star(g, x, y, r, fill) {
  g.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, k = i % 2 ? r * 0.48 : r; g.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k); }
  g.closePath();
  g.lineJoin = 'round'; g.lineWidth = 7; g.strokeStyle = '#5a3208'; g.stroke(); g.fillStyle = fill; g.fill();
}
/** What help raised (friends' duels): its numbers' colour, and a small arrow up. */
const UP = '#2f8a1e';
function raised(g, x, y) {
  g.fillStyle = UP;
  g.beginPath(); g.moveTo(x, y - 11); g.lineTo(x + 13, y + 4); g.lineTo(x + 5, y + 4); g.lineTo(x + 5, y + 12); g.lineTo(x - 5, y + 12); g.lineTo(x - 5, y + 4); g.lineTo(x - 13, y + 4); g.closePath(); g.fill();
}
function egg(g, x, y, r) {
  g.beginPath();
  g.moveTo(x, y - r * 1.25);
  g.bezierCurveTo(x + r * 0.9, y - r * 1.2, x + r * 1.15, y + r, x, y + r);
  g.bezierCurveTo(x - r * 1.15, y + r, x - r * 0.9, y - r * 1.2, x, y - r * 1.25);
  g.closePath();
  g.lineWidth = 6; g.strokeStyle = '#5a3a18'; g.stroke(); g.fillStyle = '#fff6dd'; g.fill();
}
function drum(g, x, y, s) {
  g.fillStyle = '#5a2f14'; g.fillRect(x, y + s * 0.22, s, s * 0.62);
  g.fillStyle = '#c8322f'; g.fillRect(x + s * 0.04, y + s * 0.26, s * 0.92, s * 0.54);
  g.fillStyle = '#ffd23f'; for (let i = 0; i < 4; i++) g.fillRect(x + s * (0.1 + i * 0.24), y + s * 0.3, s * 0.07, s * 0.46);
  g.fillStyle = '#5a2f14'; g.beginPath(); g.ellipse(x + s / 2, y + s * 0.24, s * 0.52, s * 0.2, 0, 0, 7); g.fill();
  g.fillStyle = '#f7e6c0'; g.beginPath(); g.ellipse(x + s / 2, y + s * 0.23, s * 0.45, s * 0.15, 0, 0, 7); g.fill();
}

/* ── The slab ───────────────────────────────────────────── */
let slab = null;
function slabGeometry() {
  if (slab) return slab;
  const r = 0.09, x = CW / 2, y = CH / 2, s = new THREE.Shape();
  s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.quadraticCurveTo(x, -y, x, -y + r); s.lineTo(x, y - r); s.quadraticCurveTo(x, y, x - r, y);
  s.lineTo(-x + r, y); s.quadraticCurveTo(-x, y, -x, y - r); s.lineTo(-x, -y + r); s.quadraticCurveTo(-x, -y, -x + r, -y);
  const g = new THREE.ExtrudeGeometry(s, { depth: CT, bevelEnabled: false, curveSegments: 3 });
  g.translate(0, 0, -CT / 2);
  const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) / CW + 0.5, v = p.getY(i) / CH + 0.5, nz = n.getZ(i);
    // the face on the left half of the picture, the back on the right; the edge takes the frame's dark rim
    if (nz > 0.5) uv.setXY(i, u * 0.5, v); else if (nz < -0.5) uv.setXY(i, 0.5 + (1 - u) * 0.5, v); else uv.setXY(i, 0.006, 0.5);
  }
  g.clearGroups();
  slab = g;
  return g;
}

/* ── Painting ───────────────────────────────────────────── */
/** The painted frame and back (null until downloaded: plain wood meanwhile). */
const skin = { frame: null, back: null, loading: null };
function loadSkin() {
  const one = name => new Promise(done => { const i = new Image(); i.onload = () => { skin[name] = i; done(); }; i.onerror = done; i.src = uiUrl(`card-${name}`); });
  return skin.loading || (skin.loading = Promise.all(['frame', 'back'].map(one)));
}
const tints = new Map(); // colour → the frame in it
const TRAP = '#8a4bb8', BAIT = '#f0902c', TINTS = [...Object.values(RANK).filter(r => r[0]).map(r => [r[0], r[1]]), [TRAP, 0.5], [BAIT, 0.5]];
function frameIn(colour, much) {
  if (!colour) return skin.frame;
  if (!skin.frame) return null;
  let c = tints.get(colour);
  if (!c) {
    const w = skin.frame.naturalWidth, h = skin.frame.naturalHeight, g = (c = document.createElement('canvas')).getContext('2d');
    c.width = w; c.height = h;
    g.drawImage(skin.frame, 0, 0);
    g.globalCompositeOperation = 'color'; g.globalAlpha = much; g.fillStyle = colour; g.fillRect(0, 0, w, h);
    g.globalCompositeOperation = 'destination-in'; g.globalAlpha = 1; g.drawImage(skin.frame, 0, 0);
    tints.set(colour, c);
  }
  return c;
}
function paintBack(g, x) {
  g.fillStyle = '#4a2b12'; g.fillRect(x, 0, W, H);
  if (skin.back) g.drawImage(skin.back, x, 0, W, H);
}

/** The pictures painted or baked (art.js): { img, ok, none: it could not be had, waiting }. */
const drawings = new Map();
const TRIES = 2, STALL_MS = 9000, DECODE_MS = 700; // one retry; a try that neither loads nor fails (Safari on a busy link) counts as failed after STALL_MS
function drawingOf(id) {
  let d = drawings.get(id);
  if (!d) {
    d = { img: null, ok: false, none: false, waiting: [], again: new Set(), tries: 0, large: null, lg: null, lgState: 0, used: 0, users: new Set() };
    drawings.set(id, d);
    const told = key => () => {
      if (d[key]) return;
      d[key] = true;
      for (const f of d.waiting.splice(0)) f();
      if (key === 'ok') { for (const c of d.again) if (c.canvas) c.paint(); d.again.clear(); if (d.wantLarge) wantLarge(id, d); } // (it came after the fallback was shown)
    };
    const load = () => {
      const img = d.img = new Image(), mine = d.tries;
      let stall = 0;
      const fail = () => { clearTimeout(stall); if (d.ok || d.tries !== mine) return; d.tries = mine + 1; if (d.tries < TRIES) setTimeout(load, 400); else { told('none')(); fetch(pictureUrl(id), { method: 'HEAD' }).then(r => { if (r.status === 404) { d.missing = true; for (const c of d.again) if (c.canvas) c.paint(); } }, () => {}); } };
      // (decoded before it is drawn: drawing an undecoded one holds the frame up; but a decode() that never answers must not hold the card back)
      img.onload = () => {
        clearTimeout(stall);
        if (!img.decode) return told('ok')();
        let went = false;
        const go = () => { if (!went) { went = true; told('ok')(); } };
        img.decode().then(go, go); setTimeout(go, DECODE_MS);
      };
      img.onerror = fail;
      stall = setTimeout(fail, STALL_MS);
      img.src = pictureUrl(id);
    };
    load();
  }
  return d;
}
/**
 * The 640 px copy of a painting, for a card shown in play: the 384 px one paints the card at once, this one replaces it
 * (the card is painted again) when it has come and decoded. A copy that cannot be had leaves the small one (never a hole, never asked twice);
 * a match that ends meanwhile (`dead`) drops it. Only `largeKeep()` of them are held: the one longest unused goes (and is not asked for again that match).
 */
const LARGE_MS = 15000;
function wantLarge(id, d) {
  if (d.lgState || d.dead || !largeKeep()) return;
  if (!d.ok) { d.wantLarge = true; return; } // (the small one first: it must never wait for the big one)
  d.lgState = 1;
  const img = d.lg = new Image();
  const done = ok => {
    clearTimeout(timer);
    if (d.dead || d.lg !== img) return;
    img.onload = img.onerror = null;
    d.lg = null;
    if (!ok) { d.lgState = 3; return; }
    d.lgState = 2; d.large = img;
    const held = [...drawings.values()].filter(o => o.large);
    while (held.length > largeKeep()) { const old = held.reduce((a, b) => (b.used < a.used ? b : a)); if (old === d) break; old.large = null; old.lgState = 3; held.splice(held.indexOf(old), 1); }
    for (const c of d.users) if (c.canvas) c.paint();
  };
  const timer = setTimeout(() => { img.onload = img.onerror = null; if (d.lg === img) { d.lg = null; d.lgState = 3; } }, LARGE_MS);
  img.onload = () => { const go = () => done(true); if (img.decode) img.decode().then(go, go); else go(); };
  img.onerror = () => done(false);
  img.src = pictureLargeUrl(id);
}
/** The painting to draw now: the big one when it is here, else the small one (null while that is on its way). */
function paintingOf(id, d, card) {
  if (!d.ok) return null;
  d.used = ++usedTick;
  if (card) { d.users.add(card); if (!d.large && !d.lgState) wantLarge(id, d); }
  return d.large || d.img;
}
let usedTick = 0;
/** Starts the pictures of these cards loading; resolves when all are here (or given up), at most `ms` ms. A card is painted again when its picture comes. */
export function preloadPictures(ids, ms = 5000) {
  const all = [...new Set(ids)].map(id => { const d = drawingOf(id); return d.ok || d.none ? Promise.resolve() : new Promise(done => d.waiting.push(done)); });
  return Promise.race([Promise.all(all), new Promise(done => setTimeout(done, ms))]);
}

/** One card on the table or in a hand. `card` null / hid: only its back is known. */
/*
 * A card's own light: a thin bright line round its rounded edge, softly glowing out of it, a child of the card itself, so
 * it follows every move, tilt and size of it with nothing worked out a frame. One flat quad, one painting and one
 * material a kind, shared: can = may be played (green-gold), sel = picked (a stronger gold), lit = one card more makes a
 * combo (gold). Plain material: the same on WebGL and WebGPU.
 */
const RIM = { can: { color: 0xd8ff6a, line: 0.03 }, sel: { color: 0xffc21f, line: 0.045 }, lit: { color: 0xffe27a, line: 0.035 } };
const RIM_OUT = 0.11; // how far the glow reaches out of the edge (card units)
let rimGeometry = null;
const rimMaterials = {};
function rimMaterial(kind) {
  if (rimMaterials[kind]) return rimMaterials[kind];
  const R = RIM[kind], w = CW + 2 * RIM_OUT, h = CH + 2 * RIM_OUT, px = 160, canvas = document.createElement('canvas'), k = px / w;
  canvas.width = px; canvas.height = Math.round(h * k);
  const g = canvas.getContext('2d');
  g.translate(RIM_OUT * k, RIM_OUT * k);
  rounded(g, 0, 0, CW * k, CH * k, 0.09 * k);
  g.strokeStyle = '#fff'; g.shadowColor = '#fff';
  for (const [blur, alpha, width] of [[RIM_OUT * k * 0.9, 0.55, R.line * 1.6], [RIM_OUT * k * 0.35, 0.8, R.line], [0, 1, R.line * 0.55]]) { g.globalAlpha = alpha; g.shadowBlur = blur; g.lineWidth = width * k; g.stroke(); }
  const map = new THREE.CanvasTexture(canvas);
  return (rimMaterials[kind] = new THREE.MeshBasicMaterial({ map, color: R.color, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
}

class CardObject {
  constructor(deck, card) {
    this.deck = deck;
    this.canvas = null; this.texture = null;
    this.g = new THREE.Mesh(slabGeometry(), deck.backMaterial());
    this.g.rotation.order = 'XZY';
    this.p = { x: 0, y: 0, z: 0, pitch: -Math.PI / 2, flip: Math.PI, roll: 0, s: 1 };
    this.thick = 1; // (a whole pile is one thick card)
    this.shade = true;
    this.hat = null; // (a prop worn on it: `wear`)
    this.mine = false; // (a card of mine on the table: its back shows me what it is, `ghostArt`)
    this.set(card);
  }
  get known() { return !!(this.card && this.card.id); }
  /** What the card is (now known, or its numbers changed). */
  set(card) {
    this.card = card || null;
    if (!this.known) return;
    if (!this.canvas) {
      this.canvas = document.createElement('canvas');
      this.canvas.width = W * 2 * FINE; this.canvas.height = H * FINE;
      this.texture = faceTexture(this.canvas);
      this.g.material = new THREE.MeshBasicMaterial({ map: this.texture });
      this.deck.scene.add(this.g); // (until then it is one of the deck's backs)
    }
    // painting one and sending it up takes a while on an old tablet: only when something on it has changed
    const c = this.card, shown = [c.id, c.kind, c.el, c.rarity, c.stars, c.eggs, c.atk, c.hp, c.hpNow === undefined ? c.hp : c.hpNow, c.helped, c.boost > 1 ? c.boost : 0, stached(c.id), this.mine && this.deck.ghost].join();
    if (shown !== this.shown) { this.shown = shown; this.paint(); }
  }
  paint() {
    const g = this.canvas.getContext('2d'), c = this.card;
    g.setTransform(FINE, 0, 0, FINE, 0, 0);
    g.clearRect(0, 0, W * 2, H);
    paintBack(g, W);
    if (this.mine && this.deck.ghost) this.ghostArt(g, c);
    if (c.kind === 'trick') this.paintTrick(g, c); else this.paintBeast(g, c);
    this.texture.needsUpdate = this.deck.dirty = true;
  }
  /** It is mine (on my side of the table): its back, which the foe sees as a paw print, shows me a faint picture of what it is. */
  own() { this.mine = true; if (this.canvas) this.set(this.card); }
  /** A round medallion under the paw of the back (a gold ring, the creature's picture in it): the back stays a back, and says what it is. Nothing while the picture is on its way (painted again then). */
  ghostArt(g, c) {
    const pic = c.kind === 'trick' ? this.deck.painting(c.id, this) : this.deck.picture(c.id, this);
    if (!pic) return;
    const cx = W + W / 2, cy = 238, r = 58, iw = pic.naturalWidth || pic.width, ih = pic.naturalHeight || pic.height, side = Math.min(iw, ih) * 0.74; // (the middle of the picture, closer: the beast reads at phone size)
    if (skin.back) { // (the paw print smaller and higher, on a patch of the back's own wood: room for the medallion under it)
      const k = skin.back.naturalWidth / W;
      g.drawImage(skin.back, 70 * k, 64 * k, 116 * k, 14 * k, W + 36, 66, 184, 192);
      g.drawImage(skin.back, 56 * k, 88 * k, 144 * k, 172 * k, W + 128 - 47, 51, 94, 112);
    }
    g.save();
    g.fillStyle = '#33200f'; g.beginPath(); g.arc(cx, cy, r + 7, 0, 7); g.fill();
    g.fillStyle = '#f2b21a'; g.beginPath(); g.arc(cx, cy, r + 4.5, 0, 7); g.fill();
    g.beginPath(); g.arc(cx, cy, r, 0, 7); g.clip();
    g.drawImage(pic, (iw - side) / 2, (ih - side) / 2, side, side, cx - r, cy - r, 2 * r, 2 * r);
    g.fillStyle = 'rgba(74,43,18,.14)'; g.fillRect(cx - r, cy - r, 2 * r, 2 * r); // (a little of the back's wood over it)
    g.restore();
  }
  /** The frame over what is painted (its sides are ~22 wide). */
  frame(g, colour, much, dark, rank) {
    const f = frameIn(colour, much);
    if (f) g.drawImage(f, 0, 0, W, H); else { g.strokeStyle = '#8a5a2e'; g.lineWidth = 44; g.strokeRect(0, 0, W, H); }
    if (rank) { g.strokeStyle = dark; g.lineWidth = 7; rounded(g, 22, 22, W - 44, H - 44, 8); g.stroke(); g.strokeStyle = rank; g.lineWidth = 4; g.stroke(); }
  }
  /** A streak of light over the picture, sparks of it on the frame. */
  shine(g) {
    const s = g.createLinearGradient(20, 200, 200, 20);
    s.addColorStop(0.36, 'rgba(255,255,230,0)'); s.addColorStop(0.46, 'rgba(255,252,215,.5)'); s.addColorStop(0.52, 'rgba(255,252,215,.16)'); s.addColorStop(0.55, 'rgba(255,252,215,.42)'); s.addColorStop(0.62, 'rgba(255,255,230,0)');
    g.fillStyle = s; g.fillRect(26, 26, W - 52, 212);
    g.fillStyle = '#fffbe0';
    for (const [x, y, r] of [[12, 110, 9], [W - 12, 200, 9], [70, H - 10, 8], [W - 70, 9, 7]]) { g.beginPath(); g.moveTo(x, y - r); g.quadraticCurveTo(x, y, x + r, y); g.quadraticCurveTo(x, y, x, y + r); g.quadraticCurveTo(x, y, x - r, y); g.quadraticCurveTo(x, y, x, y - r); g.fill(); }
  }
  paintBeast(g, c) {
    const [colour, dark] = ELEMENT[c.el] || ELEMENT.tho;
    g.fillStyle = '#33200f'; g.fillRect(0, 0, W, H);
    const pic = this.deck.picture(c.id, this), X = 14, Y = 14, AW = W - 28, AH = H - 28; // (the art fills the whole card; the numbers sit in its corners)
    g.fillStyle = '#' + (SKY[c.el] || SKY.tho)[0].toString(16); g.fillRect(X, Y, AW, AH);
    if (pic) {
      const iw = pic.naturalWidth || pic.width, ih = pic.naturalHeight || pic.height, sw = ih * AW / AH, k = AH / ih; // (the middle of the square painting, cover-fitted)
      g.drawImage(pic, (iw - sw) / 2, 0, sw, ih, X, Y, AW, AH);
      if (stached(c.id)) drawStache(g, W / 2, Y + AH * 0.64, 70 * k * 1.25);
      if (this.mine && bandaged(c.id)) drawBandage(g, W / 2, Y + AH * 0.64, 70 * k * 1.25); // (my own Linh Thú bandaged after a Cà khịa)
    } else { // (on its way, or it could not be had: the element's stone on a round patch, never a hole; painted again when the picture does come)
      const d = drawingOf(c.id);
      if (d.none) d.again.add(this);
      g.globalAlpha = d.none ? 0.55 : 1; g.fillStyle = d.none ? colour : 'rgba(255,255,255,.3)'; g.beginPath(); g.arc(W / 2, 140, 78, 0, 7); g.fill(); g.globalAlpha = 1;
      drawPixelIcon(g, STONE[c.el] || 'stone_rock', W / 2 - 48, 92, 8);
    }
    const [metal, much, rank] = RANK[c.rarity] || RANK.common;
    this.frame(g, metal, much, dark, rank);
    if (c.rarity === 'legendary' || c.stars >= 5) this.shine(g);
    starFrame(g, c.stars);
    // health bottom left, attack bottom right: small, outlined, in the corners
    g.textBaseline = 'middle'; g.textAlign = 'left';
    const now = c.hpNow !== undefined ? c.hpNow : c.hp, hurt = now < c.hp, Yn = H - 36;
    drawPixelIcon(g, 'card_hp', 26, Yn - 16, 2.6);
    g.font = font(34);
    outlined(g, now, 60, Yn, hurt ? '#ff8a80' : c.helped ? '#9ae27a' : '#fff', '#33210f', 8);
    g.textAlign = 'right';
    const boosted = c.boost > 1, atk = boosted ? Math.round(c.atk * c.boost) : c.atk; // (a temporary ×N: the number shown is the number the blow uses)
    outlined(g, atk, W - 28, Yn, boosted ? '#ffb23f' : c.helped ? '#9ae27a' : '#fff', '#33210f', 8);
    const aw = g.measureText(atk).width;
    if (boosted) { g.font = font(34); outlined(g, `×${+c.boost.toFixed(2)}`, W - 28, Yn - 44, '#ffd23f', '#33210f', 9); }
    drawPixelIcon(g, 'card_atk', W - 28 - aw - 42, Yn - 20, 3.2);
    g.textAlign = 'left';
    if (c.helped) { raised(g, 44, H - 66); raised(g, W - 28 - aw - 18, H - 66); }
    for (let i = 0; i < (c.stars || 1); i++) star(g, W / 2 + (i - ((c.stars || 1) - 1) / 2) * 26, 24, 13, '#ffd23f');
    this.cost(g, c);
    if (isSpirit(c.id)) { g.fillStyle = '#5a3208'; g.beginPath(); g.arc(W - 33, 35, 24, 0, 7); g.fill(); g.fillStyle = '#f2b21a'; g.beginPath(); g.arc(W - 33, 35, 22, 0, 7); g.fill(); } // (a Linh Thú: its badge ringed in gold)
    g.fillStyle = '#33200f'; g.beginPath(); g.arc(W - 33, 35, 20, 0, 7); g.fill();
    g.fillStyle = colour; g.beginPath(); g.arc(W - 33, 35, 17, 0, 7); g.fill();
    g.fillStyle = '#fff4d8'; g.beginPath(); g.arc(W - 33, 35, 14, 0, 7); g.fill();
    drawPixelIcon(g, STONE[c.el] || 'stone_rock', W - 33 - 11, 35 - 11, 1.85);
    const gem = GEM[c.rarity]; // (the rarity's gem set into the frame's lower edge; a common card has none)
    if (gem) {
      const x = W / 2, y = H - 11, r = 8;
      g.beginPath(); g.moveTo(x, y - r); g.lineTo(x + r, y); g.lineTo(x, y + r); g.lineTo(x - r, y); g.closePath();
      g.lineJoin = 'round'; g.lineWidth = 4; g.strokeStyle = '#33200f'; g.stroke(); g.fillStyle = gem; g.fill();
      g.fillStyle = 'rgba(255,255,255,.55)'; g.fillRect(x - 3, y - 5, 3, 3);
    }
  }
  cost(g, c) {
    egg(g, 33, 38, 21);
    g.font = font(28); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#33210f';
    g.fillText(c.eggs, 33, 39);
  }
  paintTrick(g, c) {
    const trap = gameData.duel.tricks[c.id].kind === 'trap';
    g.fillStyle = '#33200f'; g.fillRect(0, 0, W, H);
    g.fillStyle = trap ? '#e7d3f5' : '#ffeec2'; g.fillRect(14, 14, W - 28, H - 28);
    const pic = this.deck.painting(c.id, this), dark = trap ? '#54286f' : '#a35f14';
    if (pic) { // as a creature's: the painting, the board under it
      g.drawImage(pic, 13, 14, 230, 230);
      g.fillStyle = dark; g.fillRect(14, 238, W - 28, 5);
    } else {
      const px = 14, x = (W - 12 * px) / 2, y = 78;
      g.fillStyle = trap ? '#cfa9e8' : '#ffd98a'; g.beginPath(); g.arc(W / 2, y + 6 * px, 98, 0, 7); g.fill();
      if (c.id === 'drum' || !drawPixelIcon(g, TRICK_ICON[c.id] || 'question', x, y, px)) drum(g, x, y, 12 * px);
    }
    this.frame(g, trap ? TRAP : BAIT, 0.5, dark);
    g.fillStyle = '#33200f'; rounded(g, W - 54, 14, 40, 40, 8); g.fill(); // (a square badge, not a round one: a trap's net, a spell's spark)
    g.fillStyle = trap ? '#e7d3f5' : '#ffeec2'; rounded(g, W - 51, 17, 34, 34, 6); g.fill();
    drawPixelIcon(g, trap ? 'net' : 'sparkle', W - 51 + 5, 17 + 5, 2);
    writeTrick(g, c.id, font, 24, 246, W - 48, 78, dark);
    this.cost(g, c);
  }
  /** Its place this frame. */
  apply() {
    const { x, y, z, pitch, flip, roll, s } = this.p, sq = this.p.sq || 0; // (sq: pressed flat and wide when > 0, drawn tall when < 0: juice.js)
    this.g.position.set(x, y, z); this.g.rotation.set(pitch, flip, roll); const k = Math.max(0.001, s); this.g.scale.set(k * (1 + 0.75 * sq), k * (1 - sq), k * this.thick);
    if (this.hat) { const h = this.hatSpot(); this.hat.visible = this.g.visible && s > 0.3; this.hat.position.set(h.x, h.y, h.z); this.hat.rotation.set(-0.85, 0, 0.16 + roll); this.hat.scale.setScalar(h.s); }
  }
  /** Its own light round its edge (RIM: 'can' | 'sel' | 'lit'), or null: none. */
  rim(kind) {
    const want = kind && RIM[kind] ? kind : null;
    if ((this.rimKind || null) === want) return;
    this.rimKind = want;
    if (want && !this.rimMesh) {
      if (!rimGeometry) rimGeometry = new THREE.PlaneGeometry(CW + 2 * RIM_OUT, CH + 2 * RIM_OUT);
      this.rimMesh = new THREE.Mesh(rimGeometry, rimMaterial(want));
      this.rimMesh.position.z = CT / 2 + 0.004; // (on its face, the line on its edge)
      this.rimMesh.renderOrder = 2;
      this.g.add(this.rimMesh);
    }
    if (this.rimMesh) { this.rimMesh.visible = !!want; if (want) this.rimMesh.material = rimMaterial(want); }
    this.deck.dirty = true;
  }
  /** A thing to wear at the top of its picture (a prop, freed with it), or null: no more. */
  wear(hat) { if (this.hat) this.hat.free(); this.hat = hat; }
  hatSpot() { const { x, y, z, s } = this.p; return { x: x + 0.12 * s, y: y + 0.12, z: z - CH * 0.16 * s, s: 0.62 * s }; }
  /** Glide to `to` (some of p); `arc` metres over the straight way. */
  move(clock, to, ms, { arc = 0, ease } = {}) {
    // a move that takes over from one still on its way keeps that one's target for the keys it does not name: a card
    // that was flying to its place and is then nudged (size, a hop) still lands in its place, never mid-air
    const goal = this.goal = { ...(this.goal || {}), ...to }, from = { ...this.p }, keys = Object.keys(goal);
    const run = (this.run = (this.run || 0) + 1);
    return clock.run(ms, k => {
      if (this.run !== run) return; // another move took over
      for (const key of keys) this.p[key] = from[key] + (goal[key] - from[key]) * k;
      if (arc) this.p.y = (goal.y === undefined ? from.y : this.p.y) + arc * Math.max(0, 4 * k * (1 - k)); // (from where it was: it never climbs frame after frame)
    }, ease).then(() => { if (this.run === run) this.goal = null; });
  }
  free() {
    this.wear(null);
    if (this.rimMesh) { this.g.remove(this.rimMesh); this.rimMesh = null; this.rimKind = null; } // (its quad and material are shared)
    this.deck.scene.remove(this.g);
    if (this.texture) { this.g.material.dispose(); releaseTexture(this.texture); }
    this.texture = this.canvas = null;
    this.deck.all.delete(this);
  }
}

/* ── Pictures of the creatures' own models ──────────────── */
class Pictures {
  constructor() { this.have = new Map(); this.queue = []; this.busy = false; }
  get(id, card) {
    let p = this.have.get(id);
    if (!p) { this.have.set(id, p = { id, canvas: null, cards: new Set() }); this.queue.push(p); }
    if (!p.canvas) p.cards.add(card);
    return p.canvas;
  }
  get idle() { return !this.queue.length && !this.busy; }
  build() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color();
    const sun = new THREE.DirectionalLight(0xfff4e2, 0.75);
    sun.position.set(2, 5, 4);
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0xd8ccb0, 0.66), sun);
    this.floor = new THREE.Mesh(new THREE.CircleGeometry(40, 24), new THREE.MeshBasicMaterial());
    this.floor.rotation.x = -Math.PI / 2;
    this.blot = new THREE.Mesh(this.floor.geometry.clone().scale(1 / 40, 1 / 40, 1), new THREE.MeshBasicMaterial({ color: 0x3a2a14, transparent: true, opacity: 0.25, depthWrite: false }));
    this.blot.rotation.x = -Math.PI / 2;
    this.scene.add(this.floor, this.blot);
    this.cam = new THREE.PerspectiveCamera(22, 1, 0.05, 200);
    this.target = new THREE.WebGLRenderTarget(PIC, PIC, { samples: 4 });
  }
  /** At most one picture a frame. */
  step(renderer) {
    if (this.busy || !this.queue.length) return;
    if (!this.scene) this.build();
    const p = this.queue.shift();
    let a = null;
    try { a = makeBeast(p.id, { picture: true }); } catch (e) { console.error(p.id, e); }
    if (!a) return;
    const el = (gameData.creatures[p.id] || {}).element, [sky, ground] = SKY[el] || SKY.tho;
    this.scene.background.setHex(sky); this.floor.material.color.setHex(ground);
    this.scene.add(a.root);
    const box = a.box, c = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
    const r = Math.max(size.length() * 0.39, size.y * 0.58, 0.1), d = r / Math.tan(this.cam.fov * Math.PI / 360);
    this.floor.position.y = Math.min(0, box.min.y);
    this.blot.position.set(c.x, this.floor.position.y + 0.004 * r, c.z); this.blot.scale.set(size.x * 0.55, Math.max(size.z, size.x * 0.4) * 0.6, 1);
    this.cam.position.set(c.x + d * 0.72, c.y + d * 0.13, c.z + d * 0.64);
    this.cam.lookAt(c.x, c.y, c.z);
    this.cam.updateMatrixWorld(true);
    this.busy = true;
    renderer.setRenderTarget(this.target);
    renderer.render(this.scene, this.cam);
    renderer.setRenderTarget(null);
    this.scene.remove(a.root);
    a.free();
    const gpu = renderer.isWebGPURenderer;
    const read = gpu ? renderer.readRenderTargetPixelsAsync(this.target, 0, 0, PIC, PIC) : renderer.readRenderTargetPixelsAsync(this.target, 0, 0, PIC, PIC, new Uint8Array(PIC * PIC * 4));
    read.then(px => {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = PIC;
      const g = canvas.getContext('2d'), img = g.createImageData(PIC, PIC), row = PIC * 4;
      for (let y = 0; y < PIC; y++) img.data.set(px.subarray(y * row, (y + 1) * row), (gpu ? y : PIC - 1 - y) * row);
      for (let i = 3; i < img.data.length; i += 4) img.data[i] = 255;
      g.putImageData(img, 0, 0);
      p.canvas = canvas;
      for (const card of p.cards) if (card.canvas) card.paint();
      p.cards.clear();
    }).catch(e => console.error(e)).finally(() => { this.busy = false; });
  }
  free() { if (this.target) this.target.dispose(); if (this.floor) { for (const m of [this.floor, this.blot]) { m.geometry.dispose(); m.material.dispose(); } } this.scene = this.target = null; }
}

const NOBODY = { canvas: null };
/** Every card of a match: one draw call each that shows its face, one for all the backs (one instanced slab). */
const BACKS = 32;
export class Cards {
  constructor(scene) {
    FINE = fineFor();
    this.scene = scene; this.all = new Set(); this.dirty = true; this.pictures = new Pictures(); this.back = null; this.ghost = false; /* (my face-down cards show me what they are: a match I play, not a watched one or the lesson) */
    this.backs = new THREE.InstancedMesh(slabGeometry(), this.backMaterial(), BACKS);
    this.backs.frustumCulled = false;
    scene.add(this.backs);
    loadSkin().then(() => this.repaint());
  }
  /** The painted frame in every colour it comes in: one a call, until there is none left to make. */
  tint() {
    const left = skin.frame && TINTS.find(([c]) => !tints.has(c));
    if (left) frameIn(...left);
    return !!left;
  }
  /** (the painted frame and back are here) */
  repaint() { if (this.back) this.paintBack(); for (const c of this.all) if (c.canvas) c.paint(); }
  backMaterial() {
    if (!this.back) {
      const c = document.createElement('canvas');
      c.width = W * 2 * FINE; c.height = H * FINE;
      this.back = new THREE.MeshBasicMaterial({ map: faceTexture(c) });
      this.paintBack();
    }
    return this.back;
  }
  paintBack() {
    const g = this.back.map.image.getContext('2d');
    g.setTransform(FINE, 0, 0, FINE, 0, 0);
    paintBack(g, 0); paintBack(g, W);
    this.back.map.needsUpdate = true;
  }
  /** A creature's picture: its art, else (a painting that does not exist) one shot of its model; a painting that only failed to come shows the element's stone until it does; null while it is on its way (the card is painted again then). */
  picture(id, card = null) { return this.painting(id, card) || (drawingOf(id).missing ? this.pictures.get(id, card || NOBODY) : null); }
  /** The painting alone (a creature's or a trick's); null while on its way (the card is painted again then) or when there is none. */
  painting(id, card = null) {
    const d = drawingOf(id);
    if (!d.ok && !d.none) d.waiting.push(() => (card ? card.canvas && card.paint() : this.picture(id)));
    return paintingOf(id, d, card);
  }
  make(card) { const c = new CardObject(this, card && card.id ? card : null); this.all.add(c); return c; }
  update() {
    let n = 0;
    for (const c of this.all) {
      c.apply();
      if (c.texture || !c.g.visible || n >= BACKS) continue;
      c.g.updateMatrix();
      this.backs.setMatrixAt(n++, c.g.matrix);
    }
    this.backs.count = n; this.backs.visible = n > 0; this.backs.instanceMatrix.needsUpdate = true;
  }
  free() {
    for (const c of [...this.all]) c.free();
    this.pictures.free();
    this.scene.remove(this.backs); this.backs.dispose();
    for (const c of tints.values()) releaseCanvas(c);
    tints.clear();
    for (const d of drawings.values()) { d.dead = true; d.large = null; if (d.lg) { d.lg.onload = d.lg.onerror = null; d.lg.src = ''; d.lg = null; } d.users.clear(); } // (a 640 px copy still on its way is dropped, not painted into a card that is gone)
    drawings.clear();
    for (const p of this.pictures.have.values()) releaseCanvas(p.canvas);
    if (this.back) { releaseTexture(this.back.map); this.back.dispose(); this.back = null; }
    if (slab) { slab.dispose(); slab = null; }
  }
}
export { outlined, font };
