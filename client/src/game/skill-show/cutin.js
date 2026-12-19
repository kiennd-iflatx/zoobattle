/**
 * The 2D cut-in of a skill: the card's painting slams in on a slanted band and goes (DOM + Web Animations only, built on first use).
 * Kinds (cut-rules.js says which one a skill gets): `full` (first use ≈ 1.0 s, name readable ≥ 0.6 s), `divine` (Thần Thú, two crossing
 * bands ≈ 1.3 s), `mini` (≈ 0.3 s: a small band, the name tag, no streaks), `pop` (≈ 0.5 s: the name only, over the beast, the board is
 * not darkened). Layouts (cut-rules.js LAYOUTS) vary the slant, height, side, name place and painting pan so two in a row never look alike.
 */
import './cutin.css';
import { pictureUrl } from '../duel/art.js';
let host = null, flash = null;
function dom() {
  if (host) return;
  host = document.getElementById('cutin2') || Object.assign(document.createElement('div'), { id: 'cutin2', hidden: true });
  flash = document.getElementById('flash') || Object.assign(document.createElement('div'), { id: 'flash' });
  if (!host.parentNode) document.body.append(host);
  if (!flash.parentNode) document.body.append(flash);
}

/** A white (or coloured) flash over the whole stage. */
export function screenFlash(colour, power, ms) {
  dom();
  flash.animate([{ opacity: power, background: colour }, { opacity: 0, background: colour }], { duration: ms, easing: 'ease-out' });
}
export function stopCutIn() { if (host) stopBand(); }
/** For a frame-by-frame capture: the band as it is `ms` after it started (the page's clock is not used). */
export function seekCutIn(ms, total) { seekBand(ms, total); }

/* ── slanted bands (CSS transforms only) ── */
const TIMES = {
  // [in, hold, out] in ms; the name is fully readable through `hold` (and most of the slam)
  full: [150, 640, 210], mini: [70, 170, 70], pop: [90, 300, 100], divine: [170, 850, 280],
  fullLow: [110, 480, 110], miniLow: [60, 150, 60], popLow: [80, 260, 90], divineLow: [130, 640, 190],
};
let bandLive = [], bandOn = false;
const el = (cls, parent, tag = 'div') => { const e = document.createElement(tag); e.className = cls; if (parent) parent.append(e); return e; };
const track = (e, frames, ms, easing = 'linear', delay = 0) => {
  const a = e.animate(frames, { duration: ms, fill: 'both', easing, delay });
  bandLive.push(a); return a;
};
function stopBand() { for (const a of bandLive) a.cancel(); bandLive = []; if (!host) return; host.hidden = true; host.textContent = ''; bandOn = false; }
function seekBand(ms, total) {
  if (!bandOn) return;
  for (const a of bandLive) { a.pause(); a.currentTime = ms; }
  host.hidden = ms >= total;
}
/** Make the cut-in run fast to its end (tap to skip). */
export function skipCutIn() { for (const a of bandLive) a.updatePlaybackRate(7); }
const cssName = (e, text) => {
  // one line, sized to the width it has (long names shrink, never wrap)
  const w = Math.min(innerWidth * 0.86, 900), chars = Math.max(6, text.length);
  e.textContent = text;
  e.style.fontSize = `${Math.round(Math.max(22, Math.min(innerWidth > 700 ? 72 : 52, w / (chars * 0.66))))}px`;
};
/** A band: slanted strip with layers inside. dir +1 comes from the left. */
function makeBand(s, o, dir, h, top, angle, flip) {
  const b = el('cb', host);
  b.style.cssText = `top:${top}px;height:${h}px;--ang:${angle}deg`;
  const inner = el('cb-in' + (flip ? ' flip' : ''), b);
  const far = el('cb-far', inner, 'img'), mid = el('cb-mid', inner, 'img'), edge = el('cb-edge', b);
  far.src = mid.src = pictureUrl(s.id);
  far.alt = mid.alt = '';
  const front = el('cb-front', inner);
  return { b, far, mid, front, edge };
}
function cutInBand(s, o) {
  dom();
  stopBand();
  const quality = o.quality, hi = quality === 'high', mid = quality !== 'low';
  const kind = o.kind || (o.divine ? 'divine' : o.first ? 'full' : 'mini'), divine = kind === 'divine', mini = kind === 'mini';
  const lay = o.layout || { slant: 14, h: 1, cy: 0.4, flip: 1, name: 'below', zoom: 1.9, pan: 1 };
  const sp = o.speed || 1;
  const [tin, thold, tout] = TIMES[kind + (quality === 'low' ? 'Low' : '')].map(v => v / sp);
  const total = tin + thold + tout;
  const dir = (o.side === 'R' ? -1 : 1) * lay.flip;
  host.style.setProperty('--el', s.colour);
  host.className = `q-${quality}${divine ? ' divine' : ''}${mini ? ' mini' : ''}`;
  host.hidden = false; bandOn = true;
  host.dim = el('cb-dim', host);
  const H = Math.round(Math.max(150, Math.min(innerHeight * 0.26, 260)) * (divine ? 1.12 : mini ? 0.5 : 1) * lay.h);
  const cy = innerHeight * (lay.cy - (innerWidth < 700 ? 0.02 : 0));
  const ang = -lay.slant * dir;
  const sk = el('cb-sk', host);
  sk.style.cssText = `top:${cy - H * 0.95}px;height:${H * 1.9}px;transform:rotate(${ang}deg)`;
  host.streaks = el('cb-streaks', sk);
  if (mini) { sk.hidden = true; host.dim.style.opacity = 0; }
  const bands = [makeBand(s, o, dir, H, cy - H / 2, ang, dir < 0)];
  if (divine) bands.push(makeBand(s, o, -dir, H * 0.78, cy - H * 0.39, lay.slant * dir, dir > 0));
  const at = tin / total, outAt = (tin + thold) / total;
  const tx = (x, a) => `rotate(${a}deg) translateX(${x}vw)`;
  const slam = 'cubic-bezier(.15,.85,.25,1)';
  // dim, then the band's slide: in (fast, overshoots a bit), hold (drifts), out the other way (accelerates)
  if (!mini) track(host.dim, [{ opacity: 0 }, { opacity: 1, offset: at }, { opacity: 1, offset: outAt }, { opacity: 0 }], total);
  bands.forEach((bd, i) => {
    const d = i ? -dir : dir, a = i ? lay.slant * dir : ang;
    track(bd.b, [
      { transform: tx(-135 * d, a), easing: slam }, { transform: tx(2.2 * d, a), offset: at * 0.8, easing: 'ease-out' },
      { transform: tx(0, a), offset: at }, { transform: tx(-2.5 * d, a), offset: outAt, easing: 'cubic-bezier(.5,0,.8,.5)' }, { transform: tx(135 * d, a) },
    ], total);
    if (mid && !mini) {
      const z = lay.zoom, pn = lay.pan;
      track(bd.far, [{ transform: `translateX(${-3 * d * pn}%) scale(${z})` }, { transform: `translateX(${3 * d * pn}%) scale(${z + 0.15})` }], total);
      track(bd.mid, [{ transform: `translateX(${-10 * d * pn}%) scale(${1 + (z - 1.9) * 0.2 + 0.04})` }, { transform: `translateX(${7 * d * pn}%) scale(${1.12 + (z - 1.9) * 0.2})` }], total);
    }
    if (hi && !mini) track(bd.front, [{ transform: `translateX(${-14 * d}%)` }, { transform: `translateX(${22 * d}%)` }], total);
  });
  // the name, on its own slanted strip, a hair behind the band and drifting the other way
  host.pop = el('cb-pop', host);
  const strip = el('cn', host), text = el('cn-t', strip);
  cssName(text, s.name);
  const sh = divine ? H * 0.5 : mini ? H * 0.9 : H * 0.42;
  const sa = divine ? -3 * dir : ang;
  const top = divine ? cy - sh / 2 : mini ? cy - sh / 2 : lay.name === 'above' ? cy - H / 2 - sh * 0.55 : lay.name === 'over' ? cy - sh / 2 : cy + H * 0.2;
  strip.style.cssText = `top:${top}px;height:${sh}px`;
  strip.classList.toggle('rtl', dir < 0);
  const lag = divine ? 40 : 30;
  track(strip, [
    { transform: tx(-150 * dir, sa), easing: slam }, { transform: tx(0, sa), offset: (tin + lag) / total },
    { transform: tx(3 * dir, sa), offset: outAt }, { transform: tx(150 * dir, sa) },
  ], total);
  if (hi && !mini) track(host.streaks, [{ transform: `translateX(${-20 * dir}%)` }, { transform: `translateX(${50 * dir}%)` }], total);
  // the landing: a short light flash
  track(host.pop, [{ opacity: mini ? 0.25 : 0.5 }, { opacity: 0, offset: Math.min(1, 140 / total) }, { opacity: 0 }], total, 'linear', 0);
  host.pop.style.background = divine ? '#fff2d0' : s.colour;
  const fin = bandLive[0];
  fin.onfinish = () => { if (bandOn) stopBand(); };
  return total;
}
/** A name pop: only the name, popping over the beast and gone (no band, no painting, the board stays lit). */
function namePop(s, o) {
  dom();
  stopBand();
  const sp = o.speed || 1, [tin, thold, tout] = TIMES['pop' + (o.quality === 'low' ? 'Low' : '')].map(v => v / sp), total = tin + thold + tout;
  host.style.setProperty('--el', s.colour);
  host.className = `q-${o.quality} popOnly`;
  host.hidden = false; bandOn = true;
  const t = el('cb-tag', host);
  cssName(t, s.name);
  t.style.fontSize = Math.round(parseFloat(t.style.fontSize) * 0.62) + 'px';
  t.style.top = `${innerHeight * (o.at || 0.3)}px`;
  t.style.left = `${innerWidth * (o.x || 0.5)}px`;
  track(t, [
    { transform: 'translate(-50%, 0) scale(.4) rotate(-6deg)', opacity: 0 }, { transform: 'translate(-50%, -6px) scale(1.12) rotate(-3deg)', opacity: 1, offset: tin / total },
    { transform: 'translate(-50%, -14px) scale(1) rotate(-3deg)', opacity: 1, offset: (tin + thold) / total }, { transform: 'translate(-50%, -34px) scale(.9) rotate(-3deg)', opacity: 0 },
  ], total, 'cubic-bezier(.2,.8,.3,1)');
  bandLive[0].onfinish = () => { if (bandOn) stopBand(); };
  return total;
}
/**
 * The cut-in of a skill.
 * @param {{ id: string, colour: string, name: string }} s
 * @param {{ kind?: 'full'|'mini'|'divine'|'pop', first?: boolean, divine?: boolean, quality: string, side: 'L'|'R', speed?: number, layout?: object }} o
 * @returns {number} how long it lasts (ms)
 */
export function cutIn(s, o) {
  return o.kind === 'pop' ? namePop(s, o) : cutInBand(s, o);
}
