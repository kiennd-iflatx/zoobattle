/**
 * The two small cards of teasing (server/src/home-friends/teases.js): at my home, what a friend left on it and the ways to undo it
 * (the statue: beat them, kick it over; a prank: its chore, beat them, a few coins; the switch "no pranks"); at a friend's home,
 * which prank to play (and on which beast). Opened from ./plugin.js (the chip, a tap on the statue) and ./panel.js (the friend's row).
 */
import gameData from '@shared/game-data';
import { beastCard } from '@shared/duel/cards';
import { makePanel, el } from '../../ui/panel-shell.js';
import { sideShell } from '../../ui/side-shell.js';
import { createTeaseView } from '../../ui/tease-view.js';
import { viewIcon } from '../../ui/pack-icon.js';
import { hang } from '../../ui/hang.js';
import { formatBig } from '../../ui/big-number.js';
import { UI } from '../../ui/hud.js';
import { Sound } from '../../audio/sound.js';
import { getWorld } from '../state.js';
import { t, tn } from '../../i18n.js';
import { F, send, changed } from './state.js';
import { face, line, named, act } from './pieces.js';
import { challenge } from './challenge.js';
import { gateSpend } from '../../ui/spend.js';

const T = gameData.homeFriends.teases, KINDS = Object.keys(T.pranks.kinds), HOUR = 3600000;
const ICON = { kidnap: 'lock', stache: 'mask', pink: 'broom', speaker: 'megaphone', hens: 'parrot' };
const corner = () => [...document.querySelectorAll('[data-ui^="hud-btn-"]')].filter(b => b.offsetParent).pop() || document.body.firstElementChild;
const nameOf = id => ((gameData.spirits.species[id] || gameData.species[id] || {}).name) || id;
const itemName = id => (gameData.items[id] || {}).name || id;
const hours = ms => Math.max(1, Math.ceil(ms / HOUR));

/* ── My home ───────────────────────────────────────────── */
let anchor = null, asked = false;
const mine = makePanel(t('teases.cardTitle'), { cls: 'homeBag homeFriends flagList', render: drawMine, onOpen: () => { place(); asked = false; send({ op: 'teases' }); } });
const place = hang(mine, () => anchor || corner());
const foot = el('div', 'hf-foot');
mine.root.append(foot);

function cost(text, price, msg) {
  const b = act(text, null, null, 'soft');
  gateSpend(b, price, () => { if (asked) return; asked = true; b.classList.add('busy'); Sound.play('click'); send(msg); });
  const c = act(formatBig(price), 'coin', null).firstChild;
  b.firstChild.append(...c.children);
  return b;
}
function beat(who, name) { return act(t('teases.beatBtn'), 'arena', () => { mine.close(); challenge(who); }, 'main'); }

function statueRow(s) {
  const box = el('div', 'hf-item');
  box.append(line([face(s.look), named(t('teases.statueTitle', { name: s.name }), t('teases.statueHint'))]));
  const acts = el('div', 'hf-acts');
  acts.append(beat(s.who, s.name));
  if (s.kick <= 0) acts.append(cost(t('teases.kickBtn'), s.price, { op: 'kick' }));
  else { const b = act(t('teases.kickWait', { h: hours(s.kick) }), null, null, 'soft'); b.disabled = true; acts.append(b); }
  box.append(acts);
  return box;
}
function prankRow(p) {
  const box = el('div', 'hf-item');
  const sub = [t('teases.by', { name: p.name }), t('teases.left', { h: hours(p.left) }), p.kind === 'kidnap' ? '' : t('teases.progress', { n: p.done, m: p.need })].filter(Boolean).join(' · ');
  const card = p.kind === 'kidnap' && beastCard(gameData, p.species), want = card && T.pranks.favourite[card.el];
  box.append(line([named(t(`teases.kind_${p.kind}`), sub, want ? el('small', '', t('teases.favHint', { name: nameOf(p.species), food: itemName(want) })) : null)]));
  const acts = el('div', 'hf-acts');
  acts.append(act(t(`teases.fixBtn_${p.kind}`), ICON[p.kind], () => { Sound.play('pop'); send({ op: 'fix' }); }, 'main'));
  acts.append(beat(p.who, p.name));
  acts.append(cost(t('teases.payBtn'), p.price, { op: 'pay' }));
  box.append(acts, el('small', 'hf-hint', t('teases.beatHint')));
  return box;
}
function drawMine() {
  const d = F.teases, parts = [];
  if (d && d.statue) parts.push(statueRow(d.statue));
  if (d && d.prank) parts.push(prankRow(d.prank));
  if (!parts.length) parts.push(el('p', 'hb-empty', t('teases.offOn')));
  const top = mine.body.scrollTop;
  mine.body.replaceChildren(...parts);
  mine.body.scrollTop = top;
  foot.className = 'hf-foot';
  foot.hidden = false;
  foot.replaceChildren(offSwitch());
}
/** The switch "let friends prank my home": one small row, its state in its colour and its word (Bật / Tắt, on by default). */
function offSwitch() {
  const row = el('div', 'hf-sw'), allowed = !F.teasesOff;
  const b = el('button', 'hf-sw-btn' + (allowed ? ' on' : ''), t(allowed ? 'teases.swOn' : 'teases.swOff'));
  b.type = 'button'; b.setAttribute('role', 'switch'); b.setAttribute('aria-checked', String(allowed));
  b.addEventListener('click', () => { Sound.play('click'); F.teasesOff = allowed; send({ op: 'off', on: allowed }); changed(); if (mine.isOpen) drawMine(); row.replaceWith(offSwitch()); });
  row.title = t('teases.swTip');
  row.append(el('span', 'hf-sw-label', t('teases.offLabel')), b);
  return row;
}
export function openMine(from) { anchor = from || anchor; Sound.play('pop'); if (!mine.isOpen) mine.open(); else mine.refresh(); }
/** What my home has changed, or a refusal came. */
export function minesChanged() { asked = false; if (mine.isOpen) { const d = F.teases; if (!d || (!d.statue && !d.prank)) mine.close(); else mine.refresh(); } }
export function closeMine() { mine.close(); }

/* ── A friend's home ───────────────────────────────────── */
/* The launcher draws through ui/tease-view.js (UI v2): this side asks the game for the beasts in sight, sends the prank, toasts, closes. */
let chosen = null; // the kind that needs a beast, waiting for the beast (step 'beast')
const needsBeast = k => k === 'kidnap' || k === 'stache';
/** The beasts of this home that are in sight: [species id]. */
const beastsHere = () => { const w = getWorld(); return w ? [...new Set(w.animals.filter(a => (a.isSpirit || a.homeSpirit) && a.g && !a.isPet).map(a => a.type))] : []; };
const launchView = createTeaseView({
  t, tn, icon: viewIcon,
  close: () => launch.close(),
  pickKind: k => {
    if (!launch.isOpen) return; // (a second tap of a double tap: the panel is already gone)
    if (needsBeast(k)) { if (!beastsHere().length) return; chosen = k; launch.refresh(); } else go(k);
  },
  pickBeast: id => { if (launch.isOpen && chosen) go(chosen, id); },
});
const launch = sideShell({ view: launchView, button: corner, render: drawLaunch, onOpen: () => { chosen = null; } });
function drawLaunch() {
  const host = F.host;
  if (!host) { launch.close(); return; }
  const beasts = beastsHere(), none = !beasts.length;
  launchView.update({
    hostName: host.name,
    step: chosen ? 'beast' : 'kinds',
    pickedKind: chosen,
    kinds: KINDS.map(k => {
      const off = needsBeast(k) && none;
      return { id: k, icon: ICON[k], name: t(`teases.kind_${k}`), desc: t(`teases.desc_${k}`), needsBeast: needsBeast(k), disabled: off, disabledText: off ? t('teases.noBeast') : null };
    }),
    beasts: beasts.map(id => ({ id, name: nameOf(id) })),
  });
}
function go(kind, species) {
  send({ op: 'tease', kind, ...(species ? { species } : {}) });
  UI.toast(t('teases.sent', { name: F.host ? F.host.name : '' }));
  launch.close();
}
export function openLaunch() { Sound.play('pop'); chosen = null; if (!launch.isOpen) launch.open(); else launch.refresh(); }
export function closeLaunch() { launch.close(); }
