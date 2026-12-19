/**
 * Đua Mây at Sở Thú, the sign-up (FEATURES.zooRace; server: server/src/lane-race/zoo.js): the block of the 🎮 games card that the
 * booth kept on the plaza opens, beside Đua Thú (panel.js picks it in a room of Sở Thú, laneSection otherwise). Races are on demand
 * (owner 12-12: never a wait for a timetable): "Đua" opens a lobby (or joins the one open: the seconds to the start and how many are
 * in it), or queues for the next one while a race runs; the prizes; my Linh Thú to ride (the duel's collection: the server's 'mine',
 * fastest first, each with its SPEED and stars), one chosen and a small "Đổi" that opens the grid of the rest. Once in the lobby the
 * lobby card of panel.js takes over, as in the old zoo. The race itself is ./index.js (LaneRace); this file only draws the sign-up.
 */
import gameData from '@shared/game-data';
import { MSG } from '@shared/protocol';
import { Network } from '../../network.js';
import { getWorld } from '../state.js';
import { Games } from '../games.js';
import { el } from '../../ui/dom.js';
import { button as kitButton } from '../../ui2/button.js';
import { kitBtn } from '../kit-btn.js';
import { speciesArt } from '../../ui/species-art.js';
import { speciesPortrait } from '../../ui/species-portrait.js';
import { pictureUrl } from '../duel/art.js';
import { GamesCard } from '../../ui/games-card.js';
import { Sound } from '../../audio/sound.js';
import { t } from '../../i18n.js';
import { LaneRace } from './index.js';

const SP = gameData.spirits;
const C = gameData.cloudRace;
const RUNNING = ['grid', 'race'];

let own = null;       // [{ id, s }] my Linh Thú, fastest first (the server's 'mine'); null until it answers
let gridOpen = false;

/** This room is Sở Thú (the race's sign-up lives in the booth's card there). */
export function inPlaza() {
  const w = getWorld();
  return !!(w && w.zoneCtl && w.zoneCtl.meta && w.zoneCtl.meta.plaza);
}
const queued = () => { const s = LaneRace.state; return !!(s.zoo && (s.zoo.queued || []).includes(Games.me())); };
const speedOf = id => { const c = gameData.creatures[id]; return c && c.race ? c.race.speed : null; };
const starsText = n => '★'.repeat(Math.min(5, n));
const rarCol = id => (SP.rarities[SP.species[id].rarity] || {}).color || '#d8d2c2';

/** My Linh Thú (the server's 'mine'): the picker's list and what the race rides on. */
Network.on('onGameMsg', d => {
  if (!d || d.game !== 'cloud' || d.type !== 'mine') return;
  own = ((d.payload && d.payload.list) || []).filter(b => SP.species[b.id]);
  LaneRace.setOwn(own); // (sorted fastest first there)
  own = LaneRace.mySpirits().map(id => ({ id, s: LaneRace.starsOf(id) }));
  GamesCard.render();
});

const button = (text, cls, onClick) => kitBtn(text, cls, (e) => { if (e && e.stopPropagation) e.stopPropagation(); onClick(); }, 'zr-go');
/** The beast's card painting (client/public/duel/<id>.webp); the pixel art only when that picture cannot be had. */
function portrait(id, cls) {
  const box = el('div', cls);
  const img = document.createElement('img'); img.src = pictureUrl(id); img.alt = ''; img.draggable = false; img.decoding = 'async';
  img.addEventListener('error', () => {
    let url = '';
    try { url = speciesArt(id) || speciesPortrait(id, 'body'); } catch { url = ''; }
    if (url) { img.classList.add('px'); img.src = url; } else img.remove();
  }, { once: true });
  box.append(img);
  return box;
}

/** The one racer I go with, and the small Đổi button that opens the grid. */
function chosen() {
  const row = el('div', 'zr-picks');
  row.setAttribute('role', 'group'); row.setAttribute('aria-label', t('cloud.pickAria'));
  if (!own || !own.length) { row.append(el('small', 'zr-none', own ? t('cloud.zoo.borrow', { name: (SP.species[C.borrow] || {}).name || '' }) : '…')); return row; }
  const id = LaneRace.myMount().id, st = own.find(b => b.id === id) || own[0];
  const info = el('div', 'zr-cur-info');
  const head = el('div', 'zr-cur-head');
  head.append(el('b', 'zr-pname', SP.species[st.id].name), el('span', 'zr-pstars', starsText(st.s)));
  info.append(head, el('small', 'zr-pstat', t('cloud.zoo.speed', { n: speedOf(st.id) })));
  const cur = el('div', 'zr-cur');
  cur.append(portrait(st.id, 'zr-pic'), info);
  row.append(cur);
  if (own.length > 1) {
    const ch = kitButton({ kind: 'secondary', label: t('cloud.zoo.change'), className: 'zr-change', onClick: () => { Sound.play('click'); gridOpen = !gridOpen; GamesCard.render(); } }).el;
    ch.setAttribute('aria-expanded', gridOpen ? 'true' : 'false');
    row.append(ch);
  }
  return row;
}

/** The grid of everything I own, fastest first; portraits are drawn as a tile scrolls into view. */
function grid() {
  const cur = LaneRace.myMount().id, box = el('div', 'zr-grid');
  box.setAttribute('role', 'listbox'); box.setAttribute('aria-label', t('cloud.pickAria'));
  const io = typeof IntersectionObserver === 'function' ? new IntersectionObserver(es => {
    for (const en of es) if (en.isIntersecting) { const h = en.target; io.unobserve(h); h.replaceWith(portrait(h.dataset.id, 'zr-gpic')); }
  }, { root: box, rootMargin: '120px' }) : null;
  for (const b of own) {
    const inner = el('div', 'zr-tin');
    let pic;
    if (io) { pic = el('div', 'zr-gpic'); pic.dataset.id = b.id; io.observe(pic); } else pic = portrait(b.id, 'zr-gpic');
    inner.append(pic, el('small', 'zr-pstat', t('cloud.zoo.speed', { n: speedOf(b.id) })), el('small', 'zr-pstars', starsText(b.s)));
    const c = kitButton({ kind: 'tile', label: [inner], pressed: b.id === cur, className: 'zr-tile', ariaLabel: `${SP.species[b.id].name}, ${t('cloud.zoo.speed', { n: speedOf(b.id) })}`, onClick: () => { Sound.play('click'); LaneRace.pick(b.id); gridOpen = false; GamesCard.render(); } }).el;
    c.style.setProperty('--rar', rarCol(b.id));
    c.setAttribute('role', 'option'); c.setAttribute('aria-selected', b.id === cur ? 'true' : 'false');
    box.append(c);
  }
  return box;
}

/** What decides the layout of the block (games-card.js rebuilds it when this changes). */
export function zooKey() {
  const s = LaneRace.state;
  return ['zoo', LaneRace.phase, s.raceId, LaneRace.joined, queued(), own ? own.length : -1, LaneRace.myMount().id, gridOpen, s.zoo && s.zoo.winner ? s.zoo.winner.name : ''].join('|');
}

/** The tile's chip: mine / a lobby to join / a race on / "Cưỡi Linh Thú · n tay đua". */
export function zooLine() {
  const ph = LaneRace.phase;
  if (ph === 'invite') return t(LaneRace.joined ? 'cloud.zoo.lobbyMe' : 'cloud.zoo.lobby', { sec: Math.ceil(LaneRace.secondsLeft()), n: LaneRace.racers });
  if (RUNNING.includes(ph) || ph === 'result') return t(queued() ? 'cloud.zoo.queued' : 'cloud.zoo.racing');
  return t('cloud.zoo.idle');
}

/** The block of the games card: the line, the racer, the prize, "Đua" (or "Rời phòng" when in the line). */
export function zooSection(onLive, close) {
  const game = el('div', 'gl-game lr-game');
  if (LaneRace.joined && LaneRace.phase !== 'result') { game.append(el('p', 'hl-desc', t('cloud.inLobby'))); return game; } // (the lobby card has the rest)
  if (!own) Network.send(MSG.GAME, { game: 'cloud', type: 'mine' });
  const line = el('p', 'hl-desc');
  let last = null;
  onLive(() => { const v = zooLine(); if (v !== last) { last = v; line.textContent = v; } });
  const won = LaneRace.state.zoo && LaneRace.state.zoo.winner; // (the board: the last race's winner stays until the next race is over)
  game.append(line, ...(won && SP.species[won.spirit] ? [el('small', 'zr-winner', t('cloud.zoo.winner', { name: won.name, beast: SP.species[won.spirit].name }))] : []), chosen());
  if (gridOpen && own && own.length > 1) game.append(grid());
  game.append(el('small', 'zr-prize', t('cloud.zoo.prize', { n: gameData.rewards.cloud.zoo.eggPlaces })));
  if (queued()) game.append(button(t('cloud.leave'), 'ghost', () => LaneRace.leave()));
  else game.append(button(t('cloud.zoo.go'), '', () => { LaneRace.join(); Sound.play('click'); if (!RUNNING.includes(LaneRace.phase)) close(); }));
  return game;
}
