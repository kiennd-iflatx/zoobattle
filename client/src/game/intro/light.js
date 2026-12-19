/**
 * The one lit thing: the rest of the screen dimmed (a canvas an eighth of the screen's size, stretched over it: nothing for
 * the weakest phone), a hand that shows the tap, a few words, and "Bỏ qua". It takes every touch: one on the lit thing is
 * the tap, any other only makes the hand hop.
 */
import { btn, el, viewport } from '../../ui/dom.js';
import { t } from '../../i18n.js';

const SHRINK = 8, DIM = 'rgba(26, 15, 8, .62)', FINGER = 46, EASE = 11, EDGE = 10;
const HAND = '<svg viewBox="0 0 24 28" aria-hidden="true"><path d="M8 14V4.2a2.3 2.3 0 0 1 4.6 0V11l6 1.5a2.8 2.8 0 0 1 2.1 3.1l-.9 6.3a4 4 0 0 1-4 3.5h-4.6a4 4 0 0 1-3.2-1.6L3 17.8c-.9-1.4.7-3.3 2.3-2.4L8 17z" fill="#ffe2bd" stroke="#4a3320" stroke-width="2" stroke-linejoin="round"/></svg>'; // (the lesson's hand)
const again = (e, cls) => { e.classList.remove(cls); void e.offsetWidth; e.classList.add(cls); };

export class Light {
  constructor({ skip }) {
    this.root = el('div', 'in-light');
    this.dim = el('canvas', 'in-dim');
    this.hand = el('div', 'in-hand'); this.hand.innerHTML = HAND;
    this.words = el('div', 'in-words');
    this.root.append(this.dim, this.words, this.hand);
    this.skipper = btn(t('homequest.skip'), skip, 'in-skip');
    document.body.append(this.root, this.skipper);
    this.root.addEventListener('pointerdown', e => { e.preventDefault(); this.touch(e.clientX, e.clientY); });
    this.root.addEventListener('contextmenu', e => e.preventDefault());
    this.spec = null; this.now = null;
    this.hide();
  }
  /** `at()` → { x, y, r } px, or null while it cannot be seen; `pass`: a hint over something that takes its own touches; `say`: only the words. */
  show({ at, words = '', tapped = null, pass = false, say = false }) {
    this.spec = { at, tapped }; this.now = null; this.drawn = '';
    this.words.textContent = words ? t(`homequest.intro_${words}`) : '';
    this.words.hidden = !words;
    this.size = null;
    this.root.classList.toggle('pass', pass);
    this.root.classList.toggle('say', say);
  }
  hide() { this.spec = null; this.root.classList.remove('on', 'pass', 'say'); }
  /** It takes no touch any more (the buttons come out). */
  off() { this.hide(); this.root.remove(); this.skipper.remove(); }
  free() { this.off(); }
  touch(x, y) {
    const p = this.spec && this.spec.tapped && this.spec.at();
    if (p && Math.hypot(x - p.x, y - p.y) <= Math.max(FINGER, p.r * 1.2)) this.press();
    else if (this.spec) again(this.hand, 'hop');
  }
  press() { const s = this.spec; if (s && s.tapped && this.now) s.tapped(true); }

  frame(dt, over) {
    this.root.classList.toggle('over', over);
    const p = this.spec && this.spec.at();
    this.root.classList.toggle('on', !!p);
    if (!p) return;
    const k = this.now ? 1 - Math.exp(-EASE * dt) : 1, n = this.now || (this.now = { x: p.x, y: p.y, r: p.r * 3 });
    n.x += (p.x - n.x) * k; n.y += (p.y - n.y) * k; n.r += (p.r - n.r) * (1 - Math.exp(-EASE * dt));
    const key = `${Math.round(n.x * 2)}|${Math.round(n.y * 2)}|${Math.round(n.r)}|${viewport.w}|${viewport.h}`;
    if (key === this.drawn) return;
    this.drawn = key;
    this.draw(n);
    // the finger's tip on the thing's lower half; the words over it, under it when it is high up
    const low = n.y > viewport.h - 110, hy = n.y + (low ? -0.3 : 0.3) * Math.min(n.r, 60);
    this.hand.style.transform = `translate(${n.x.toFixed(1)}px, ${hy.toFixed(1)}px)`;
    this.hand.classList.toggle('above', low);
    this.hand.classList.toggle('left', n.x > viewport.w - 60);
    if (!this.size) this.size = { w: this.words.offsetWidth, h: this.words.offsetHeight };
    // the words sit at the screen's edge farthest from the lit thing (the middle stays free), over the thing's own column when it fits
    const { w, h } = this.size, edge = n.y > viewport.h / 2 ? 64 : n.y + Math.min(n.r, 60) + 74, // (a thing high up: the words just under its finger, never down on the buttons)
       y = Math.max(8, Math.min(viewport.h - h - 8, edge));
    const x = Math.min(viewport.w - EDGE - w, Math.max(EDGE, n.x - w / 2));
    this.words.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
  }
  draw({ x, y, r }) {
    const c = this.dim, w = Math.ceil(viewport.w / SHRINK), h = Math.ceil(viewport.h / SHRINK), g = c.getContext('2d');
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    x *= w / viewport.w; y *= h / viewport.h; r /= SHRINK;
    g.globalCompositeOperation = 'copy';
    g.fillStyle = DIM; g.fillRect(0, 0, w, h);
    g.globalCompositeOperation = 'destination-out';
    const hole = g.createRadialGradient(x, y, r * 0.8, x, y, r * 1.5 + 2);
    hole.addColorStop(0, 'rgba(0,0,0,1)'); hole.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = hole; g.fillRect(0, 0, w, h);
  }
}
