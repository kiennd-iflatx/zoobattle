/**
 * Đấu Linh Thú, loaded on its first use: opens the duel screen, asks the server for a match (MSG.DUEL): one to watch, or
 * a hunt's (`home`: which of the three homes, hunt.js; `map`: a node of the hunting map, map.js), or the one left by a reload (`back`), hands its events to the show and the player's turns to the hand
 * (play.js), closes everything; after a hunt the player comes home (home.js).
 */
import './duel.css';
import { coverDown } from './cover.js';
import gameData from '@shared/game-data';
import { MSG } from '@shared/protocol';
import '../species-spirit.js';
import '../species-wild.js';
import { Network } from '../../network.js';
import { registerCloser, closeOthers } from '../../ui/overlays.js';
import { UI } from '../../ui/hud.js';
import { Profile } from '../profile-state.js';
import { t } from '../../i18n.js';
import { Show } from './player.js';
import { Play } from './play.js';
import { victory } from './prize.js';
import { settle } from './result.js';
import { comboGift } from './combos.js';
import { newTricks } from './trick-new.js';
import { friendEnd } from '../home-friends/duel-end.js';
import { loadHome, loadHunt, loadLesson, loadHelp, loadInfo, loadMap, loadReplay, loadWow } from './parts.js';
import { pickMoment } from './replay-pick.js';
import { mapResult } from './map-entry.js';
import { mapNodes } from '@shared/duel/map';
import { nudge } from './nudge.js';
import { Stickers } from './stickers.js';
import { askLeave, closeLeave, leaveOpen, holdBack, freeBack } from './leave.js';
import { btn, el } from '../../ui/dom.js';
import { keepCard } from './keep-card.js';
import { MatchMemory } from '../match-memory.js';
MatchMemory.alive('duel', () => document.body.classList.contains('duel-on'));

const SLOW_MS = 8000, PRIZE_MS = 5000, TRICK_MS = 1800;
let show = null, play = null, waiting = 0, match = null;
let stickers = null;    // the taunts of a match (none in the lesson)
let guide = null;       // what shows the player the way: the lesson, or the soft pulse: a function that ends it
let over = null;        // how the hunt ended (op 'over')
let prize = null;       // the beast that is mine now
let answered = null;    // op 'prize' is awaited
let heardHave = null, haveHook = null; // op 'have': copies owned of each beast to choose from (the pick tags: prize.js), and what paints them when it arrives late
let earned = [];        // trick cards opened (op 'earned'), not shown yet
let asked = null;       // what the match was asked for with (openDuel)
let huntOver = null;    // hunt.js, while its panel lies over the end of a match
let found = null, ending = false; // combos fired for the first time (op 'found'); the match's end is on the screen
let mapped = null;      // a map match's new stars (op 'mapped'), not shown yet
let invited = '';       // the friend asked to play now (op 'inviting')
let log = [];           // the events of the match so far (the end screen's replay picks its moment out of them)
let wows = [], wowing = false; // first-time wow moments told (prize / op 'wow'), not shown yet; one is showing
let rematching = null;  // Phục thù after a match with a person: 'asking' (op 'rematch' sent), 'no' (not coming: the button hunts again)

/** When the server ends the turn by itself. */
const ends = d => (d.deadline > 0 ? performance.now() + d.deadline : 0);
const send = msg => Network.send(MSG.DUEL, msg);

function ask(options) {
  send(options.back ? { op: 'back' } : options.accept ? { op: 'answer', id: options.accept, yes: true } : options.home === undefined && options.map === undefined ? { op: 'start', ...options } : { op: 'hunt', ...options });
  wait(0);
}
/** The match is to come within `ms` more (a hunt that looks for a person first, a friend asked): no answer after that, closed. */
function wait(ms) {
  clearTimeout(waiting);
  waiting = setTimeout(() => { closeDuel(); UI.toast(t('duel.noAnswer')); }, SLOW_MS + ms);
}

export function openDuel(options = { auto: true }) {
  if (!Profile.online || (show && !ending)) { coverDown(true); return; } // (a VS from the tap would stay up for nothing)
  fresh(options);
  ask(options);
}
/** A new screen for a match to come (`options`: what it was asked for with). */
function fresh(options) {
  if (show) closeDuel(true); // (on from the end of a match, without going home)
  closeOthers(closer);
  asked = options;
  over = prize = found = mapped = null; ending = false; haveHook = null;
  show = new Show({ close: leaving, again: () => goOn() });
  show.hud.root.classList.toggle('hunt', options.home !== undefined || options.map !== undefined || !!options.back || !!options.accept);
  document.body.classList.add('duel-on');
  show.hud.waiting(t(options.back ? 'duel.rejoining' : 'duel.dealing'));
  help();
  show.start();
  if (import.meta.env.DEV || import.meta.env.VITE_QA === '1') { window.__duel = show; window.__duelPick = victory; window.__duelSettle = settle; window.__duelFriendEnd = friendEnd; window.__duelWow = async id => (await loadWow()).showWow(show, id); window.__duelCoins = () => (Profile.state ? { coins: Profile.state.coins, level: Profile.state.level } : null); } // (QA builds only: scripts/qa/pick-shots.mjs)
}

/** The friend of a duel just over (the one I went to, or who asked me: `who` of a match played together), or undefined. */
const friendOf = () => (over && over.friend ? (over.friend.who !== undefined ? over.friend.who : asked.who) : undefined);
/** (the match is over) Another: the same friend again, three new homes to hunt in (over this screen), another to watch. */
function goOn() {
  if (!show) return;
  if (over && over.again && rematching !== 'no') { // Phục thù: the same person, if they say yes (else the button hunts again)
    if (rematching) return;
    rematching = 'asking';
    send({ op: 'rematch', id: over.id });
    mainButton(t('duel.revengeWait'), true);
    return;
  }
  const who = friendOf();
  const back = who === undefined ? null : asked.who === who ? { ...asked, fight: over.won ? undefined : asked.fight } : { home: 0, who }; // (a fight-back lost is still owed: the row is paid when it is won)
  if (back) openDuel(back);
  else if (match && match.map) loadMap().then(m => { if (show) { huntOver = m; m.openMap(true); } }).catch(e => { console.error(e); UI.toast(t('duel.noLoad')); }); // (back on the map, the figure walks on)
  else if (match && match.hunt) loadHunt().then(m => { if (show) { huntOver = m; m.openHunt(true); } }).catch(e => { console.error(e); UI.toast(t('duel.noLoad')); });
  else { show.hud.waiting(t('duel.dealing')); ask(asked); }
}
/** What the button for that says, '' = none: the lesson and the newcomer's first steps only go home. */
function goOnText() {
  if (!match || !match.hunt) return undefined;
  if (document.body.classList.contains('intro-on')) return '';
  if (match.lesson) return over && !over.won ? t('duel.lessonAgain') : ''; // (a lesson lost, which the rules allow when the pupil only ends turns: the same lesson again; won: it closes by itself)
  if (over && over.again) return t(over.won ? 'duel.rematch' : 'duel.revenge');
  return t(friendOf() !== undefined ? 'duel.rematch' : 'duel.goOn');
}
/** The end's main button says this now (`busy`: waiting, it cannot be pressed). */
function mainButton(text, busy = false) {
  if (!show) return;
  show.hud.end(text);
  show.hud.over.firstChild.disabled = busy;
}
/** Lost a played match, or won with no beast to keep: the key of the line on why (op 'over' `reason` / `nocatch`), or null. */
function whyKey() {
  if (!over || over.friend || over.draw || !show) return null; // (a draw is nobody's loss: no reason)
  return over.won ? (over.nocatch ? `duel.nocatch_${over.nocatch}` : null) : (over.reason ? `duel.why_${over.reason}` : null);
}

/** One of the small screens over the match ("?", a card big). */
const shut = []; // what is to be put away with the match
const small = (load, fn) => load().then(m => { if (show) fn(m, show.hud.root); }).catch(e => { console.error(e); UI.toast(t('duel.noLoad')); });
function help() {
  const b = btn('?', () => small(loadHelp, (m, root) => { m.openHelp(root); shut.push(m.closeHelp); }), 'du-key');
  b.setAttribute('aria-label', t('duel.howTo'));
  show.hud.shut.before(b);
}
let looking = null;
function look(card, held = false) {
  looking = card;
  if (card) small(loadInfo, (m, root) => { if (looking === card) { m.openCard(root, card, undefined, held); shut.push(m.closeCard); } });
}

/** The first match: shown the way; any other: a soft pulse when nothing is done for long. */
function lead(d) {
  if (!d.lesson) { guide = nudge(show, play); return; }
  const s = show, p = play;
  loadLesson().then(m => {
    if (show !== s || play !== p) return;
    const lesson = new m.Lesson(s, p, () => send({ op: 'skip', id: d.id }));
    guide = () => lesson.free();
  }).catch(e => console.error(e)); // (without it: a match like the others, easily won)
}
function unguide() { if (guide) guide(); guide = null; }
function unstick() { if (stickers) stickers.free(); stickers = null; }

/** The winner's choice: told to the server once; its answer, or null when none comes. */
function take(beast) {
  if (!over || prize) return Promise.resolve(null);
  prize = beast;
  send({ op: 'take', id: over.id, beast });
  return new Promise(done => { answered = done; setTimeout(() => done(null), PRIZE_MS); });
}

/** @param {boolean} [on] another match follows at once: no way home is shown, a beast won goes to the yard by itself */
export function closeDuel(on = false) {
  if (!show) return;
  MatchMemory.clear('duel');
  clearTimeout(waiting);
  if ((!match && asked && (asked.home !== undefined || asked.accept)) || rematching === 'asking') send({ op: 'unseek' }); // (closed before it came: nobody waits for it)
  rematching = null;
  const hunted = match && match.hunt, left = match && !match.auto && !over;
  if (left) send({ op: 'leave', id: match.id });
  if (hunted && over && over.prize.length) take(over.prize[0]); // (closed before choosing: it has the first)
  unguide(); closeLeave();
  if (!on) freeBack();
  for (const close of shut.splice(0)) close();
  unstick();
  if (play) play.free();
  const s = show, home = hunted && !(left && match.lesson) ? { beast: prize, hurt: left || !over.won } : null; // (a lesson left: nothing happened)
  show = play = match = answered = huntOver = null; ending = false; log = []; wows = [];
  document.body.classList.remove('duel-on');
  s.free();
  if (home && (!on || home.beast)) loadHome().then(m => (on ? m.yard([home.beast]) : m.comeHome(home))).catch(e => console.error(e));
  if (!on) tricks(document.body); // (another match follows: at its end)
}
/** ✕, Escape, the back button: what lies over the match goes first; a match being played asks; else the screen closes. */
function leaving() {
  if (!show) return;
  const playing = play && match && !match.auto && !match.lesson && !over && !(play.view && play.view.over);
  if (leaveOpen()) closeLeave(); else if (playing) askLeave(show.hud.root, closeDuel); else closeDuel();
}
function escaped() {
  if (huntOver && huntOver.isOver()) { huntOver.closeHunt(); return; }
  if (show && show.hud.root.querySelector('.dg, .di')) for (const close of shut.splice(0)) close(); else leaving();
}
const closer = registerCloser(escaped, () => !!show);

/** New combos of this match (Sổ Bộ) and what they brought: a card over the ending, a tap puts it away. */
function gift() {
  if (!found || !show || (over && over.won && over.prize.length && !prize)) return; // (while the beasts are chosen from: nothing else lies on the screen, the line comes after the pick)
  show.hud.root.append(comboGift(found));
  found = null;
}
/** A map match's new stars: they go INSIDE the win panel (under the carried beast), never over it. */
function stars() {
  if (!mapped || !show || !ending || (over && over.won && over.prize.length && !prize)) return; // (a beast to choose: after it)
  const node = mapNodes(gameData).find(x => x.id === mapped.node), e = node && mapResult(mapped, node.goals);
  mapped = null;
  if (!e) return;
  show.mapStars = e; // (a board made later starts with them: result.js)
  if (show.result) show.result.set({ mapStars: e });
}
/** The trick cards opened flip over, one after the other. @returns a Promise: they have been seen */
function tricks(parent) { return newTricks(parent, earned.splice(0)); }
/** The same, over an ending with nothing left to choose, a moment after it began. */
function tricksSoon() {
  const s = show;
  if (!ending || (over && over.won && over.prize.length)) return; // (with a prize: once it is chosen)
  setTimeout(() => { if (show === s && s) tricks(s.hud.root); }, TRICK_MS);
}
/** A match is over. A hunt's won: the beasts stand there (prize.js); else (or none to choose) the plain ending. @returns a Promise: it was shown */
function ended(ev) {
  MatchMemory.clear('duel');
  unguide(); closeLeave();
  if (play) play.off();
  return replayed().then(() => (show ? finish(ev) : null));
}
/** The deciding moment of the match (replay-pick.js) again, slowed, before the end; nothing special, nothing shown. */
async function replayed() {
  const s = show, moment = s && match && !match.lesson && pickMoment(log, gameData.duel.replay);
  if (!moment) return;
  try { await (await loadReplay()).replay(s, moment, log); } catch (e) { console.error(e); }
}
/** The first-time wow moments waiting, one after the other (wow.js). */
async function wowsNow() {
  const s = show;
  if (document.body.classList.contains('intro-on')) { wows = []; return; } // (the newcomer's scenario has its own moment: one show at a time)
  if (wowing || !s) return;
  wowing = true;
  try { while (wows.length && show === s) await (await loadWow()).showWow(s, wows.shift()); } catch (e) { console.error(e); }
  wowing = false;
}
function finish(ev) {
  const drawn = ev.side === null || ev.side === undefined || ev.why === 'draw', lessonLost = !!(match && match.lesson && ev.side !== 0); // (every end is the flat result screen: result.js)
  const hey = ev.side === 0 && match && match.foe.key === `duel.house_${gameData.duel.lesson.home}`;
  ending = true; gift(); stars(); tricksSoon();
  const why = whyKey();
  if (!(over && over.won && over.prize.length)) setTimeout(wowsNow, 900); // (with a beast to carry: after it)
  const s = show, text = goOnText();
  if (over && over.friend) friendEnd(s, over, () => { if (show === s) s.hud.end(text); });
  const pay = { coins: over ? over.coins : 0, xp: over ? over.xp : 0, parts: over ? over.parts : null };
  if (drawn) return settle(s, { won: false, draw: true, ...pay, sub: t('duel.drawSub') }, text);
  if (ev.side !== 0 || !over || !over.prize.length) return settle(s, { won: ev.side === 0, watch: !!(match && match.auto), ...pay, why: why && t(why), say: hey ? t('duel.hey') : '', sub: ev.side === 0 ? '' : t(lessonLost ? 'duel.loseLesson' : 'duel.loseSub') }, over && over.friend && over.won ? '' : text); // (a friend's win: the flag is planted first)
  return victory(s, { ids: over.prize, coins: over.coins, xp: over.xp, parts: over.parts, say: hey ? t('duel.hey') : '', have: () => (heardHave && over && heardHave.id === over.id ? heardHave.have : null), onHave: f => { haveHook = f; } }, take).then(() => wowsNow()).then(() => { if (show === s) { keepCard(s.hud.root); gift(); } /* (not signed in: the card comes after the beast is chosen, never over the choice) */ stars(); return show === s ? tricks(s.hud.root) : null; }).then(() => { if (show !== s) return; if (text) s.hud.end(text); else s.clock.wait(1100).then(() => { if (show === s) closeDuel(); }); });
}

/** A prize left unchosen (a reload, a lost connection, a sign-up): the chooser opens again over the bare table (server: op 'pending', handed here by plugin.js). */
export function openPending(d) {
  if (show || !Profile.online || !Array.isArray(d.ids) || !d.ids.length) return;
  fresh({ pending: true });
  show.hud.root.classList.add('hunt');
  show.hud.veil.replaceChildren(); show.hud.veil.className = 'du-veil'; // (no "dealing…" left under the chooser)
  const foe = { key: '', ...(d.foe || {}) };
  if (!foe.character) foe.character = gameData.duel.homes.list[gameData.duel.lesson.home].character; // (an older save: a face for the one that lost)
  match = { id: d.id, hunt: true, foe, lesson: false };
  over = { id: d.id, won: true, coins: d.coins || 0, xp: d.xp || 0, parts: d.parts || null, prize: d.ids };
  show.foe = foe;
  show.hud.players(foe, gameData.duel.carry); // (the two plates, as the table shows them at the end: my beasts carried, theirs gone)
  show.hud.eggs(0, d.ids.length); show.hud.eggs(1, 0);
  show.carried[0] = d.ids.slice();
  show.onWin = ended;
  ended({ side: 0 });
}

Network.on('onDuel', d => {
  if (!d) return;
  if (d.op === 'earned') { earned.push(...d.tricks); if (show) tricksSoon(); else tricks(document.body); return; }
  if (d.op === 'have') { heardHave = d; if (haveHook) haveHook(); return; }
  if (!show) return;
  if (d.op === 'match' && ending && rematching === 'asking' && match && d.id !== match.id) fresh(asked); // (the rematch was taken)
  if (d.op === 'match') {
    clearTimeout(waiting);
    match = d; ending = false;
    if (import.meta.env.DEV || import.meta.env.VITE_QA === '1') window.__duelFound = null; // (QA builds: the gift of THIS match only)
    if (!d.auto) MatchMemory.mark('duel'); // (a reload from here on: the next page says the match stopped)
    unguide(); unstick();
    if (d.stickers) stickers = new Stickers(show, d.stickers, sticker => send({ op: 'sticker', id: d.id, sticker }));
    if (play) { play.free(); play = null; }
    show.onWin = ended;
    if (!d.auto) { play = new Play(show, action => send({ op: 'act', id: d.id, action }), look); play.set(d.view, d.legal); play.preview.setFed(d.fed); play.until = ends(d); lead(d); holdBack(escaped); if (import.meta.env.DEV || import.meta.env.VITE_QA === '1') window.__play = play; }
    show.cards.ghost = !d.auto && !d.lesson; // (what my own face-down cards are is shown to me only: not in a watched match, not in the first lesson)
    log = [...d.events]; wows = [];
    show.open(d.back ? [...d.events, { e: 'back', view: d.view }] : d.events, d);
    if (!d.auto) show.hud.deadline(d.deadline, d.theirs);
  } else if (match && d.id === match.id && d.op === 'events') {
    if (play) { play.off(); play.set(d.view, d.legal); play.preview.setFed(d.fed); play.until = ends(d); }
    log.push(...d.events);
    show.push(d.events);
    show.hud.deadline(d.deadline, d.theirs);
  } else if (match && d.id === match.id && d.op === 'sticker') { if (stickers) stickers.land(d.side, d.sticker); }
  else if (match && d.id === match.id && d.op === 'over') { over = d; if (import.meta.env.DEV || import.meta.env.VITE_QA === '1') window.__duelOver = d; } // (QA builds: scripts/qa/smoke.mjs checks what was paid)
  else if (match && d.id === match.id && d.op === 'found') { found = d; window.__duelFound = d; if (ending) gift(); }
  else if (match && d.id === match.id && d.op === 'mapped') { mapped = d; stars(); }
  else if (over && d.id === over.id && d.op === 'prize') { if (d.wow) wows.push(d.wow); if (answered) answered(d); }
  else if (match && d.id === match.id && d.op === 'wow') { wows.push(d.wow); if (ending && !(over && over.won && over.prize.length && !prize)) wowsNow(); }
  else if (d.op === 'skipped' && match && d.id === match.id) { match = null; closeDuel(); loadHunt().then(m => m.openHunt()).catch(e => console.error(e)); } // (on to a real one)
  else if (d.op === 'wait' && !match) wait(d.ms);
  else if (d.op === 'rematch' && over && d.id === over.id && rematching === 'asking' && d.no) { // not coming: hunt on
    rematching = 'no';
    mainButton(t('duel.goOn'));
    UI.toast(t(d.no === 'gone' ? 'duel.revengeGone' : 'duel.revengeNo', { name: (match && match.foe.name) || '' }));
  }
  else if (d.op === 'inviting' && !match) { // a friend online is asked first; not coming: the machine plays their deck
    if (d.ms) { invited = d.name; wait(d.ms); show.hud.inviting(d, () => send({ op: 'skipInvite' })); }
    else {
      if (d.done !== 'skip') UI.toast(t(d.done === 'busy' ? 'duel.inviteBusy' : d.done === 'no' ? 'duel.inviteNo' : 'duel.inviteLate', { name: d.name || invited }));
      show.hud.waiting(t('duel.dealing')); wait(0);
    }
  } else if (match && d.id === match.id && d.op === 'idle') show.hud.say(t('duel.idleWarn', { seconds: d.seconds, left: d.left }), 'fire', 3200); // (a toast would sit under the table)
  else if (d.op === 'refused') {
    if (!match) { closeDuel(); UI.toast(t(/^(duel\.(enough|inviteExpired|meet[A-Z]\w*)|plaza\.\w+)$/.test(d.code || '') ? d.code : 'duel.noAnswer', { name: d.name || '' })); return; } // (meet…, plaza.…: a person standing by in Sở Thú)
    UI.toast(t('duel.notAllowed'));
    if (play) play.ready();
  }
});
// the connection is lost: a hunt waits for its account a while (op 'back': plugin.js), any other match is gone and nothing is owed
let waitBack = false; // a hunt's connection was lost: once joined again, no match back within a few seconds = it is gone (the server restarted, or it waited too long)
Network.on('onDisconnect', () => { if (!show || !match) return; const { kept, hunt, auto } = match; match = { ...match, hunt: false, auto: true }; closeDuel(); waitBack = !!kept && !!hunt && !auto; UI.toast(t(kept ? 'duel.rejoining' : 'duel.lost')); });
Network.on('onJoined', () => {
  if (!waitBack) return;
  waitBack = false;
  setTimeout(() => { if (!show && !document.body.classList.contains('duel-on')) UI.toast(t('duel.gone')); }, 6000); // (nothing owed, nothing taken: the line says so)
});
Profile.on(p => { if (!p) closeDuel(); });
