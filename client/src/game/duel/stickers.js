/**
 * The taunt stickers of a match (game-data duel.stickers). A tap on my own portrait fans six of mine out by it (more on
 * the next page); one tapped pops out of my own portrait like a word said (over it), and theirs (the server's op or
 * event 'sticker', a person's or the machine's) out of theirs (under it), unless muted: a tap on their portrait. Only
 * transforms move, nothing waits for it.
 */
import './stickers.css';
import gameData from '@shared/game-data';
import { el, btn } from '../../ui/dom.js';
import { pixelIcon } from '../../ui/icons.js';
import { Settings } from '../settings.js';
import { t } from '../../i18n.js';
import { stickerUrl } from './art.js';
import { snd } from './sounds.js';

const ME = 0, FOE = 1, PAGE = 6, SWIPE_PX = 24, IN_MS = 180, OUT_MS = 200;
const HINTS = 2, HINT_MS = 7000; // the matches in which my portrait wiggles now and then (till it is tapped), how often
const SOUND = { laugh: 'giggle', cry: 'slip', scared: 'heartbeat', slipper: 'slap', clap: 'clap', love: 'duel_glow', cool: 'kart_ding', angry: 'grumble', sleepy: 'ghost', shock: 'boing', rich: 'coin_burst', chill: 'spill' };
// (a picture that cannot be had: this icon on a round of paper)
const ICON = { laugh: 'mood_happy', cry: 'drop', scared: 'ghost', slipper: 'throw', clap: 'clap', love: 'heart', cool: 'sun', angry: 'mood_mad', sleepy: 'sleep', shock: 'bolt', rich: 'moneybag', chill: 'leaf' };
const calm = () => Settings.get('reduceMotion') || matchMedia('(prefers-reduced-motion: reduce)').matches;

function picture(id) {
  const img = el('img', 'sk-pic');
  img.onerror = () => { const e = el('span', 'sk-pic none'); e.append(pixelIcon(ICON[id]) || pixelIcon('taunt')); img.replaceWith(e); };
  img.alt = ''; img.draggable = false;
  img.src = stickerUrl(id);
  return img;
}

export class Stickers {
  /** @param show player.js Show @param {string[]} mine what I may throw @param {(id: string) => void} send one is thrown */
  constructor(show, mine, send) {
    const { hud } = this.show = show, D = this.D = gameData.duel.stickers;
    this.hud = hud; this.mine = mine; this.send = send;
    this.page = 0; this.until = 0; this.fan = null; this.timers = new Set(); this.up = [null, null];
    this.photos = hud.plates.map(p => p.el.querySelector('.du-photo'));
    this.air = el('div', 'sk-air');
    hud.root.append(this.air);
    this.tap = btn('', () => (this.fan ? this.close() : this.open()), 'sk-tap');
    this.tap.setAttribute('aria-label', t('duel.stickers'));
    this.hush = btn('', () => { Settings.set('duelMute', !Settings.get('duelMute')); snd('pop'); if (this.up[FOE] && Settings.get('duelMute')) this.away(FOE); this.muted(); }, 'sk-tap');
    this.mark = el('i', 'sk-mark'); this.mark.append(pixelIcon('taunt'));
    this.off1 = el('i', 'sk-mark mute'); this.off1.append(pixelIcon('chat'));
    this.photos[ME].append(this.mark, this.tap); this.photos[FOE].append(this.off1, this.hush);
    this.muted();
    this.outside = e => { if (this.fan && !this.fan.contains(e.target) && e.target !== this.tap) this.close(); };
    hud.root.addEventListener('pointerdown', this.outside, true);
    show.onSticker = ev => this.land(ev.side, ev.id);
    if (Settings.get('duelHints') < HINTS) this.hint();
    this.kept = [...D.start, ...D.more].map(id => { const i = new Image(); i.src = stickerUrl(id); return i; }); // (there before they are needed)
  }
  after(ms, fn) { const id = setTimeout(() => { this.timers.delete(id); fn(); }, ms); this.timers.add(id); return id; }
  muted() {
    const on = Settings.get('duelMute');
    this.off1.hidden = !on;
    this.hush.setAttribute('aria-label', t(on ? 'duel.unmute' : 'duel.mute')); this.hush.setAttribute('aria-pressed', String(!!on));
  }
  /** My portrait wiggles while I may play: it can be tapped. */
  hint() {
    this.hinting = this.after(HINT_MS, () => {
      if (this.hud.plates[ME].el.classList.contains('turn') && !calm()) {
        if (!this.hinted) { this.hinted = true; Settings.set('duelHints', Settings.get('duelHints') + 1); }
        this.photos[ME].animate([0, -7, 7, -5, 5, 0].map(a => ({ transform: `rotate(${a}deg) scale(${a ? 1.08 : 1})` })), { duration: 900, easing: 'ease-in-out' });
      }
      this.hint();
    });
  }
  free() {
    this.close();
    for (const id of this.timers) clearTimeout(id);
    this.hud.root.removeEventListener('pointerdown', this.outside, true);
    for (const e of [this.air, this.tap, this.hush, this.mark, this.off1]) e.remove();
    this.show.onSticker = null;
  }

  /* ── The fan ───────────────────────────────────────── */
  open() {
    if (Settings.get('duelHints') < HINTS) Settings.set('duelHints', HINTS); // (found)
    clearTimeout(this.hinting);
    const f = this.fan = el('div', `sk-fan${calm() ? ' calm' : ''}`);
    f.setAttribute('role', 'group'); f.setAttribute('aria-label', t('duel.stickers'));
    let x = null, slid = false;
    f.addEventListener('pointerdown', e => { x = e.clientX; slid = false; });
    f.addEventListener('pointermove', e => { if (x !== null && Math.abs(e.clientX - x) > SWIPE_PX) { x = null; slid = true; this.turn(); } });
    f.addEventListener('click', e => { if (slid) { slid = false; e.stopPropagation(); } }, true);
    this.hud.root.append(f);
    snd('pop');
    this.draw();
  }
  draw() {
    const from = this.page * PAGE, left = this.until - performance.now();
    const list = this.mine.slice(from, from + PAGE).map((id, i) => {
      const b = btn('', () => this.toss(id), 'sk-one');
      b.style.setProperty('--i', i); b.style.setProperty('--x', i % 3);
      b.setAttribute('aria-label', t(`duel.sticker_${id}`));
      b.append(picture(id));
      return b;
    });
    if (this.mine.length > PAGE) { const m = btn('', () => this.turn(), 'sk-more'); m.append(el('span', '', this.page ? '‹' : '›')); m.setAttribute('aria-label', t('duel.stickersMore')); list.push(m); }
    this.fan.replaceChildren(...list);
    this.fan.classList.toggle('wait', left > 0);
    clearTimeout(this.waking); clearTimeout(this.closing);
    if (left > 0) this.waking = this.after(left, () => { if (this.fan) this.fan.classList.remove('wait'); });
    this.closing = this.after(this.D.show.fan, () => this.close());
  }
  turn() { this.page = (this.page + 1) % Math.ceil(this.mine.length / PAGE); snd('duel_draw'); this.draw(); }
  close() { clearTimeout(this.closing); if (this.fan) this.fan.remove(); this.fan = null; }
  toss(id) {
    if (performance.now() < this.until) return;
    this.until = performance.now() + this.D.cooldown * 1000;
    this.close();
    this.send(id);
    this.pop(ME, id);
  }

  /* ── At the thrower's own face ──────────────────────── */
  /** The other side threw one. */
  land(side, id) { if (side !== ME && !Settings.get('duelMute')) this.pop(side, id); }
  /** A portrait on the screen: its middle, top and bottom. */
  spot(side) {
    const r = this.photos[side].getBoundingClientRect(), o = this.hud.root.getBoundingClientRect();
    return r.width ? { x: r.left - o.left + r.width / 2, top: r.top - o.top, bottom: r.bottom - o.top, w: o.width, h: o.height } : null;
  }
  away(side) { if (this.up[side]) this.up[side].remove(); this.up[side] = null; }
  /** It pops out of the thrower's own portrait like a word said: over my face at the bottom, under theirs at the top. */
  pop(side, id) {
    const a = this.spot(side);
    if (!a) return;
    this.away(side);
    const e = this.up[side] = el('div', `sk-pop ${side === ME ? 'me' : 'foe'}`);
    e.append(picture(id));
    this.air.append(e);
    const size = e.offsetWidth, gap = 8;
    const x = Math.max(size / 2 + 4, Math.min(a.w - size / 2 - 4, a.x + size * 0.35));
    const y = side === ME ? Math.max(size / 2 + 4, a.top - gap - size / 2) : Math.min(a.h - size / 2 - 4, a.bottom + gap + size / 2);
    e.style.left = `${Math.round(x)}px`; e.style.top = `${Math.round(y)}px`;
    e.style.setProperty('--tail', `${Math.round(a.x - (x - size / 2))}px`); // (the tail points at the face)
    snd(SOUND[id] || 'pop');
    if (!calm()) {
      e.animate([{ transform: 'translate(-50%,-50%) scale(.15)', offset: 0 }, { transform: 'translate(-50%,-50%) scale(1.18) rotate(-7deg)', offset: 0.55 }, { transform: 'translate(-50%,-50%) scale(.94) rotate(4deg)', offset: 0.8 }, { transform: 'translate(-50%,-50%) scale(1) rotate(0)' }], { duration: IN_MS * 1.8, easing: 'ease-out' });
      this.photos[side].animate([{ transform: 'none' }, { transform: 'translateY(-6px) scale(1.08)' }, { transform: 'none' }], { duration: IN_MS * 1.6, easing: 'ease-out' }); // (the thrower's own little hop)
    }
    this.after(this.D.show.stay, () => {
      if (this.up[side] !== e) return;
      this.up[side] = null;
      e.animate([{ opacity: 1 }, { opacity: 0 }], { duration: OUT_MS, fill: 'forwards' }).finished.then(() => e.remove(), () => e.remove());
    });
  }
}
