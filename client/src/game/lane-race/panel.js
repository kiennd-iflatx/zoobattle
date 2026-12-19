/**
 * Đua Mây làn (FEATURES.cloudRace) on screen: the block of the 🎮 games card (open a race at the booth, join the
 * open one, pick the Linh Thú), the lobby card, the race HUD (place, a progress bar with every racer's dot, the
 * skill meter with its key on PC — on touch screens the skill is the round thumb button of ui/game-hud.js — the
 * icon of the box just taken, the red arrow of a skill flying at me, the 3-2-1 countdown) and the result card.
 * The race itself: game/lane-race. Words only for the HUD: what happens on the road shows as motion and effects.
 */
import { onFrame } from '../frame-hooks.js';
import gameData from '@shared/game-data';
import * as LR from '@shared/lane-race';
import { mountRaceResult } from '../../ui/raceresult-card.js';
import { Lobby } from '../homequest/lobby.js';
import { el, confirmTap } from '../../ui/dom.js';
import { setIconText, iconEl, pixelIcon } from '../../ui/icons.js';
import { kitBtn } from '../kit-btn.js';
import { button as kitButton } from '../../ui2/button.js';
import { LaneRace } from './index.js';
import { Profile } from '../profile-state.js';
import { Booth } from '../booth.js';
import { onEscape } from '../../ui/overlays.js';
import { GamesCard } from '../../ui/games-card.js';
import { openBlock, lobbyStatus } from '../../ui/games-card-rules.js';
import { claimBigWord, releaseBigWord } from '../../ui/big-word.js';
import { t, tn, shownName } from '../../i18n.js';
import { ti } from '../../ui/input-text.js';
import { skillName, skillIcon, skillLine } from './skill-label.js';
import { Network } from '../../network.js';
import { formatGain } from '@shared/big-number';
import { Sound } from '../../audio/sound.js';
import { pictureUrl } from '../duel/art.js';
import { Settings } from '../settings.js';
import { inPlaza, zooKey, zooSection } from './zoo-signup.js';

const C = gameData.cloudRace;
const ON = true; // the booth's race of the old zoo, or Sở Thú's on demand (./zoo-door.js): both at the 🎮 booth
const L = C.lane;
const SP = gameData.spirits;
const RUNNING = ['grid', 'race'];
const clock = s => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;
const rankName = r => (SP.rarities && SP.rarities[r] ? SP.rarities[r].name : '');

const button = kitBtn;
function section(node) {
  const s = { node, key: null, live: [] };
  s.show = (visible, key, build) => {
    node.hidden = !visible;
    if (!visible) { s.key = null; return; }
    if (key !== s.key) { s.key = key; s.live = []; node.replaceChildren(...build(fn => s.live.push(fn))); }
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

/** What I ride and what its skill does on the lanes (the skill is its creature card's, from the Kho Chiêu). */
function mountCard(m) {
  const card = el('div', 'lr-mountcard');
  const kit = !m.borrowed && gameData.creatures && gameData.creatures[m.id] ? gameData.creatures[m.id].kit : null;
  const st = LR.racerCard(C, SP, m.id, !!m.borrowed, kit);
  const r = SP.species[m.id] && SP.species[m.id].rarity;
  card.append(iconEl('p', 'lr-mount', m.borrowed ? t('cloud.mountBorrowed', { name: m.name }) : r ? t('cloud.mountRank', { name: m.name, rank: rankName(r) }) : t('cloud.mount', { name: m.name })));
  if (st.skill) {
    const sk = el('p', 'lr-skill-name');
    setIconText(sk, `${skillIcon(st.skill)} ${skillName(st.skill)}`);
    card.append(sk, el('p', 'lr-skill-line', skillLine(st.skill))); // what it does on the lanes, in one line

  }
  return card;
}
function spiritPicks(cur) {
  const ids = LaneRace.mySpirits();
  if (ids.length < 2) return null;
  const row = el('div', 'lr-picks');
  row.setAttribute('role', 'group'); row.setAttribute('aria-label', t('cloud.pickAria'));
  for (const id of ids) {
    const r = SP.species[id].rarity, b = button(LaneRace.spiritName(id), id === cur ? 'on' : 'ghost', () => LaneRace.pick(id));
    b.style.setProperty('--rar', (SP.rarities && SP.rarities[r] && SP.rarities[r].color) || '#d8d2c2');
    const kit = gameData.creatures && gameData.creatures[id] ? gameData.creatures[id].kit : null, st = LR.racerCard(C, SP, id, false, kit);
    b.title = st.skill ? `${rankName(r)} · ${skillName(st.skill)}: ${skillLine(st.skill)}` : rankName(r); // hover / tap-tip: what its skill does
    b.setAttribute('aria-pressed', id === cur ? 'true' : 'false');
    row.append(b);
  }
  return row;
}

/* ── The block of the 🎮 games card ───────────────────────────── */
function laneKey() {
  const s = LaneRace.state;
  if (inPlaza()) return zooKey();
  return [LaneRace.phase, s.raceId, LaneRace.joined, LaneRace.racerCount, Booth.here(), Profile.guest, LaneRace.myMount().id].join('|');
}
function laneStatus() {
  const phase = LaneRace.phase, plaza = inPlaza(); // (Sở Thú: anyone signs up, a guest too; the lobby opens by itself)
  return lobbyStatus({
    mine: LaneRace.joined && phase !== 'result' && phase !== 'idle', phase, running: RUNNING,
    players: LaneRace.racers, max: C.maxPlayers, guest: !plaza && Profile.guest, booth: Booth.here(),
    idle: t('cloud.statusIdle', { n: L.racers }), live: t('cloud.statusLive'),
  });
}
function laneHowTo() {
  return { steps: [ti('cloud.lane.how1'), ti('cloud.lane.how2'), t('cloud.lane.how3'), ti('cloud.lane.how4'), t('cloud.lane.how5')], foot: t('cloud.lane.howFoot', { max: C.maxPlayers }) };
}
function laneSection(onLive, close) {
  if (inPlaza()) return zooSection(onLive, close);
  const game = el('div', 'gl-game lr-game');
  const s = LaneRace.state, phase = LaneRace.phase;
  if (LaneRace.joined && phase !== 'result') { game.append(el('p', 'hl-desc', t('cloud.inLobby'))); return game; }
  const mine = LaneRace.myMount();
  if (phase === 'invite') {
    game.append(liveText(onLive, 'p', 'hl-desc', () => t('cloud.lane.lobbyOpen', { name: s.organizer ? shownName(s.organizer.name) : t('cloud.someone'), n: LaneRace.racers, max: C.maxPlayers, sec: Math.ceil(LaneRace.secondsLeft()) })));
    game.append(mountCard(mine));
    const picks = spiritPicks(mine.id); if (picks) game.append(picks);
    const join = button(t('cloud.join'), '', () => { LaneRace.join(); close(); });
    join.disabled = LaneRace.humans >= C.maxPlayers;
    game.append(join);
    return game;
  }
  if (RUNNING.includes(phase)) { game.append(liveText(onLive, 'p', 'hl-desc', () => t('cloud.lane.liveNow', { clock: clock(LaneRace.elapsed()) }))); return game; }
  const why = openBlock({ guest: Profile.guest, booth: Booth.here(), guestText: t('cloud.guestText'), boothText: t('cloud.boothText') });
  if (why) { game.append(iconEl('p', 'gl-why', why)); return game; }
  game.append(mountCard(mine));
  const picks = spiritPicks(mine.id); if (picks) game.append(picks);
  game.append(button(t('cloud.lane.open'), '', () => { LaneRace.open(); close(); }));
  return game;
}

/* ── Lobby wait: a row of the quest line (game/homequest/lobby.js); its details are the drop-down under the line ── */
const lobbyNode = el('div', 'inviteCard lrLobby');
lobbyNode.hidden = true;
lobbyNode.setAttribute('role', 'dialog');
lobbyNode.setAttribute('aria-label', t('cloud.lobbyAria'));
const lobby = section(lobbyNode);
const LANE_WAIT = {
  id: 'lane', icon: 'cloud_race', details: lobbyNode, leaveAsk: t('cloud.leaveAsk'), leaveAria: t('cloud.leaveAria'),
  get organizer() { return LaneRace.isOrganizer; },
  read: () => ({
    text: tn('homequest.lobbyWait', LaneRace.racers, { n: LaneRace.racers, s: Math.ceil(LaneRace.secondsLeft()) }),
    frac: LaneRace.secondsLeft() / ((LaneRace.state.zoo ? LaneRace.state.zoo.lobby : C.lobbySec) || 1),
    chip: `${Math.ceil(LaneRace.secondsLeft())}s`, start: LaneRace.isOrganizer,
  }),
  start: () => LaneRace.start(), leave: () => LaneRace.leave(),
};
function renderLobby() {
  const s = LaneRace.state, phase = LaneRace.phase;
  const visible = Profile.online && LaneRace.joined && phase === 'invite';
  const list = (s.list || []).map(e => `${e.id}:${e.spirit}`).join(',');
  if (visible) Lobby.set(LANE_WAIT); else Lobby.clear(LANE_WAIT.id);
  lobby.show(visible, `${s.raceId}|${list}|${LaneRace.isOrganizer}`, (onLive) => {
    const head = el('p', 'ic-text gc-more');
    setIconText(head, t('cloud.lane.lobbyHead'));
    const status = liveText(onLive, 'p', 'hl-desc gc-more', () => tn('cloud.waitMore', LaneRace.racers, { n: LaneRace.racers, sec: Math.ceil(LaneRace.secondsLeft()) }));
    const racers = el('div', 'lr-racers gc-more');
    for (const e of s.list || []) {
      const chip = el('div', 'lr-racer');
      setIconText(chip, t(e.borrowed ? 'cloud.chipBorrowed' : 'cloud.chip', { name: e.name, spirit: LaneRace.spiritName(e.spirit) }));
      racers.append(chip);
    }
    const me = LaneRace.me;
    const card = me ? mountCard({ id: me.spirit, name: LaneRace.spiritName(me.spirit), borrowed: !!me.borrowed }) : el('div');
    card.classList.add('gc-more');
    const picks = me && !me.borrowed ? spiritPicks(me.spirit) : null;
    if (picks) { picks.classList.add('gc-more'); card.append(picks); }
    const actions = el('div', 'ic-actions');
    actions.append(button(t('cloud.leave'), 'ghost', () => LaneRace.leave()));
    if (LaneRace.isOrganizer) actions.append(button(t('cloud.startNow'), '', () => LaneRace.start()));
    return [head, status, card, racers, actions];
  });
}

/* ── The race HUD ─────────────────────────────────────────────── */
const hud = el('div', 'lrHud');
hud.hidden = true;
const placeEl = el('div', 'lr-place');
const placeCap = el('span', 'lr-place-cap'), placeN = el('b'), placeOf = el('small');
placeCap.textContent = t('cloud.lane.placeLabel'); // the race is one run to the finish (no laps): this box is the place, say so
placeEl.append(placeCap, placeN, placeOf);
placeEl.title = t('cloud.lane.placeTip');
const progress = el('div', 'lr-progress');
progress.title = t('cloud.lane.progressTip');
// "Bỏ cuộc": the kit secondary button (a hand-made gp-btn lost its face in panels and was a plain white box); two taps = sure (confirmTap)
const giveUp = kitButton({ kind: 'secondary', label: t('cloud.giveUp'), className: 'lr-quit' }).el;
confirmTap(giveUp, {
  label: t('cloud.giveUp'), armedLabel: t('cloud.giveUpArmed'),
  setText: (n, txt) => { const l = n.querySelector('.ui-btn-label'); if (l && l.textContent !== txt) l.textContent = txt; },
  onConfirm: () => LaneRace.leave(),
});
const top = el('div', 'lr-top');
top.append(placeEl, progress);
// the skill meter (PC: the key under it; touch screens use the thumb button instead)
const skillBtn = el('button', 'lr-skill');
skillBtn.type = 'button';
const skillFill = el('span', 'lr-fill'), skillIco = el('span', 'lr-ico'), skillKey = el('small', 'lr-key', t('cloud.lane.skillKey'));
skillBtn.append(skillFill, skillIco, skillKey);
skillBtn.addEventListener('pointerdown', e => { e.stopPropagation(); LaneRace.skillPress(); });
const itemPop = el('div', 'lr-item');
const warn = el('div', 'lr-warn');
warn.append(el('i'), el('i'));
const hint = el('div', 'lr-hint');
// the item slot (what works on me now; hidden while empty)
const slot = el('div', 'lr-slot');
slot.title = t('cloud.lane.slotTip');
const slotIco = el('span', 'lr-slot-ico');
slot.append(slotIco);
hud.append(top, giveUp, slot, skillBtn, itemPop, warn, hint);
let lastPlace = null, shownSlot = null;
document.body.append(hud);
const dots = new Map();
// The race ribbon: a track with a start post and the finish flag, one round portrait per racer riding on it by
// transform only (the width is read once per resize, never per frame); a crowd at one spot fans out vertically.
const track = el('div', 'lr-track'), runFill = el('i', 'lr-run'), startPost = el('i', 'lr-start'), flag = el('span', 'lr-flag');
const flagIco = pixelIcon('race'); if (flagIco) flag.append(flagIco);
const racersLayer = el('div', 'lr-riders');
const youTab = el('span', 'lr-you', t('cloud.lane.youTab'));
progress.append(track, runFill, startPost, flag, racersLayer);
let trackW = 0;
const measure = () => { trackW = racersLayer.clientWidth; };
if (typeof ResizeObserver === 'function') new ResizeObserver(measure).observe(racersLayer); else addEventListener('resize', measure);
function portraitEl(p) {
  const d = el('div', p.me ? 'lr-dot me' : 'lr-dot');
  if (p.color) d.style.setProperty('--ring', p.color);
  const img = document.createElement('img'); img.src = pictureUrl(p.spirit); img.alt = ''; img.draggable = false; img.decoding = 'async';
  img.addEventListener('error', () => {
    const ico = pixelIcon(p.spirit) || pixelIcon('paw'); img.remove(); if (ico) d.append(ico);
  }, { once: true });
  const crown = el('i', 'lr-crown'), cico = pixelIcon('crown');
  if (cico) crown.append(cico);
  d.append(img, crown);
  if (p.me) d.append(youTab);
  return d;
}
const GAP = 15, WOBBLE = 5; // px: neighbours on the ribbon keep at least GAP apart (a crowd fans out in order) and zig-zag a little
function ribbonFrame(dt, snap) {
  if (!trackW) measure();
  const list = LaneRace.progress().sort((a, b) => a.k - b.k || a.rank - b.rank);
  const calm = snap || Settings.get('quality') === 'low' || Settings.get('reduceMotion');
  const f = calm ? 1 : Math.min(1, dt * 14 || 0.2);
  const seen = new Set(), want = list.map(p => p.k * trackW);
  for (let i = 1; i < want.length; i++) want[i] = Math.max(want[i], want[i - 1] + GAP); // push the crowd apart, in order
  for (let i = want.length - 1; i >= 0; i--) want[i] = Math.min(want[i], trackW - (want.length - 1 - i) * GAP); // …but not past the flag
  list.forEach((p, i) => {
    let d = dots.get(p.id);
    if (!d) { d = { node: portraitEl(p), x: want[i], y: 0 }; dots.set(p.id, d); racersLayer.append(d.node); }
    const crowded = (i > 0 && want[i] - want[i - 1] < GAP + 1) || (i < want.length - 1 && want[i + 1] - want[i] < GAP + 1);
    const ty = crowded && !p.me ? (i % 2 ? WOBBLE : -WOBBLE) : 0;
    d.x += (want[i] - d.x) * f; d.y += (ty - d.y) * f;
    d.node.style.transform = `translate3d(${d.x.toFixed(1)}px,${d.y.toFixed(1)}px,0)`;
    d.node.style.zIndex = p.me ? 50 : 10 + i;
    const lead = p.rank === 1 && list.length > 1;
    if (lead !== d.lead) { d.lead = lead; d.node.classList.toggle('lead', lead); }
    if (p.me) runFill.style.transform = `scaleX(${p.k.toFixed(3)})`;
    seen.add(p.id);
  });
  for (const [id, d] of dots) if (!seen.has(id)) { d.node.remove(); dots.delete(id); }
}
let shownSkill = null, shownItem = 0, gulp = 0, nope = 0;

function renderHud() {
  const on = ON && LaneRace.racing;
  if (hud.hidden === on) hud.hidden = !on;
  if (!on) return;
  const place = LaneRace.place;
  placeN.textContent = place || '–';
  // a place gained pops up in gold, one lost shakes
  if (place && lastPlace && place !== lastPlace) { placeEl.classList.remove('up', 'down'); void placeEl.offsetWidth; placeEl.classList.add(place < lastPlace ? 'up' : 'down'); }
  lastPlace = place;
  // the item slot: the item working on me with its time left as a ring
  const cur = LaneRace.item;
  slot.classList.toggle('on', !!cur);
  if ((cur && cur.kind) !== shownSlot) {
    shownSlot = cur && cur.kind;
    slotIco.replaceChildren();
    if (cur) { const ico = pixelIcon(cur.icon); if (ico) slotIco.append(ico); slot.title = t(`cloud.lane.item.${cur.kind}`); }
  }
  slot.style.setProperty('--k', cur ? cur.k.toFixed(3) : '0');
  placeOf.textContent = `/${LaneRace.racerCount}`;
  // the skill: its icon, the bar filling in the element's colour, a jump when a seed lands, a shake when not ready
  const sk = LaneRace.skill;
  if (sk && shownSkill !== sk.id) {
    shownSkill = sk.id;
    skillIco.replaceChildren();
    setIconText(skillIco, skillIcon(sk.id));
    skillBtn.title = skillName(sk.id);
    const sh = (gameData.skills.elements[sk.element] || {}).hanh || sk.element;
    const elc = (SP.elements[sh] || {}).color;
    if (elc) skillBtn.style.setProperty('--el', elc);
  }
  const c = LaneRace.charge;
  skillFill.style.height = `${Math.round(c * 100)}%`;
  skillBtn.style.setProperty('--k', c.toFixed(3)); // the ring round the button fills as the bar does
  skillBtn.classList.toggle('ready', c >= 1);
  const n = LaneRace.nudges();
  if (n.seeds !== gulp) { gulp = n.seeds; skillBtn.classList.remove('gulp'); void skillBtn.offsetWidth; skillBtn.classList.add('gulp'); }
  if (n.notReady !== nope) { nope = n.notReady; skillBtn.classList.remove('nope'); void skillBtn.offsetWidth; skillBtn.classList.add('nope'); }
  // the box just taken: its icon pops by the skill meter for a moment
  const it = LaneRace.lastItem;
  if (it && it.at !== shownItem) {
    shownItem = it.at;
    itemPop.replaceChildren();
    const ico = pixelIcon(it.icon);
    if (ico) itemPop.append(ico);
    itemPop.title = t(`cloud.lane.item.${it.kind}`);
    itemPop.classList.remove('pop'); void itemPop.offsetWidth; itemPop.classList.add('pop');
  }
  // a skill flying at me: the red chevron over the lane it flies in, blinking faster as it nears
  const w = LaneRace.warn;
  warn.classList.toggle('on', !!w);
  if (w) {
    warn.style.setProperty('--lane', String(Math.max(-2, Math.min(2, w.lane))));
    warn.style.setProperty('--blink', `${(0.4 - 0.3 * w.near).toFixed(2)}s`);
  }
  // how to play: only during the countdown
  const cd = LaneRace.countdown;
  hint.classList.toggle('gone', cd == null || LaneRace.phase !== 'grid');
}
const touchy = matchMedia('(pointer: coarse)').matches;
hint.append(...(touchy
  ? [t('cloud.lane.hintSwipe'), t('cloud.lane.hintJumpSwipe'), t('cloud.lane.hintThumb')]
  : [t('cloud.lane.hintKeys'), t('cloud.lane.hintJump'), t('cloud.lane.hintSkill')]).map(x => { const s = el('span'); setIconText(s, x); return s; }));

/* ── The big countdown (3, 2, 1, BAY!) ────────────────────────── */
const big = el('div', 'lr-big');
big.hidden = true;
const bigText = el('b', 'lr-big-text');
big.append(bigText);
document.body.append(big);
const hideBig = () => { big.hidden = true; };
let lastCount = null;
function renderBig() {
  let text = null, cls = '';
  const cd = LaneRace.joined ? LaneRace.countdown : null;
  if (cd != null && LaneRace.racing) {
    if (cd > 0 && cd <= 3.05) text = String(Math.ceil(cd));
    else if (cd === 0) { text = t('cloud.wGo'); cls = 'go'; }
  }
  if (text !== lastCount) { lastCount = text; if (text) Sound.play(cls === 'go' ? 'kart_go' : 'kart_count'); }
  if (!text) { if (!big.hidden) { big.hidden = true; releaseBigWord('cloud'); } return; }
  if (big.hidden) claimBigWord('cloud', big, hideBig);
  big.hidden = false;
  big.className = `lr-big ${cls}`;
  if (bigText.textContent !== text) bigText.textContent = text;
}

/* ── Result card (ui/raceresult-view.js, mounted by ui/raceresult-card.js) ──────────────────── */
let dismissed = null; // the raceId I closed (Xong / Đua lại / Esc)
let card = null; // built the first time a result shows
let shownRace = null; // the raceId on the card now
onEscape(() => { if (LaneRace.result && card && card.shown) { dismissed = LaneRace.result.raceId; render(); } });
// What this race paid me (MSG.REWARD source 'cloud', the server's give()), shown on the card itself: the pop over my
// head is easy to miss while the scene changes. `soft`: the soft daily rule's view (first-of-the-day, or the share paid)
let pay = null; // { at, coins, xp, rank, soft }
Network.on('onReward', (r) => {
  if (!r || r.source !== 'cloud') return;
  pay = { at: Date.now(), coins: r.coins || 0, xp: r.xp || 0, rank: /cloudPayRank/.test(r.code || '') && r.params ? r.params.n : 0 };
  render();
});
Network.on('onGameResult', (r) => { if (r && r.op === 'cloud_reward' && r.soft && pay && Date.now() - pay.at < 5000) { pay.soft = r.soft; render(); } }); // the soft daily rule's line (first-of-the-day / share)
let payOn = false; // the card shows a reward now (it goes after 60 s: frame() asks for a redraw)
function payData() {
  payOn = !!pay && Date.now() - pay.at <= 60000;
  if (!payOn) return null;
  const first = !!(pay.soft && pay.soft.first);
  return { coins: pay.coins, xp: pay.xp, rank: pay.rank || 0, first, sharePct: !first && pay.soft && pay.soft.mult < 1 ? Math.round(pay.soft.mult * 100) : null };
}
/* One picture node per racer and race (the view redraws a picture when its node changes); a missing painting just shows nothing. */
let picsFor = null;
const pics = new Map();
function beastPic(raceId, x) {
  if (picsFor !== raceId) { picsFor = raceId; pics.clear(); }
  const key = `${x.id}:${x.spirit}`;
  let img = pics.get(key);
  if (!img) {
    img = document.createElement('img'); img.src = pictureUrl(x.spirit); img.alt = ''; img.draggable = false; img.decoding = 'async';
    img.addEventListener('error', () => { img.hidden = true; }, { once: true });
    pics.set(key, img);
  }
  return img;
}
function resultData(r) {
  const meId = LaneRace.me ? LaneRace.me.id : null;
  return {
    raceId: r.raceId,
    rows: (r.list || []).map(x => ({
      id: x.id, name: shownName(x.name), beastName: LaneRace.spiritName(x.spirit), rank: x.rank || null, done: !!x.done, ms: x.ms, left: !!x.left,
      me: x.id === meId, picture: beastPic(r.raceId, x),
    })),
    pay: payData(),
    zoo: !!r.zoo, // (Sở Thú's races come by the clock: no "Đua lại")
    myId: meId,
  };
}
const closeResult = () => { dismissed = shownRace; render(); };
function renderResult() {
  const r = LaneRace.result;
  const visible = ON && !!r && r.raceId !== dismissed && !!LaneRace.me;
  if (!visible) { if (card) card.hide(); return; }
  if (!card) {
    card = mountRaceResult({
      variant: 'cloud', formatGain, formatXp: n => `+${n} XP`,
      done: closeResult,
      again: () => { closeResult(); Booth.open('cloud'); },
    });
  }
  shownRace = r.raceId;
  card.show(resultData(r));
}

/* ── Wiring ───────────────────────────────────────────────────── */
function render() { renderLobby(); renderResult(); }
function frame() {
  renderHud(); renderBig();
  if (payOn && Date.now() - pay.at > 60000) renderResult();
  if (LaneRace.phase === 'invite') renderLobby();
}
if (ON) {
  LaneRace.subscribe(render);
  onFrame('cloudRaceHud', frame);
  onFrame('cloudRaceRibbon', dt => { if (LaneRace.racing && !hud.hidden) ribbonFrame(dt, false); });
}
if (ON) {
  GamesCard.define({
    id: 'cloud',
    order: 21,
    name: t('cloud.searchName'),
    title: t('cloud.title'),
    icon: '☁️',
    tagline: t('cloud.lane.tagline'),
    status: laneStatus,
    howTo: laneHowTo,
    enabled: () => (inPlaza() ? true : false),
    subscribe: fn => LaneRace.subscribe(fn),
    active: () => LaneRace.phase !== 'idle',
    joinable: () => (inPlaza() ? true : false) && !LaneRace.joined && LaneRace.phase === 'invite',
    key: laneKey,
    section: laneSection,
    closesCard: () => LaneRace.joined && RUNNING.includes(LaneRace.phase),
  });
}
