/**
 * How to play (target 26, the duel "?"). Pure view: no game, sound, storage or network.
 * Texts come from `t`, numbers and pictures from `update(data)`; ✕ and the book button go out through callbacks.
 * Layout follows the design: titled sections. Turn = four step chips (icon + short word) joined by arrows, each with one
 * caption line; the combo row (pictures, sentence, book button); the element ring with its caption; the goal (pictures,
 * sentence, slots). Full panel, as tall as its content (`fit`), centred; the body scrolls under the header when short.
 * Portrait: chips 2x2, sections stacked. Landscape: chips in one row, then ring | goal + combo side by side.
 *
 * createDuelHelpView({ t, onClose, onSeeBook }) -> { el, update(data), destroy() }
 * data: { eggsPerTurn, huntPerTurn, counterPct, carryGoal,
 *         elements: [{ id, name, icon: Node }] (beating order: each beats the next, the last beats the first),
 *         art: { steps: [Node x4] (draw, play, hunt, end icons), goal: [Node...] (goal pictures) },
 *         combo: { cards: [Node, Node, Node], burst: Node } }
 */
import { panel } from '../ui2/panel.js';
import { button } from '../ui2/button.js';
import { setAttr, setText } from '../ui2/live.js';
import { loadFeature } from '../ui-packs/loader.js';
import { el } from '../ui2/dom.js';
import { section } from '../ui2/widgets.js';
import { rowEl } from '../ui2/list.js';
import { tileEl } from '../ui2/tiles.js';

const SVG = 'http://www.w3.org/2000/svg';

function glyph(text, cls) {
  const s = el('span', cls);
  s.textContent = text;
  s.setAttribute('aria-hidden', 'true');
  return s;
}
function isNode(v) { return !!(v && v.nodeType === 1); }
/** Puts one picture node in a box; same node = no write. */
function hold(box, pic) {
  const want = isNode(pic) ? pic : null;
  if (box.firstChild === want && box.childNodes.length === (want ? 1 : 0)) return;
  if (want) box.replaceChildren(want); else box.replaceChildren();
}
function nodesIn(box, list) {
  const want = (Array.isArray(list) ? list : []).filter(isNode);
  if (box.childNodes.length === want.length && want.every((n, i) => box.childNodes[i] === n)) return;
  box.replaceChildren(...want);
}
function num(v) { return Number.isFinite(+v) ? String(Math.round(+v)) : ''; }

export function createDuelHelpView({ t, onClose, onSeeBook } = {}) {
  const tx = (key, vars) => (typeof t === 'function' ? t(key, vars) : key);
  const fire = (fn, ...a) => { if (typeof fn === 'function') fn(...a); };

  /* ---------- section 1: the turn (four chips, arrows, one caption each) ---------- */
  const steps = el('div', 'dh-steps');
  steps.setAttribute('role', 'list');
  const chips = [];
  [1, 2, 3, 4].forEach((n, i) => {
    if (i) steps.append(glyph('\u2192', 'dh-arw dh-arw' + i));
    const cell = el('div', 'dh-step dh-step' + n);
    cell.setAttribute('role', 'listitem');
    const chip = rowEl('card', 'span', 'dh-chip');
    const ico = el('span', 'dh-chipico');
    const word = el('span', 'dh-chipword');
    chip.append(ico, word);
    const cap = el('p', 'dh-cap');
    cell.append(chip, cap);
    steps.append(cell);
    chips.push({ ico, word, cap });
  });
  const turnSec = section({ ui: 'duelhelp-turn', body: [steps] });

  /* ---------- section 2: the combo row ---------- */
  const comboPics = el('span', 'dh-combopics');
  const comboCards = [el('span', 'dh-mini'), el('span', 'dh-mini'), el('span', 'dh-mini')];
  const burst = el('span', 'dh-burst');
  comboPics.append(comboCards[0], glyph('+', 'dh-join'), comboCards[1], glyph('+', 'dh-join'), comboCards[2], glyph('\u2192', 'dh-arw'), burst);
  const comboLine = el('p', 'dh-comboline');
  const seeClick = () => fire(onSeeBook);
  const seeBtn = button({ kind: 'leaf', label: tx('duel.comboSee'), className: 'dh-see', act: 'book', onClick: seeClick });
  const comboRow = rowEl('wrap', 'div', 'dh-combo');
  const comboText = el('div', 'dh-combotext');
  comboText.append(comboPics, comboLine);
  comboRow.append(comboText, seeBtn.el);
  const comboSec = section({ ui: 'duelhelp-combo', body: [comboRow] });

  /* ---------- section 3: the element ring ---------- */
  const ring = el('div', 'dh-ring');
  const ringSvg = document.createElementNS(SVG, 'svg');
  ringSvg.setAttribute('viewBox', '0 0 100 100');
  ringSvg.setAttribute('class', 'dh-arcs');
  ringSvg.setAttribute('aria-hidden', 'true');
  ring.append(ringSvg);
  let ringCount = -1;
  const gems = [];
  const beatsLine = el('p', 'dh-beats');
  const ringBox = el('div', 'dh-ringbox');
  ringBox.append(ring, beatsLine);
  const ringSec = section({ ui: 'duelhelp-ring', body: [ringBox] });

  /* arrows along the circle from each gem to the next (clockwise from the top) */
  function drawArcs(n) {
    const kids = [];
    const R = 38;
    const gap = n > 1 ? Math.min(22, 180 / n - 4) : 0;
    const at = (deg) => [50 + R * Math.cos((deg * Math.PI) / 180), 50 + R * Math.sin((deg * Math.PI) / 180)];
    const f = (v) => v.toFixed(2);
    for (let i = 0; i < n && n > 1; i++) {
      const a0 = -90 + (360 * i) / n + gap;
      const a1 = -90 + (360 * (i + 1)) / n - gap;
      const [x0, y0] = at(a0);
      const [x1, y1] = at(a1);
      const p = document.createElementNS(SVG, 'path');
      p.setAttribute('class', 'dh-arc');
      p.setAttribute('fill', 'none');
      p.setAttribute('stroke-width', '2.6');
      p.setAttribute('stroke-linecap', 'round');
      p.setAttribute('d', `M${f(x0)} ${f(y0)} A${R} ${R} 0 0 1 ${f(x1)} ${f(y1)}`);
      // arrow head: tangent direction at the end of a clockwise arc
      const r = (a1 * Math.PI) / 180;
      const tx0 = -Math.sin(r);
      const ty0 = Math.cos(r);
      const nx = Math.cos(r);
      const ny = Math.sin(r);
      const L = 6;
      const W = 3.6;
      const bx = x1 - tx0 * L;
      const by = y1 - ty0 * L;
      const head = document.createElementNS(SVG, 'path');
      head.setAttribute('class', 'dh-head');
      head.setAttribute('d', `M${f(x1 + tx0 * 1)} ${f(y1 + ty0 * 1)} L${f(bx + nx * W)} ${f(by + ny * W)} L${f(bx - nx * W)} ${f(by - ny * W)} Z`);
      kids.push(p, head);
    }
    ringSvg.replaceChildren(...kids);
  }

  function gemAt(i) {
    if (!gems[i]) {
      const g = tileEl('span', 'dh-gem dh-at' + i);
      const pic = el('span', 'dh-gempic');
      const name = el('span', 'dh-gemname');
      g.append(pic, name);
      gems[i] = { g, pic, name, id: '' };
    }
    return gems[i];
  }

  /* ---------- section 4: the goal ---------- */
  const goalPics = tileEl('span', 'dh-goalpics');
  const goalLine = el('p', 'dh-goalline');
  const cells = el('div', 'dh-cells');
  cells.setAttribute('aria-hidden', 'true');
  const goalBox = rowEl('card', 'div', 'dh-goalbox');
  const goalText = el('div', 'dh-goaltext');
  goalText.append(goalLine, cells);
  goalBox.append(goalPics, goalText);
  const goalSec = section({ ui: 'duelhelp-goal', body: [goalBox] });
  for (const sec of [turnSec, comboSec, ringSec, goalSec]) sec.el.classList.add('ui-rowcard', 'dh-sec');
  turnSec.el.classList.add('dh-sec-turn');
  comboSec.el.classList.add('dh-sec-combo');
  ringSec.el.classList.add('dh-sec-ring');
  goalSec.el.classList.add('dh-sec-goal');

  /* ---------- shell ---------- */
  const body = el('div', 'dh-body');
  body.append(turnSec.el, ringSec.el, goalSec.el, comboSec.el);
  const shell = { kind: 'full', fit: true, ui: 'duelhelp', closeUi: 'duelhelp-close', onClose: () => fire(onClose), body: [body] };
  const frame = panel({ ...shell, title: tx('duel.howTo'), closeLabel: tx('duel.close') });
  frame.el.setAttribute('role', 'dialog');
  loadFeature('duelhelp').catch(() => {});

  let last = null;
  function update(data = {}) {
    const d = data || {};
    const art = d.art || {};
    const combo = d.combo || {};
    const title = tx('duel.howTo');
    const closeLabel = tx('duel.close');
    if (!last || last.title !== title || last.closeLabel !== closeLabel) {
      frame.update({ ...shell, title, closeLabel });
    }
    last = { title, closeLabel };

    turnSec.update({ ui: 'duelhelp-turn', title: tx('duel.helpSecTurn'), body: [steps] });
    comboSec.update({ ui: 'duelhelp-combo', title: tx('duel.helpSecCombo'), body: [comboRow] });
    ringSec.update({ ui: 'duelhelp-ring', title: tx('duel.helpSecRing'), body: [ringBox] });
    goalSec.update({ ui: 'duelhelp-goal', title: tx('duel.helpSecGoal'), body: [goalBox] });

    // the turn
    const pics = Array.isArray(art.steps) ? art.steps : [];
    const words = [tx('duel.helpChip1'), tx('duel.helpChip2'), tx('duel.helpChip3'), tx('duel.endTurn')];
    const lines = [tx('duel.help1', { n: num(d.eggsPerTurn) }), tx('duel.help2'), tx('duel.help3', { n: num(d.huntPerTurn) }), tx('duel.help4')];
    chips.forEach((c, i) => { hold(c.ico, pics[i]); setText(c.word, words[i]); setText(c.cap, lines[i]); });

    // combo
    const cs = Array.isArray(combo.cards) ? combo.cards : [];
    comboCards.forEach((c, i) => hold(c, cs[i]));
    hold(burst, combo.burst);
    setText(comboLine, tx('duel.helpCombo'));
    seeBtn.update({ kind: 'leaf', label: tx('duel.comboSee'), className: 'dh-see', act: 'book', onClick: seeClick });

    // ring
    const els = Array.isArray(d.elements) ? d.elements : [];
    if (els.length !== ringCount) {
      ringCount = els.length;
      drawArcs(ringCount);
      setAttr(ring, 'data-n', String(ringCount));
    }
    const kids = [ringSvg];
    els.forEach((e, i) => {
      const g = gemAt(i);
      const id = String((e && e.id) || '');
      if (g.id !== id) { g.g.className = 'ui-tile dh-gem dh-at' + i + (id ? ' dh-el-' + id : ''); g.id = id; }
      hold(g.pic, e && e.icon);
      setText(g.name, (e && e.name) || '');
      kids.push(g.g);
    });
    const sameRing = ring.childNodes.length === kids.length && kids.every((k, i) => ring.childNodes[i] === k);
    if (!sameRing) ring.replaceChildren(...kids);
    setAttr(ring, 'role', 'img');
    setAttr(ring, 'aria-label', els.map((e) => (e && e.name) || '').join(' \u2192 '));
    setText(beatsLine, tx('duel.helpBeats', { n: num(d.counterPct) }));

    // goal
    nodesIn(goalPics, art.goal);
    const want = Math.max(0, Math.min(12, Math.round(+d.carryGoal || 0)));
    while (cells.childElementCount < want) cells.append(tileEl('span', 'dh-cell'));
    while (cells.childElementCount > want) cells.lastElementChild.remove();
    setText(goalLine, tx('duel.helpGoal', { n: num(d.carryGoal) }));
  }

  function destroy() {
    seeBtn.destroy && seeBtn.destroy();
    [turnSec, comboSec, ringSec, goalSec].forEach((x) => x.destroy && x.destroy());
    frame.destroy();
  }

  return { el: frame.el, update, destroy };
}
