/**
 * The hunting map's light part, with the package's button (plugin.js): what the server tells of it (MSG.DUEL 'mapNext',
 * 'map', 'mapped', 'sets', 'spare': server/src/duel/map-play.js), the next target under the Đi săn button, the words the
 * map's screens share, a match's new stars at its end. The map itself (./map.js) and its strip on the hunt's screen
 * (the Đi săn screen's strip is the ui2 view's, fed by game/duel/hunt.js) are downloaded with them. No pictures here: it is in the first bundle.
 */
import gameData from '@shared/game-data';
import { goalNums, starCount } from '@shared/duel/map';
import { Network } from '../../network.js';
import { el } from '../../ui/dom.js';
import { UI } from '../../ui/hud.js';
import { Controls } from '../../ui/controls-glue.js';
import { Sound } from '../../audio/sound.js';
import { heard as setsHeard } from './carry-notes.js';
import { t } from '../../i18n.js';
import { loadMap } from './parts.js';
import { uiUrl } from './art.js';

/** What is known: next (undefined: not told yet, null: the whole path is won), hints, sets (combos owned whole), last (op 'mapped'), marks / rows / chests (op 'map'). */
export const MapState = { next: undefined, hints: [], sets: [], last: null, marks: null, rows: {}, chests: [], have: [] };
const heard = new Set();
/** fn() whenever something of it changes. @returns a function that stops it */
export function onMap(fn) { heard.add(fn); return () => heard.delete(fn); }
const changed = () => { for (const fn of heard) { try { fn(); } catch (e) { console.error(e); } } };

const R = () => gameData.duelMap.regions;
/** A node by its id ("<region>.<k>"), without the duel's rules (shared/duel/map.ts has the rest): { region, i, boss }. */
export function nodeOf(id) {
  const [rid, k] = String(id).split('.'), region = R().findIndex(x => x.id === rid), i = Number(k) - 1, M = gameData.duelMap;
  return region < 0 || !(i >= 0 && i <= M.homes) ? null : { id, region, i, boss: i === M.homes, n: region * (M.homes + 1) + i, goals: null };
}
export const beastName = id => (gameData.spirits.species[id] || gameData.species[id] || ((gameData.wildlife || {}).species || {})[id] || {}).name || id;
export const regionName = r => t(`duelmap.region_${R()[r].id}`);
/** "Thảo Nguyên · nhà 5", "Trùm Thảo Nguyên". */
function placeText(node) {
  return node.boss ? t(`duelmap.boss_${R()[node.region].id}`) : t('duelmap.where', { region: regionName(node.region), n: node.i + 1 });
}
/** "Thảo Nguyên 5/11 · Trùm: Ngựa Sắt Thánh Gióng" (short: without the boss). */
export function nextText(next, short = false) {
  if (next === null) return t('duelmap.allDone');
  if (!next) return t('duelmap.open');
  return t(short ? 'duelmap.nextShort' : 'duelmap.next', { region: regionName(next.region), done: next.done, of: next.of, boss: beastName(next.boss) });
}
/** What a goal asks, its numbers from the game-data. */
export const goalText = (g, node = null) => t(`duelmap.goal_${g}`, { ...(node && g !== 'win' ? goalNums(gameData, node, g) : gameData.duelMap.goals[g] || {}), carry: gameData.duel.carry });
/** How to earn a star, one short line (shown under a star not earned yet, on the node's card). */
export const goalTip = g => (g === 'win' ? '' : t(`duelmap.tip_${g}`, { carry: gameData.duel.carry }));
/** What this match did about a goal, in words: "Thắng ở lượt 11", "Bị vác 3 con". */
function goalSeen(g, seen) {
  if (!seen) return '';
  if (g === 'fast') return t('duelmap.why_fast', { turn: seen.turn });
  if (g === 'clean') return t('duelmap.why_clean', { lost: seen.lost });
  if (g === 'trap') return t('duelmap.why_trap', { trapped: seen.trapped });
  if (g === 'combo') return t(seen.called ? 'duelmap.why_combo_yes' : 'duelmap.why_combo_no');
  if (g === 'catch') return t(seen.caught ? 'duelmap.why_catch_yes' : 'duelmap.why_catch_no');
  return '';
}
/** "Còn 1 con là đủ bộ X: Y ở Z". */
export function hintText(h) {
  const node = nodeOf(h.node);
  return t('duelmap.hint', { combo: t(`duel.combo_${h.combo}`), beast: beastName(h.beast), where: node ? placeText(node) : '' });
}

/** The map's own icon (a painted scroll: client/public/duel/ui/map-icon.webp, 128 px wide, drawn at up to 64). */
export function mapIcon(cls = '') {
  const img = el('img', `map-ic ${cls}`);
  img.src = uiUrl('map-icon'); img.alt = ''; img.draggable = false; img.decoding = 'async';
  return img;
}

/* ── Under the Đi săn button ────────────────────────────── */
/** The nearest goal (the chest of the region: "còn 2★ mở rương"; no chest left: where the path stands). */
const goalLine = next => (next && next.chest ? (next.chest.left > 0 ? t('duelmap.chestLeft', { n: next.chest.left }) : t('duelmap.chestReady')) : nextText(next, true));
/** The nearest goal, one short line under the Đi săn button (the controls view's goal chip; a chest's chip opens the hunting map at that chest). */
export function hudLine() {
  const openChest = () => { // the chest chip opens the hunting map at that chest, not the hunt panel
    const n = MapState.next;
    if (!(n && n.chest)) return;
    loadMap().then(m => m.openMap(false, { region: n.region, k: n.chest.k })).catch(err => { console.error(err); UI.toast(t('duel.noLoad')); });
  };
  const draw = () => Controls.setHuntGoal(MapState.next === undefined ? '' : goalLine(MapState.next), MapState.next && MapState.next.chest ? openChest : null, MapState.next && MapState.next.chest ? { left: MapState.next.chest.left } : null);
  onMap(draw);
}

/* ── A match's stars, over its end ──────────────────── */
/** @param d the server's 'mapped' (m, was, add, seen) @returns the stars of the match as data for the win panel (ui/duelend-view.js `mapStars`): the head line and the three goals, each earned or missed and why; null when it was not won or there was nothing to learn */
export function mapResult(d, goals) {
  const node = nodeOf(d.node);
  if (!node || !d.won || d.seen === undefined || (d.was & 7) === 7) return null;
  const rows = ['win', ...goals].map((g, b) => {
    const on = !!((d.m >> b) & 1), fresh = d.stars.includes(b);
    return { text: goalText(g, node), why: on ? (fresh ? t('duelmap.gotNew') : t('duelmap.gotBefore')) : goalSeen(g, d.seen), on, fresh };
  });
  if (d.stars.length) Sound.play('success');
  return { head: `${t('duelmap.starsGot', { n: starCount(d.m) })} \u00b7 ${placeText(node)}`, rows };
}

Network.on('onDuel', d => {
  if (!d) return;
  if (d.op === 'mapNext' || d.op === 'map') {
    MapState.next = d.next; MapState.hints = d.hints || [];
    if (d.op === 'map') { MapState.marks = d.marks; MapState.rows = d.rows || {}; MapState.chests = d.chests || []; MapState.have = d.have || []; }
    changed();
  } else if (d.op === 'mapped') {
    MapState.next = d.next; MapState.last = d;
    if (MapState.marks) { MapState.marks[d.node] = d.m; MapState.rows[d.node] = d.row; }
    changed();
  } else if (d.op === 'sets') {
    setsHeard.sets = Date.now();
    MapState.sets = [...new Set([...MapState.sets, ...d.ids])];
    UI.toast(`${t('duelmap.setsNew')} ${d.ids.map(id => t(`duel.combo_${id}`)).join(', ')}`);
    changed();
  } else if (d.op === 'grade') UI.toast(t('duel.gradeUp', { name: t(`duel.grade_${d.id}`) + (d.stars ? ` ★${d.stars > 1 ? d.stars : ''}` : '') }));
  else if (d.op === 'spare') { // (a hatch's merge show may tell it itself, with the coins: the toast waits a moment and only comes if nobody did)
    const mine = setsHeard.spare = { ...d, at: Date.now() };
    setTimeout(() => { if (setsHeard.spare === mine) { setsHeard.spare = null; UI.toast(t('duelmap.spare', { beast: beastName(d.beast) })); } }, 900);
  }
  else if (d.op === 'chest' && !MapState.chests.includes(d.id)) { MapState.chests.push(d.id); changed(); }
  if (d.sets) { MapState.sets = d.sets; changed(); }
});
