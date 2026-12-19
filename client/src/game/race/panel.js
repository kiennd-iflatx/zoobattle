/**
 * Animal race HUD (game: game/race/index.js):
 *   - the race block of the 🎮 games card (ui/games-card.js builds the card; the block is
 *     registered at the bottom): open a lobby (signed in, at the booth, by day) with a mount (the stops are
 *     drawn at random when the countdown starts),
 *     or join the open one from anywhere; drawn by ui/racelobby-view.js (pure view, fed by raceViewData)
 *   - the lobby while joined (the drop-down under the quest line, the same view in its joined mode): the racers and
 *     their mounts, the countdown, change mount until the grid locks, leave
 *   - the race bar (bottom stack): place, stops done, the next stop and the metres of real path
 *     to it, time, give up
 *   - the big 3-2-1 before the start
 *   - the result card: the ranking, "Đua lại" / "Xong"
 * Like hide-panel.js, a card is rebuilt only when its layout key changes; times update in place.
 */
import { hudTouch } from '../../ui/screen.js';
import { ti } from '../../ui/input-text.js';
import gameData from '@shared/game-data';
import { MAX_WALK_SPEED } from '@shared/validation';
import { Layers } from '../../ui/layers.js';
import { el } from '../../ui/dom.js';
import { setIconText, pixelIcon } from '../../ui/icons.js';
import { createRaceLobbyView } from '../../ui/racelobby-view.js';
import { mountRaceResult } from '../../ui/raceresult-card.js';
import { Race, MOUNTS, skillInfo, bagCount } from './index.js';
import { skillNeed } from '../../ui/games-card-rules.js';
import { Games } from '../games.js';
import { Profile } from '../profile-state.js';
import { SIM_SPEED } from '../config.js';
import { Booth } from '../booth.js';
import { onEscape } from '../../ui/overlays.js';
import { GamesCard } from '../../ui/games-card.js';
import { openBlock, lobbyStatus } from '../../ui/games-card-rules.js';
import { leaveX } from '../../ui/game-hud.js';
import { Lobby } from '../homequest/lobby.js';
import { formatBig, formatDec } from '../../ui/big-number.js';
import { MSG } from '@shared/protocol';
import { mountDef } from '@shared/race-mount';
import { Network } from '../../network.js';
import { pictureUrl } from '../duel/art.js';
import { t, tn, shownName } from '../../i18n.js';

// Game time runs SIM_SPEED× real: speeds are shown per real second
const TIME_SCALE = SIM_SPEED;

const R = gameData.race;
// The booth race of the old zoo (FEATURES.race) or Đua Thú at Sở Thú (FEATURES.zooAnimalRace: the booth kept on the plaza, ./zoo-door.js loads this file)
const ON = true;
const MOUNT_ICON = { zebra: 'zebra', lion: 'lion', bear: 'bear', tiger: 'tiger', antelope: 'antelope', wolf: 'wolf', polar_bear: 'polar_bear', hippo: 'hippo', panda: 'panda', elephant: 'elephant', baby: 'elephant', giraffe: 'giraffe' };
const clock = s => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;

function button(text, cls, onClick) {
  const b = el('button', 'gp-btn ' + (cls || ''));
  b.type = 'button';
  setIconText(b, text);
  b.addEventListener('click', onClick);
  return b;
}

function section(node) {
  const s = { node, key: null, live: [] };
  s.show = (visible, key, build) => {
    node.hidden = !visible;
    if (!visible) { s.key = null; return; }
    if (key !== s.key) {
      s.key = key;
      s.live = [];
      node.replaceChildren(...build(fn => s.live.push(fn)));
    }
    for (const fn of s.live) fn();
  };
  return s;
}

function liveText(onLive, tag, cls, fn) {
  const n = el(tag, cls);
  let last = null;
  onLive(() => { const v = fn(); if (v !== last) { last = v; setIconText(n, v); } });
  return n;
}

/* ── Choosers (the data of ui/racelobby-view.js) ─────────────── */
let pickedMount = null;

const currentMount = () => (Race.me ? Race.me.mount : pickedMount || Race.preferredMount);

const SPECIES = gameData.spirits.species;
/** My Linh Thú (the server's 'mine', squad first): asked once; the answer redraws the card. */
let ownAsked = false;
Network.on('onGameMsg', d => {
  if (!d || d.game !== 'race' || d.type !== 'mine') return;
  Race.setOwn((d.payload && d.payload.list) || []);
  GamesCard.render();
  renderLobby();
});
function askOwn() {
  if (ownAsked || Race.own || !Profile.online) return;
  ownAsked = true;
  Network.send(MSG.GAME, { game: 'race', type: 'mine', payload: {} });
}
/** A Linh Thú's card painting as a small square picture (the pixel icon of a zoo animal otherwise); `cls` for the result card. */
function mountPic(id, cls = '') {
  if (!SPECIES[id]) return pixelIcon(MOUNT_ICON[id]);
  const img = document.createElement('img');
  if (cls) img.className = cls;
  img.src = pictureUrl(id); img.alt = ''; img.draggable = false; img.decoding = 'async';
  return img;
}
const mountNameOf = id => { const m = MOUNTS.find(x => x.id === id); return m ? m.name : SPECIES[id] ? SPECIES[id].name : ''; };

/** One picture node per place: a node lives in one spot only, and the view redraws a picture when its node changes. */
function picCache() {
  const nodes = new Map();
  const get = (key, id) => { let n = nodes.get(key); if (!n) { n = mountPic(id); if (n) nodes.set(key, n); } return n; };
  get.clear = () => nodes.clear();
  return get;
}

/** What a mount's skill needs from the bag (games-card-rules skillNeed), or null. */
const needOf = m => skillNeed(m.skill, { items: gameData.items, have: m.skill && m.skill.item ? bagCount(m.skill.item) : 0, shop: gameData.shop.items });

/**
 * What ui/racelobby-view.js shows (contract 17), read from the race state: the mount groups, the picked mount's skill, the racers.
 * `pic` = the picture cache of the view being fed. A guest or a closed booth sees only the reason line (the old card hid the mounts
 * then: `online: false` is how the view draws "nothing but the line").
 */
function raceViewData(pic) {
  const s = Race.state, phase = Race.phase, cur = currentMount();
  askOwn();
  const lobbyOn = phase === 'invite' || phase === 'countdown';
  const own = (Race.own || []).filter(b => SPECIES[b.id]);
  const tip = (id, name) => {
    const d = mountDef(gameData, id), need = needOf(d);
    return `${name} · ${d.skill.name}: ${d.skill.desc}${need ? ` · ${need.text}` : ''}`;
  };
  const zoo = MOUNTS.map(m => ({ m, cost: Race.mountCost(m.id) })).filter(x => x.cost); // (the ones with no animal here are not shown)
  const picked = mountDef(gameData, cur);
  const known = picked && (own.some(b => b.id === cur) || MOUNTS.some(m => m.id === cur));
  const joined = Race.joined && phase !== 'result';
  const why = !joined && !lobbyOn && phase !== 'locked' && phase !== 'racing'
    ? openBlock({ guest: Profile.guest, pauseWait: Race.showWait(), booth: Booth.here(), guestText: t('racep.whyGuest'), pauseText: m => t('racep.whyShow', { m }), boothText: t('racep.whyBooth') })
    : null;
  const need = known ? needOf(picked) : null;
  return {
    online: !why,
    phase,
    joined,
    organizer: s.organizer ? shownName(s.organizer.name) : null,
    racers: (s.racers || []).filter(r => r.status !== 'left').map(r => ({
      id: r.id, name: shownName(r.name), mountId: r.mount, mountName: mountNameOf(r.mount), picture: pic(`r:${r.id}:${r.mount}`, r.mount),
      mine: !!(Race.me && r.id === Race.me.id),
    })),
    maxRacers: R.maxRacers,
    minRacers: R.minRacers,
    secondsLeft: Race.secondsLeft(),
    fullLeft: (phase === 'countdown' ? R.countdownSec : R.inviteSec) || 1,
    why: why || null,
    swapOpen: chooserOpen,
    mounts: {
      mine: own.map(b => ({ id: b.id, name: SPECIES[b.id].name, picture: pic(`m:${b.id}`, b.id), stars: Math.min(5, b.s || 1), tip: tip(b.id, SPECIES[b.id].name) })),
      zoo: zoo.map(({ m, cost }) => ({ id: m.id, name: m.name, picture: pic(`z:${m.id}`, m.id), cost, rent: m.rent, rentText: cost === 'rent' ? formatBig(m.rent) : undefined, tip: tip(m.id, m.name) })),
    },
    pickedId: cur,
    picked: known ? {
      name: picked.skill.name,
      desc: picked.skill.desc,
      skillLine: picked.skill.desc, /* one short line; the speeds are its hint */
      skillTip: ti('racep.skillLine', { desc: picked.skill.desc, run: formatDec(picked.speed * MAX_WALK_SPEED * TIME_SCALE), walk: formatDec(MAX_WALK_SPEED * TIME_SCALE) }),
      need: need ? { text: need.text, lacking: !!need.lacking } : null,
    } : null,
  };
}

// The mount chooser of the lobby is folded behind "Đổi thú": open, the lobby is as tall as the screen, and in the
// countdown the racers stand in the start ring and need to see it
let chooserOpen = false;
let cardClose = () => {}; // (the games card's own close, from the last section() call)

/** The callbacks of the view: the same handlers the old chips and buttons had. */
const viewActions = {
  /** A mount chip: remembered on this device; in the lobby it is told to the server and the chooser folds. */
  pickMount(id) {
    pickedMount = id; Race.preferredMount = id;
    if (Race.joined && (Race.phase === 'invite' || Race.phase === 'countdown')) { Race.setMount(id); chooserOpen = false; renderLobby(); } else GamesCard.render();
    if (cardView) cardView.update(raceViewData(cardPics));
  },
  open() { Race.open(currentMount()); cardClose(); },
  join() { Race.join(currentMount()); cardClose(); },
  leave() { Race.leave(); },
  toggleSwap() { chooserOpen = !chooserOpen; renderLobby(); },
};
const newRaceView = () => createRaceLobbyView({ t, tn, icon: pixelIcon, formatBig, ...viewActions });
let cardView = null; // (the 🎮 card's view, built when the race screen is first drawn; its pictures are its own)
const cardPics = picCache();

/* ── The race part of the 🎮 card ─────────────────────────────── */
/** A chip click rebuilds the card. */
const refreshCard = () => GamesCard.render();

/** What decides the layout of the race part (part of the games card key). */
function raceSectionKey() {
  const s = Race.state;
  return [Race.phase, s.raceId, (s.route || []).join('-'), Race.joined, (s.racers || []).length, Booth.here(), Profile.guest, Race.showWait() > 0, currentMount()].join('|');
}

/** One short line for the race row of the games card while it is folded. */
function raceSummary() {
  if (!ON) return '';
  const n = (Race.state.racers || []).length, phase = Race.phase;
  if (Race.joined && phase !== 'result') return t('racep.sumJoined');
  if (phase === 'invite' || phase === 'countdown') return t('racep.sumLobby', { n, max: R.maxRacers });
  if (phase === 'locked' || phase === 'racing') return t('racep.sumRace');
  return t('racep.sumIdle', { min: R.minRacers, max: R.maxRacers });
}

/** "Cách chơi" of the race (the "?" sheet of its screen in the 🎮 card). */
function raceHowTo() {
  return {
    steps: [
      t(hudTouch() ? 'racep.how1Touch' : 'racep.how1Key'),
      t('racep.how2'),
      t('racep.how3'),
      t('racep.how4'),
    ],
    foot: t('racep.howFoot', { min: R.minRacers, max: R.maxRacers, n: gameData.rewards.race.dailyLimit }),
  };
}

/** The race tile's chip in the 🎮 picker (a stage show coming closes opening only, never joining). */
function raceStatus() {
  return lobbyStatus({
    mine: Race.joined && Race.phase !== 'result' && Race.phase !== 'idle', phase: Race.phase, running: ['locked', 'racing'],
    players: (Race.state.racers || []).length, max: R.maxRacers, guest: Profile.guest, booth: Booth.here(),
    pauseWait: Race.showWait(), idle: t('racep.statusIdle', { min: R.minRacers, max: R.maxRacers }), live: t('racep.statusLive'),
  });
}

/** The race block of the games card. */
function raceGameSection(onLive, close) {
  const game = el('div', 'gl-game rc-game');
  if (!ON) { game.classList.add('soon'); game.append(el('p', 'hl-desc', t('racep.soon'))); return game; }
  const phase = Race.phase;
  cardClose = close;
  if (Race.joined && phase !== 'result') {
    game.append(el('p', 'hl-desc', t('racep.inLobby'))); // (the lobby, with its leave and swap, is the drop-down under the quest line)
    return game;
  }
  if (phase === 'locked' || phase === 'racing') {
    game.append(liveText(onLive, 'p', 'hl-desc', () => t('racep.raceOn', { time: clock(Race.elapsed()) })));
    return game;
  }
  // Sign-up, or an open lobby I can join: the view (open / join / mounts); a show coming only closes OPENING, the server judges a join by its own clock
  if (!cardView) cardView = newRaceView();
  game.append(cardView.el);
  onLive(() => cardView.update(raceViewData(cardPics)));
  return game;
}

/* ── Lobby wait: a row of the quest line (game/homequest/lobby.js); its details are the drop-down under the line ── */
const lobbyNode = el('div', 'inviteCard raceLobby');
lobbyNode.hidden = true;
lobbyNode.setAttribute('role', 'dialog');
lobbyNode.setAttribute('aria-label', t('racep.lobbyAria'));
let lobbyView = null; // (built when I first join; the drop-down holds it)
const lobbyPics = picCache();
const RACE_WAIT = {
  id: 'race', icon: 'race', details: lobbyNode, leaveAsk: t('racep.leaveLobbyQ'), leaveAria: t('racep.leaveLobbyTitle'), organizer: false,
  read: () => {
    const n = Race.racerCount, s = Math.ceil(Race.secondsLeft()), wait = Race.phase === 'invite';
    return {
      text: wait ? t('homequest.lobbyNeed', { n, min: R.minRacers, s }) : t('homequest.lobbyGo', { s }),
      frac: Race.secondsLeft() / ((wait ? R.inviteSec : R.countdownSec) || 1), chip: `${s}s`, start: false,
    };
  },
  leave: () => Race.leave(),
};

function renderLobby() {
  const phase = Race.phase;
  // Gone once the grid locks: nothing can change then, and the big 3-2-1 says it (a card pushed down
  // by a toast covered it, and on a phone it covered it anyway)
  const visible = ON && Profile.online && Race.joined && (phase === 'invite' || phase === 'countdown');
  if (!visible) chooserOpen = false;
  if (visible) Lobby.set(RACE_WAIT); else Lobby.clear(RACE_WAIT.id);
  lobbyNode.hidden = !visible;
  if (!visible) { lobbyPics.clear(); return; }
  if (!lobbyView) { lobbyView = newRaceView(); lobbyNode.append(lobbyView.el); }
  lobbyView.update(raceViewData(lobbyPics));
}

/* ── Race bar: the skill button only, desktop (touch: the thumb button) ─ */
const barNode = el('div', 'hideBar raceBar');
barNode.hidden = true;
Layers.bottom.add(barNode, { priority: 18 });
const bar = section(barNode);

/* ── Race line: ONE small line in the quest line's spot (rank, stops, next target, time, ✕) ── */
const lineNode = el('div', 'raceLine');
lineNode.hidden = true;
lineNode.setAttribute('role', 'status');
document.body.append(lineNode);
// Home before the others: one small line under the race line says the race goes on for them (the time above stands still)
const waitNode = el('div', 'raceWait');
waitNode.hidden = true;
document.body.append(waitNode);
const lineAt = (cls, text = '') => { const n = el('span', cls); if (text) setIconText(n, text); return n; };
const lRank = lineAt('rl-rank'), lStops = lineAt('rl-stops'), lWhere = lineAt('rl-where'), lDist = lineAt('rl-dist');
const lTime = el('b', 'rl-time');
const lX = leaveX(t('racep.leaveBarQ'), () => Race.leave(), t('racep.leaveBarTitle'));
lX.classList.remove('gc-x'); // (gc-x is touch-only; the line's ✕ is on every screen)
lX.classList.add('rl-x');
lineNode.append(lRank, lStops, lWhere, lDist, lTime, lX);
const lineLast = new Map();
let frozenAt = null; // (the race clock read when I was first seen home: shown until the server's own time arrives)
function lineSet(node, text) { if (lineLast.get(node) !== text) { lineLast.set(node, text); setIconText(node, text); } }

function renderLine(visible) {
  lineNode.hidden = !visible;
  document.body.classList.toggle('animal-racing', visible); // (the quest line steps aside while I race, as in Đua Mây)
  if (!visible) { waitNode.hidden = true; return; }
  const st = Race.standing, n = Race.racerCount, stops = Race.state.stops || 0;
  const done = (st && st.done) || (Race.me && Race.me.done);
  lineNode.classList.toggle('home', !!done);
  const total = Race.racerCount, home = Math.max(Race.homeCount, done ? 1 : 0); // (finishes as they come; I am home myself)
  const waiting = !!done && home < total;
  waitNode.hidden = !waiting;
  if (waiting) lineSet(waitNode, t('racep.waitOthers', { done: home, n: total }));
  if (done) {
    lineSet(lRank, t('racep.homeShort', { rank: st ? st.rank : '' }));
    lineSet(lStops, ''); lineSet(lWhere, ''); lineSet(lDist, '');
  } else {
    const next = Race.nextTarget;
    lineSet(lRank, t('racep.lineRank', { rank: st ? st.rank : '–', n }));
    lineSet(lStops, t('racep.lineStops', { done: Math.min(Race.myStop, stops), stops }));
    const where = next ? (next.finish ? t('racep.toFinish') : next.name) : '';
    lineSet(lWhere, where ? t('racep.lineTarget', { name: where }) : '');
    lWhere.title = where;
    // Metres of real path from the last tick, only while it is about the same ring
    lineSet(lDist, st && st.stop === Race.myStop && typeof st.leftM === 'number' ? t('racep.leftM', { m: st.leftM }) : '');
  }
  // Home: my own time stands still (the server's timeMs; until it arrives, the moment I was seen home), never the race's clock
  const mine = Race.me, ms = done && mine && typeof mine.timeMs === 'number' ? mine.timeMs : null;
  if (!done) frozenAt = null; else if (frozenAt === null) frozenAt = Race.elapsed();
  const clk = clock(ms !== null ? ms / 1000 : done ? frozenAt : Race.elapsed());
  if (lTime.textContent !== clk) lTime.textContent = clk;
}

/**
 * The skill button (Space on a keyboard): its name, a shade that empties as the cooldown runs out,
 * the bamboo left for the panda. Phones tap it.
 */
function skillButton(onLive) {
  const b = el('button', 'gp-btn hb-skill');
  b.type = 'button';
  const cd = el('i', 'hb-cd'), label = el('span'), key = el('kbd', '', 'Space');
  b.append(cd, label, key);
  b.addEventListener('click', () => { Games.skill(); b.blur(); });
  let last = '';
  onLive(() => {
    const k = skillInfo();
    b.hidden = !k || !!(Race.me && Race.me.done);
    if (!k) return;
    const text = k.item ? `${k.name} · 🎋 ${k.left}` : k.name;
    if (text !== last) { last = text; setIconText(label, text); }
    b.title = k.desc;
    cd.style.width = `${Math.round((1 - k.ready) * 100)}%`;
    b.classList.toggle('cooling', k.ready < 1);
    b.classList.toggle('on', k.active);
  });
  return b;
}

function renderBar() {
  const visible = ON && Race.joined && Race.phase === 'racing';
  renderLine(visible);
  bar.show(visible, `${Race.state.raceId}`, (onLive) => (() => { const a = el('div', 'hb-actions gc-desk'); a.append(skillButton(onLive)); return [a]; })());
}

/* ── Big countdown ────────────────────────────────────────────── */
const big = el('div', 'raceBig');
big.hidden = true;
const bigText = el('b', 'rb-text');
big.append(bigText);
document.body.append(big);

function renderBig() {
  const phase = Race.phase;
  let text = null, cls = '';
  if (Race.joined && (phase === 'locked' || phase === 'countdown')) {
    const left = Race.secondsLeft();
    if (left <= 3.05 && left > 0) text = String(Math.ceil(left));
  }
  if (Race.joined && phase === 'racing' && Race.elapsed() < 1.2) { text = t('racep.wordGo'); cls = 'go'; }
  big.hidden = !text;
  if (!text) return;
  big.className = 'raceBig ' + cls;
  if (bigText.textContent !== text) bigText.textContent = text;
}

/* ── Result card (ui/raceresult-view.js, mounted by ui/raceresult-card.js) ──────────────────── */
let dismissed = null;
let card = null; // built the first time a result shows
let shownBoard = null; // the board on the card now
// Esc closes the board like "Xong"
onEscape(() => { if (Race.result && card && card.shown) { dismissed = Race.result; render(); } });

/** One picture node per racer and race (the view redraws a picture when its node changes). */
let picsFor = null;
const resultPics = new Map();
function resultPic(raceId, x) {
  if (picsFor !== raceId) { picsFor = raceId; resultPics.clear(); }
  const key = `${x.id}:${x.mount}`;
  let n = resultPics.get(key);
  if (!n) { n = mountPic(x.mount); if (n) resultPics.set(key, n); }
  return n;
}
function resultData(r) {
  const meId = Race.me ? Race.me.id : null;
  return {
    raceId: r.raceId,
    rows: r.ranking.map((x, i) => ({ id: x.id != null ? x.id : `#${i}`, name: shownName(x.name), rank: x.rank || null, status: x.status, timeMs: x.timeMs, me: x.id != null && x.id === meId, mountPicture: resultPic(r.raceId, x) })),
    pay: null, // (its reward comes as a separate pop)
    zoo: false,
    myId: meId,
  };
}
function renderResult() {
  const r = Race.board; // the racers' own board; the room saw the race
  const visible = !!r && r !== dismissed;
  if (!visible) { if (card) card.hide(); return; }
  if (!card) {
    const close = () => { dismissed = shownBoard; render(); };
    card = mountRaceResult({ variant: 'race', done: close, again: () => { close(); Booth.open('race'); } });
  }
  shownBoard = r;
  card.show(resultData(r));
}

/* ── Wiring ───────────────────────────────────────────────────── */
function render() {
  renderLobby();
  renderBar();
  renderBig();
  renderResult();
}
Race.subscribe(render);
setInterval(() => {
  if (Race.phase !== 'idle' || (card && card.shown) || !big.hidden) render();
}, 100);

/* ── The race block of the 🎮 games card (ui/games-card.js) ───── */
GamesCard.define({
  id: 'race',
  order: 20,
  name: t('racep.cardName'),
  title: t('racep.cardTitle'),
  icon: '🏁',
  tagline: t('racep.cardTagline'),
  status: raceStatus,
  howTo: raceHowTo,
  enabled: () => ON,
  subscribe: fn => Race.subscribe(fn),
  active: () => Race.phase !== 'idle',
  joinable: () => ON && !Race.joined && (Race.phase === 'invite' || Race.phase === 'countdown'),
  key: raceSectionKey,
  summary: raceSummary,
  section: raceGameSection,
  // On the start grid or racing the card gets out of the way
  closesCard: () => Race.joined && (Race.phase === 'locked' || Race.phase === 'racing'),
});
