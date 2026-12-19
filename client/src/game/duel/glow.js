/**
 * The combos over the table while a player may move (play.js): what is charged glows, what one card more would complete is
 * linked and lit ("1 con nữa!"), the foe's is warned of, the big button calls what is ready, a shield lies where nobody
 * may hunt. What there is to show: hints.js.
 */
import './glow.css';
import gameData from '@shared/game-data';
import { el, btn } from '../../ui/dom.js';
import { pixelIcon } from '../../ui/icons.js';
import { t } from '../../i18n.js';
import { hintsOf } from './hints.js';
import { comboIcon, comboName, comboTone, comboAbout } from './combos.js';
import { pictureOf, nameOf } from './pics.js';
import { partOf } from '@shared/duel/combos';

const D = gameData.duel, SVG = 'http://www.w3.org/2000/svg', HAND_MS = 200; // (the hand is in its place by then)
const mid = pts => [pts.reduce((s, p) => s + p[0], 0) / pts.length, pts.reduce((s, p) => s + p[1], 0) / pts.length];
const path = pts => pts.map(p => p.map(v => v.toFixed(1)).join()).join(' ');

export class Glow {
  /** @param play play.js Play */
  constructor(play) {
    this.play = play;
    this.svg = document.createElementNS(SVG, 'svg'); this.svg.setAttribute('class', 'gl-svg');
    this.tags = el('div', 'gl-tags');
    this.call = btn('', () => this.press(), 'gl-call');
    this.call.hidden = true;
    play.layer.prepend(this.svg); play.layer.append(this.tags);
    play.show.hud.root.append(this.call);
  }
  free() { clearTimeout(this.timer); this.hush(); this.svg.remove(); this.tags.remove(); this.call.remove(); }
  clear() { clearTimeout(this.timer); this.hush(); this.ones = []; this.svg.replaceChildren(); this.tags.replaceChildren(); this.call.hidden = true; }
  /** The "1 more!" bubble under a point of the layer (`emptyOnly`: only the one that stands on an empty slot), or null. */
  tagAt(x, y, emptyOnly = false) {
    const u = this.play.show.hud.lay.u;
    return (this.ones || []).find(o => (!emptyOnly || o.empty) && Math.abs(x - o.x) <= o.el.offsetWidth * u / 2 + 6 && Math.abs(y - o.y) <= o.el.offsetHeight * u / 2 + 6) || null;
  }
  /** What is missing of this combo: the elements or the beasts it still wants, by name. */
  missing(id) {
    const c = D.combos[id], mine = this.play.view.players[0].slots.filter(u => u && !u.hid && u.kind === 'beast' && u.up), have = partOf(c, mine);
    let list;
    if (c.kind === 'element') list = [gameData.spirits.elements[c.of].name];
    else if (c.kind === 'ring') list = c.of.filter(e => !mine.some(u => u.el === e)).map(e => gameData.spirits.elements[e].name);
    else if (c.kind === 'pair') list = c.of.filter(l => !mine.some(u => l.includes(u.id))).map(l => nameOf(l[0]));
    else list = (c.of || []).filter(b => !have.some(u => u.id === b)).map(nameOf);
    if (!list.length && c.trick) list = [t(`duel.trick_${c.trick}`)];
    const names = list.slice(0, 3).join(', ') + (list.length > 3 ? '…' : '');
    return !names ? '?' : t(list.length > 1 && c.kind !== 'ring' ? 'duel.hintOneOf' : 'duel.hintMissing', { list: names }); // (a group or a pair: any one of them completes it)
  }
  /** One short line in the free band between the two rows (never over a card: its width grows before its text gets any smaller), the combo's name, what it does, what is missing. It goes at the next touch of the screen, which still does what it would. */
  explain(o) {
    this.hush();
    const { play } = this, u = play.show.hud.lay.u, W = play.layer.clientWidth, H = play.layer.clientHeight;
    const e = el('div', 'gl-tag gl-say', t('duel.hintLine', { name: comboName(o.id), does: comboAbout(o.id), what: this.missing(o.id) }));
    e.style.visibility = 'hidden'; e.style.left = '0px'; play.layer.append(e); // (at the left edge while it is measured: its width is not cut short by the room to its right)
    const slots = play.slots(), rows = side => slots.flatMap(s => play.corners(side, s, 1).map(p => p[1]));
    const top = Math.max(...rows(1)) + 6 * u, bottom = Math.min(...rows(0)) - 30 * u - 4 * u; // (the claws over my cards stay free as well)
    let k = 1;
    for (const w of [250, W * 0.5, W * 0.9]) { // (wider = fewer lines)
      e.style.maxWidth = `${Math.round(Math.min(w, W * 0.94 / u))}px`;
      if (e.offsetHeight * u <= bottom - top) break;
    }
    e.style.boxSizing = 'border-box'; e.style.width = `${e.offsetWidth}px`; // (the width found stays whatever room is left of it)
    if (e.offsetHeight * u > bottom - top) { k = Math.max(0.6, (bottom - top) / (e.offsetHeight * u)); e.style.setProperty('--u', String(u * k)); }
    const half = e.offsetWidth * u * k / 2 + 6, h = e.offsetHeight * u * k;
    e.style.left = `${Math.round(Math.max(half, Math.min(W - half, o.x)))}px`;
    e.style.top = `${Math.round(Math.max(h / 2 + 4, Math.min(H - h / 2 - 4, (top + bottom) / 2)))}px`;
    e.style.visibility = '';
    this.say = e;
    this.away = () => this.hush();
    document.addEventListener('pointerdown', this.away, { capture: true, once: true }); // (a listener only: the touch is not stopped)
    this.sayTimer = setTimeout(() => this.hush(), 5000);
  }
  hush() { clearTimeout(this.sayTimer); if (this.say) this.say.remove(); this.say = null; if (this.away) document.removeEventListener('pointerdown', this.away, true); this.away = null; }
  press() { const a = this.act; if (!a || !this.play.on) return; this.call.hidden = true; this.play.act(a); }

  draw() {
    const { play } = this;
    this.clear();
    if (!play.on || !play.view) return;
    this.ones = [];
    const picked = play.pick, h = hintsOf(D, play.view, play.legal), S = [], tags = [];
    const poly = (pts, cls) => { const e = document.createElementNS(SVG, 'polygon'); e.setAttribute('points', path(pts)); e.setAttribute('class', cls); S.push(e); };
    const line = (pts, cls) => { if (pts.length < 2) return; const e = document.createElementNS(SVG, 'polyline'); e.setAttribute('points', path(pts)); e.setAttribute('class', cls); S.push(e); };
    const tag = (x, y, cls, ...kids) => { const e = el('span', `gl-tag ${cls}`); e.append(...kids); e.style.left = `${Math.round(x)}px`; e.style.top = `${Math.round(y)}px`; tags.push(e); return e; };
    const at = (side, slot) => mid(play.corners(side, slot)), middle = (side, slots) => mid(slots.map(s => at(side, s)));
    for (const c of h.charged) {
      for (const s of c.slots) poly(play.corners(c.side, s, 1.06), `gl-charge${c.side ? ' foe' : ''}${c.ready ? ' ready' : ''}`);
      const [x, y] = middle(c.side, c.slots);
      tag(x, y, c.side ? 'warn' : 'mine', comboIcon(c.id), el('b', '', c.side ? t('duel.beware') : comboName(c.id)));
    }
    if (h.foe) { const pts = h.foe.have.map(s => at(1, s)), [x, y] = mid(pts); line(pts, 'gl-line foe'); tag(x, y, 'warn soft', el('b', '', t('duel.beware'))); }
    const lit = [];
    for (const m of h.mine) {
      if (m.have.length > 1) line(m.have.map(s => at(0, s)), 'gl-line');
      for (const s of m.turn) poly(play.corners(0, s, 1.04), 'gl-slot');
      if (m.slots.length && m.have.length) {
        const s = m.slots[0];
        poly(play.corners(0, s, 0.96), 'gl-slot');
        if (!picked) { const [x, y] = at(0, s); this.ones.push({ id: m.id, x, y, empty: true, el: tag(x, y, `one ${comboTone(m.id)}`, comboIcon(m.id), el('b', '', t('duel.oneMore'))) }); }
      } else if (m.cards.length && m.have.length && !picked) { const [x, y] = at(0, m.have[0]); this.ones.push({ id: m.id, x, y, empty: false, el: tag(x, y, `one ${comboTone(m.id)}`, comboIcon(m.id), el('b', '', t('duel.oneCard'))) }); }
      lit.push(...m.cards);
    }
    for (const m of h.mates) { const c = play.corners(m.side, m.slot), e = tag((c[0][0] + c[3][0]) / 2, c[3][1] - (c[3][1] - c[0][1]) * 0.42, 'mate', pictureOf({ id: m.mate, kind: 'beast' }, 'gl-mate')); e.title = comboName(m.id); }
    // nobody may hunt there
    for (const side of [0, 1]) if (play.view.players[side].safe > 0) for (const s of play.slots()) if (play.view.players[side].slots[s]) { const e = tag(...at(side, s), 'safe', pixelIcon('shield')); e.title = t('duel.safeHere'); }
    this.svg.replaceChildren(...S); this.tags.replaceChildren(...tags);
    this.button();
    if (lit.length) this.timer = setTimeout(() => { for (const c of play.show.handsOf[0]) if (lit.includes(c.uid) && play.on && !(play.pick && play.pick.c === c)) c.rim('lit'); }, HAND_MS); // (the card's own light: cards.js rim)
  }
  /** The big one that may be called now. */
  button() {
    const { play } = this, a = this.act = play.legal.find(x => x.do === 'call') || null;
    this.call.hidden = !a;
    if (!a) return;
    const c = D.combos[a.combo], inner = el('span', 'gl-in'), tall = play.show.tall;
    inner.append(comboIcon(a.combo), el('b', '', c.kind === 'group' ? comboName(a.combo) : t('duel.summon')));
    this.call.className = `gl-call ${comboTone(a.combo)}${tall ? '' : ' wide'}`;
    this.call.replaceChildren(inner);
    // upright: at the right edge, in the strip of grass between the two rows (the claws over mine stay free); sideways: over the end of the turn
    const u = play.show.hud.lay.u, claws = 30 * u;
    this.call.style.top = tall ? `${Math.round((Math.max(...play.corners(1, 2).map(p => p[1])) + Math.min(...play.corners(0, 2).map(p => p[1])) - claws) / 2)}px` : '';
  }
}
