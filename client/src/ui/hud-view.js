/**
 * Main HUD (target 01, contract contracts/01-hud.md). Pure view: no game, sound, storage or network.
 * Words arrive already translated and numbers already formatted in update(data); the view only adds its own aria
 * words (quest panel, lobby details, Start) through `t`. Pictures (the face, the coin counter node, the lobby ✕ and
 * drop-down) come in as nodes; icons by name through `icon(name)`.
 *
 * Two HUD anchors (ui2 anchor, screen corner + margin + safe area):
 * - top-left: ONE player card (face · "Lv N" + XP strip · coins; portrait = two rows in the same card) as high as the
 *   button row (--ui-hud-row-h), then the quest line right under it (--ui-hud-line-h); notices hang under that.
 * - top-right: the button row, right-aligned. Túi · Tủ đồ · Xã hội · Cài đặt keep this order at the right end;
 *   every other button (place buttons such as Bản đồ / Về nhà, the game's `extras`) is inserted on their LEFT, so
 *   the four never move. On a narrow phone the added buttons shrink first (the four keep their size), the card keeps
 *   its minimum and drops the face when the row is crowded (5+ buttons in portrait); never a second row, never an
 *   overlap.
 *
 * createHudView({ t, tn, icon, questTap, questPanel, lobbyStart, lobbyChip, button, placeButton })
 *   -> { el, update(data), destroy(), coins }
 * `coins` = the view's own coin number element (the counter target when the game passes no `card.coinsNode`).
 *
 * data = {
 *   card: null | { level, levelText, tier 0..5, xpFrac 0..1, xpTitle, coinsText, coinsTitle, coinsNode?: Node,
 *                  avatar?: Node|null, name?: (not drawn, DECIDED) }
 *   quest: null | { kind: 'task'|'claim'|'done'|'wait'|'lobby'|'live', icon, text, two, iconOnly, chevron, dot,
 *                   frac: 0..1|null, lobby: null|{ canStart, leave: Node, details: Node, dropped },
 *                   chip: null|{ icon, text, title } }
 *   buttons: [{ id, icon, label, visible, badge, on }]          the row (bag, wardrobe, friends, system, zoomap…)
 *   placeButtons: [{ id: 'home'|'visitHome', icon, label }]       Về nhà, in the row left of the four
 *   extras: [{ id, icon, label, visible?, badge?, on? }]          the game's extra icon buttons (DECIDED), leftmost
 * }
 */
import { anchor } from '../ui2/anchor.js';
import { button as uiButton } from '../ui2/button.js';
import { avatarEl, bar, count, dot, iconbtn } from '../ui2/widgets.js';
import { arm, node, setAttr, setClass, setText } from '../ui2/live.js';
import { loadFeature } from '../ui-packs/loader.js';
import { el } from '../ui2/dom.js';

/** The four fixed buttons, left to right; they always sit at the right end of the row in this order. */
const FIXED = ['bag', 'mybeasts', 'friends', 'system'];
const KINDS = ['task', 'claim', 'done', 'wait', 'lobby', 'live'];
/** Put one node (or nothing) in a box; same node = no DOM write. */
function put(box, child) {
  const n = node(child);
  if (n && n.nodeType) {
    if (box.firstChild !== n || box.childNodes.length !== 1) box.replaceChildren(n);
  } else if (box.firstChild) box.replaceChildren();
}

/** Show or hide a node (the `hidden` attribute); no write when it already is. */
function shown(n, on) {
  if (n.hidden !== !on) n.hidden = !on;
}

/** Swap the one class of a family (hd-t*, hd-k-*) that this node carries. */
function family(n, prefix, value) {
  const want = value ? prefix + value : '';
  for (const c of [...n.classList]) if (c.startsWith(prefix) && c !== want) n.classList.remove(c);
  if (want) setClass(n, want, true);
}

function str(v) {
  return v == null ? '' : String(v);
}

function frac(v) {
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : 0;
}

function badgeText(v) {
  const n = Math.floor(Number(v)) || 0;
  if (n <= 0) return '';
  return n > 9 ? '9+' : String(n);
}

function setVar(n, name, value) {
  const v = String(value);
  if (n.style.getPropertyValue(name) !== v) n.style.setProperty(name, v);
}

export function createHudView({ t, tn, icon, cardTap, questTap, questPanel, lobbyStart, lobbyChip, button, placeButton }) {
  void tn;
  const cb = { cardTap, questTap, questPanel, lobbyStart, lobbyChip, button, placeButton };
  const fire = (name, ...args) => { if (typeof cb[name] === 'function') cb[name](...args); };
  const pics = new Map(); /* icon name -> node, one picture per name and place */
  function pic(slot, name) {
    const key = slot + ':' + name;
    if (!name || typeof icon !== 'function') return null;
    if (!pics.has(key)) pics.set(key, icon(name) || null);
    return pics.get(key);
  }

  const root = el('div', 'hd');
  root.dataset.ui = 'hud';

  /* ---------- the player card ---------- */
  const card = el('div', 'hd-card');
  card.dataset.ui = 'hud-card';
  const face = avatarEl('span', 'hd-face');
  face.setAttribute('aria-hidden', 'true');
  const lv = el('div', 'hd-lv');
  const lvText = el('span', 'hd-lvtext');
  const lvLabel = el('span', 'hd-lvl');
  const lvNum = el('span', 'hd-lvn');
  lvText.append(lvLabel, lvNum);
  lv.append(lvText);
  const sep = el('span', 'hd-sep');
  sep.setAttribute('aria-hidden', 'true');
  const purse = el('div', 'hd-coin');
  purse.dataset.ui = 'hud-coins';
  const coinIco = el('span', 'hd-coin-ico');
  coinIco.setAttribute('aria-hidden', 'true');
  const coins = el('span', 'hd-coins');
  purse.append(coinIco, coins);
  const shirt = el('span', 'hd-shirt'); /* a small shirt on the face's corner: the card opens the wardrobe */
  shirt.setAttribute('aria-hidden', 'true');
  card.append(face, lv, sep, purse, shirt);
  arm(card, { act: 'card', ui: 'hud-card' }, () => { if (card.classList.contains('is-tap')) fire('cardTap'); });
  card.hidden = true;
  let coinNode = coins;
  let coinWide = 0;

  /* ---------- the quest line ---------- */
  const qrow = el('div', 'hd-qrow');
  qrow.hidden = true;
  const quest = el('div', 'hd-quest');
  quest.dataset.ui = 'hud-quest';
  const qline = el('div', 'hd-q-line');
  const qmain = el('button', 'hd-q-main');
  qmain.type = 'button';
  const qIco = el('span', 'hd-q-ico');
  qIco.setAttribute('aria-hidden', 'true');
  const qText = el('span', 'hd-q-text');
  qmain.append(qIco, qText);
  arm(qmain, { act: 'quest', ui: 'hud-quest-tap' }, () => fire('questTap'));
  const qStart = uiButton({ label: t('cloud.start'), kind: 'leaf', className: 'hd-q-start', act: 'lobby-start', ui: 'hud-lobby-start', onClick: () => fire('lobbyStart') });
  const qLeave = el('span', 'hd-q-leave');
  const qChev = el('button', 'hd-q-chev');
  qChev.type = 'button';
  qChev.setAttribute('aria-label', t('homequest.title'));
  qChev.setAttribute('title', t('homequest.title'));
  const qMark = el('span', 'hd-q-mark');
  qMark.setAttribute('aria-hidden', 'true');
  const qDot = dot({ label: '' });
  qChev.append(qMark);
  arm(qChev, { act: 'quest-panel', ui: 'hud-quest-panel' }, () => fire('questPanel'));
  qline.append(qmain);
  quest.append(qline);
  arm(quest, { act: 'quest-line', ui: 'hud-quest' }, () => fire('questTap')); /* any spot of the line (gaps, dot, padding) taps like the line */
  const qBar = bar({ value: 0, max: 1, ui: 'hud-lobby-bar' });
  qBar.el.classList.add('hd-q-bar');
  let qChip = null;
  const qDrop = el('div', 'hd-q-drop');
  qrow.append(quest);

  const tl = anchor({ zone: 'tl', ui: 'hud-tl', children: [card, qrow, qDrop] });
  qDrop.hidden = true;

  /* ---------- the button row ---------- */
  const row = el('div', 'hd-row');
  row.dataset.ui = 'hud-row';
  row.setAttribute('role', 'toolbar');
  const tr = anchor({ zone: 'tr', ui: 'hud-tr', children: [row] });
  const btns = new Map(); /* key -> { api, badge, in } */
  let firstRow = true;

  root.append(tl.el, tr.el);
  loadFeature('hud').catch(() => {});

  /* ---------- update ---------- */
  function drawCard(c) {
    shown(card, !!c);
    if (!c) return;
    const tap = c.tap === true;
    setClass(card, 'is-tap', tap);
    setAttr(card, 'role', tap ? 'button' : null);
    setAttr(card, 'tabindex', tap ? '0' : null);
    put(shirt, tap ? pic('shirt', 'shirt') : null);
    shown(shirt, tap && !!node(c.avatar));
    put(face, c.avatar);
    shown(face, !!node(c.avatar));
    setClass(card, 'has-face', !!node(c.avatar));
    /* the text key stays one string ("Lv 12"); the level number is cut off its end so label and number get their own weights */
    const full = str(c.levelText);
    const num = c.level == null ? '' : String(c.level);
    const cut = num ? full.lastIndexOf(num) : -1;
    if (cut >= 0 && cut + num.length === full.length) { setText(lvLabel, full.slice(0, cut)); setText(lvNum, num); }
    else { setText(lvLabel, full); setText(lvNum, ''); }
    family(lvText, 'hd-t', String(Math.max(0, Math.min(5, Math.floor(Number(c.tier)) || 0))));
    setAttr(lv, 'title', str(c.xpTitle) || null);
    put(coinIco, pic('coin', 'coin'));
    setAttr(purse, 'title', str(c.coinsTitle) || null);
    const given = node(c.coinsNode);
    const target = given && given.nodeType === 1 ? given : coins;
    if (coinNode !== target) {
      purse.replaceChild(target, coinNode);
      coinNode = target;
    }
    if (target === coins) {
      const s = str(c.coinsText);
      setText(coins, s);
      /* the number rolls many times a second: reserve the widest width seen, so the card never jitters */
      if (s.length > coinWide) { coinWide = s.length; setVar(coins, '--hd-cw', coinWide); }
    }
  }

  function drawQuest(q) {
    shown(qrow, !!q);
    if (!q) { shown(qDrop, false); return; }
    const kind = KINDS.includes(q.kind) ? q.kind : 'task';
    family(quest, 'hd-k-', kind);
    put(qIco, pic('q', str(q.icon) || 'star'));
    setText(qText, str(q.text));
    setClass(quest, 'is-icononly', !!q.iconOnly);
    setAttr(qmain, 'aria-label', q.iconOnly || !str(q.text) ? (kind === 'lobby' ? t('homequest.lobbyOpen') : t('homequest.title')) : null);
    setAttr(qmain, 'title', str(q.text) || null);
    const lobby = kind === 'lobby' && q.lobby ? q.lobby : null;
    setAttr(qmain, 'aria-expanded', lobby ? (lobby.dropped ? 'true' : 'false') : null);
    /* lobby: Start (organizer), the game's armed ✕ */
    const start = !!(lobby && lobby.canStart);
    if (start && qStart.el.parentNode !== qline) qline.insertBefore(qStart.el, qline.children[1] || null);
    else if (!start && qStart.el.parentNode) qStart.el.remove();
    const leave = lobby ? node(lobby.leave) : null;
    put(qLeave, leave);
    if (leave && qLeave.parentNode !== qline) qline.insertBefore(qLeave, qChev.parentNode === qline ? qChev : null);
    else if (!leave && qLeave.parentNode) qLeave.remove();
    /* the chevron (opens the quest panel) with its red dot */
    if (q.chevron && qChev.parentNode !== qline) qline.append(qChev);
    else if (!q.chevron && qChev.parentNode) qChev.remove();
    if (q.chevron && q.dot && qDot.el.parentNode !== qChev) qChev.append(qDot.el);
    else if (!(q.chevron && q.dot) && qDot.el.parentNode) qDot.el.remove();
    /* lobby progress bar under the line */
    const hasBar = kind === 'lobby' && q.frac != null;
    if (hasBar) {
      qBar.update({ value: frac(q.frac), max: 1, ui: 'hud-lobby-bar' });
      if (qBar.el.parentNode !== quest) quest.append(qBar.el);
    } else if (qBar.el.parentNode) qBar.el.remove();
    setClass(quest, 'has-bar', hasBar);
    /* the round chip beside the line */
    if (q.chip) {
      const chipData = {
        label: str(q.chip.text) || str(q.chip.title),
        title: str(q.chip.title) || null,
        icon: pic('chip', str(q.chip.icon)),
        kind: 'secondary',
        className: 'hd-chip' + (str(q.chip.text) ? '' : ' hd-chip-ico'),
        iconOnly: !str(q.chip.text),
        act: 'lobby-chip',
        ui: 'hud-quest-chip',
        onClick: () => fire('lobbyChip'),
      };
      if (!qChip) qChip = uiButton(chipData);
      else qChip.update(chipData);
      if (qChip.el.parentNode !== qrow) qrow.append(qChip.el);
    } else if (qChip && qChip.el.parentNode) qChip.el.remove();
    /* the lobby drop-down (the game's node), open while `dropped` */
    const details = lobby && lobby.dropped ? node(lobby.details) : null;
    put(qDrop, details);
    shown(qDrop, !!details);
  }

  /** The row, left to right: extras, place buttons, other buttons (Bản đồ), then the fixed four. */
  function rowItems(d) {
    const out = [];
    for (const x of Array.isArray(d.extras) ? d.extras : []) {
      if (x && x.id != null && x.visible !== false) out.push({ key: 'x:' + x.id, act: 'extra', item: x });
    }
    for (const p of Array.isArray(d.placeButtons) ? d.placeButtons : []) {
      if (p && p.id != null && p.visible !== false) out.push({ key: 'p:' + p.id, act: 'place', item: p });
    }
    const list = (Array.isArray(d.buttons) ? d.buttons : []).filter((b) => b && b.id != null && b.visible);
    for (const b of list) if (!FIXED.includes(String(b.id))) out.push({ key: 'b:' + b.id, act: 'btn', item: b });
    for (const id of FIXED) {
      const b = list.find((x) => String(x.id) === id);
      if (b) out.push({ key: 'b:' + id, act: 'btn', item: b, fixed: true });
    }
    return out;
  }

  function drawRow(d) {
    const items = rowItems(d);
    const fixedCount = items.filter((x) => x.fixed).length;
    const addedCount = items.length - fixedCount;
    const seen = new Set();
    items.forEach((it, i) => {
      seen.add(it.key);
      const b = it.item;
      const id = String(b.id);
      let rec = btns.get(it.key);
      const text = badgeText(b.badge);
      if (!rec) rec = { api: null, badge: null, key: it.key };
      if (text && !rec.badge) rec.badge = count({ text, ui: null });
      else if (text) rec.badge.update({ text });
      const data = {
        icon: pic('row', str(b.icon)),
        label: str(b.label),
        bare: true,
        pressed: !!b.on,
        badge: text ? rec.badge : null,
        act: it.act,
        id,
        ui: ['hud-btn', id.toLowerCase().replace(/[^a-z0-9-]/g, '')].join('-'),
        onClick: () => (it.act === 'place' ? fire('placeButton', id) : fire('button', id)),
      };
      if (!rec.api) {
        rec.api = iconbtn(data);
        setClass(rec.api.el, 'hd-btn', true);
        if (!firstRow) setClass(rec.api.el, 'hd-in', true); /* pops in when it appears after the first draw */
        btns.set(it.key, rec);
      } else rec.api.update(data);
      setClass(rec.api.el, 'hd-flex', !it.fixed);
      /* portrait grid (hud.css, right to left): the fixed buttons take cells 1..f of row 1 by their place, the added ones
         fill row 2 in reverse DOM order, so they read left to right again; hidden ones take no cell */
      setVar(rec.api.el, '--hd-c', it.fixed ? fixedCount - (i - addedCount) : '');
      setVar(rec.api.el, '--hd-o', it.fixed ? '' : -i);
      if (row.children[i] !== rec.api.el) row.insertBefore(rec.api.el, row.children[i] || null);
    });
    for (const [key, rec] of btns) {
      if (!seen.has(key)) { rec.api.el.remove(); btns.delete(key); }
    }
    const fixed = items.filter((x) => x.fixed).length;
    setVar(root, '--hd-n', items.length);
    setVar(root, '--hd-f', fixed);
    setVar(root, '--hd-k', Math.max(1, items.length - fixed));
    setVar(root, '--hd-k0', Math.min(4, items.length - fixed));
    firstRow = false;
  }

  /* every draw step writes only what changed, so the same data again = no DOM write */
  function update(data) {
    const d = data && typeof data === 'object' ? data : {};
    drawCard(d.card && typeof d.card === 'object' ? d.card : null);
    drawQuest(d.quest && typeof d.quest === 'object' ? d.quest : null);
    drawRow(d);
  }

  function destroy() {
    tl.destroy();
    tr.destroy();
    pics.clear();
    btns.clear();
  }

  return { el: root, update, destroy, coins };
}
