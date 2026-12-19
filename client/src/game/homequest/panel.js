/**
 * The quests' panel, hung under the line: Hôm nay (the gift of the day, three tasks, the bonus), Tuần, Hạng; in Sở Thú its own tasks. A tab is there
 * once the server opens it (Quest.tabs). The screen itself is the pure view in ui/quests-view.js; this file is the glue: it keeps which tab is shown,
 * turns the quest state into the view's data, and turns the view's taps into the moves the old panel made (claim, go there, ask the board).
 */
import gameData from '@shared/game-data';
import { pixelIcon } from '../../ui/icons.js';
import { formatBig } from '../../ui/big-number.js';
import { watchLayers } from '../../ui/overlays.js';
import { sideShell } from '../../ui/side-shell.js';
import { createQuestsView } from '../../ui/quests-view.js';
import { Sound } from '../../audio/sound.js';
import { t, tn } from '../../i18n.js';
import { giftText, giftIcon } from './gifts.js';
import { Quest, PAY } from './state.js';
import { go } from './go.js';

let shell = null, view = null, tab = 'today';
const byId = new Map(); // id → the quest row the view shows now (a tap looks the row up here)

/** The icon of a row: its own, or the star when the set has none of that name. */
const icon = name => pixelIcon(name) || pixelIcon('star');
/** "117k" and the emoji of any gifts that ride on it. */
const worth = row => formatBig(row.coins) + (row.gifts && row.gifts.length ? ' ' + row.gifts.map(giftIcon).join('') : '');

/** One task for the view; the state is what the old row drew: waiting (Sở Thú), claimed, ready (a button) or to do (a tap takes her there). */
function taskOf(row) {
  const state = row.wait ? 'wait' : row.claimed ? 'claimed' : row.done ? 'ready' : 'todo';
  byId.set(String(row.id), row);
  return {
    id: String(row.id), icon: row.icon, text: row.text, state, n: row.n, need: row.need, when: row.when || '',
    reward: worth(row), rewardTooltip: row.gifts && row.gifts.length ? giftText(row.gifts) : '', box: !!row.box,
    tappable: state === 'todo' && !!row.go,
  };
}
function bonusRow(rows) {
  const n = rows.filter(r => r.claimed).length;
  return { id: 'bonus', what: null, icon: 'star', text: t('homequest.bonus'), n, need: rows.length, coins: PAY().dailyAll.coins, done: false, claimed: n === rows.length };
}
function giftOf(row) {
  byId.set('gift', row);
  const login = PAY().login;
  return {
    text: row.text, note: row.note || '', state: row.claimed ? 'claimed' : 'ready',
    days: login.map((pay, i) => ({ number: String(i + 1), coins: formatBig(pay.coins), past: i < row.day || (i === row.day && row.claimed), now: i === row.day })),
    claimText: worth(row), tooltip: row.gifts && row.gifts.length ? giftText(row.gifts) : '',
  };
}
function rankOf() {
  const d = Quest.board, won = Quest.result;
  const out = { lastWeek: won ? t('homequest.lastWeek', { rank: won.rank, coins: formatBig(won.coins || 0) }) : '', loading: !d, grade: '', gradeNext: '', tier: '', empty: '', rows: [] };
  if (!d) return out;
  if (d.grade) { // the skill grade (only up; the top one gains stars)
    const star = d.grade.stars ? ` ★${d.grade.stars > 1 ? d.grade.stars : ''}` : '';
    out.grade = t('homequest.grade', { name: t(`duel.grade_${d.grade.id}`) + star });
    out.gradeNext = t('homequest.gradeNext', { n: d.grade.next - d.grade.wins });
  }
  out.tier = `${(gameData.league.tiers.find(x => x.id === d.tier) || {}).name || ''}${d.promote ? ` · ${t('homequest.promote', { n: d.promote })}` : ''}`;
  if (!d.rows.length) out.empty = t('homequest.noRank');
  out.rows = d.rows.map(r => ({ rank: String(r.rank), name: r.name, points: t('homequest.wins', { n: r.points }), me: !!r.me }));
  return out;
}

/** What the view shows now (the same rows, in the same order, as the old panel drew). */
function data(tabs) {
  byId.clear();
  const tasks = tab === 'today' ? Quest.tasks() : [];
  const gift = tab === 'today' ? Quest.gift() : null;
  const dots = { today: [Quest.gift(), ...Quest.tasks()], week: Quest.week(), zoo: Quest.zoo() };
  const out = {
    tabs: tabs.map(id => ({ id, label: t(`homequest.tab_${id}`), on: id === tab, dot: !!(dots[id] && dots[id].some(r => r && r.done)) })),
    view: tab, gift: null, rows: [], leftNote: '', rank: null,
  };
  if (tab === 'zoo') out.rows = Quest.zoo().map(taskOf);
  else if (tab === 'today') { out.gift = gift && giftOf(gift); out.rows = [...tasks.map(taskOf), taskOf(bonusRow(tasks))]; }
  else if (tab === 'week') {
    out.rows = Quest.week().map(taskOf);
    const w = Quest.state && Quest.state.week, h = Math.max(1, Math.ceil(((w && w.endsAt) - Date.now()) / 36e5)) || 1;
    out.leftNote = h > 24 ? tn('homequest.leftDays', Math.ceil(h / 24)) : tn('homequest.leftHours', h);
  } else if (tab === 'rank') out.rank = rankOf();
  return out;
}

function draw() {
  if (!shell || !shell.isOpen) return;
  const tabs = Quest.tabs();
  if (!tabs.length) { closePanel(); return; }
  if (!tabs.includes(tab)) tab = tabs[0];
  view.update(data(tabs));
}
export function closePanel() { if (shell) shell.close(); }
export function togglePanel() {
  if (shell.isOpen) { closePanel(); return; }
  if (!Quest.tabs().length) return;
  shell.open();
}

/** The view's taps. */
function onTab(id) { tab = id; Sound.play('click'); if (id === 'rank') Quest.askBoard(); draw(); }
function onClaim(id, from) {
  const row = byId.get(String(id));
  if (!row || !row.done) return;
  Sound.play('click');
  Quest.claim(row, from);
}
function onRow(id) {
  const row = byId.get(String(id));
  if (!row || row.wait || row.done || row.claimed || !row.go) return;
  closePanel();
  go(row);
}

/** The panel hangs under the HUD's quest line (ui/hud-view.js, data-ui hud-quest). */
export function initPanel() {
  view = createQuestsView({ t, tn, icon, onTab, onClaim, onRow, onClose: closePanel });
  shell = sideShell({
    view, render: draw, button: () => document.querySelector('[data-ui="hud-quest"]'),
    onOpen: () => { Sound.play('pop'); if (tab === 'rank') Quest.askBoard(); },
    onClose: () => { watchLayers(); },
  });
  Quest.on(what => { if (what !== 'paid') draw(); });
}
