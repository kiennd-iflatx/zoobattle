/** What the server last said of the quests, and the questions the line and the panel ask of it. A leaf but for the network. */
import gameData from '@shared/game-data';
import { MSG } from '@shared/protocol';
import { Network } from '../../network.js';
import { t } from '../../i18n.js';
import { Profile } from '../profile-state.js';
import * as Hooks from '../feature-hooks.js';
import { smartRows, huntRow } from './smart.js';
import { giftsOfRow } from './gifts.js';
import { whenKey, firstDoable } from './pick.js';
import { Lobby, lobbyLine } from './lobby.js';

const Q = gameData.homeQuest;
const listeners = new Set();
const PRESSED_MS = 1500;
let state = null, board = null, last = null, pressed = null, zooCtx = () => null;
const lives = []; // () → a row of the moment (a plug-in's: Thú Hoang's countdown), or null
const tell = (what, d) => { for (const f of listeners) f(what, d); };

export const PAY = () => gameData.rewards.homequest;
/** Standing in Sở Thú (game/plaza marks the page): the line and the panel are its tasks there, the home's at home. */
export const inZoo = () => typeof document !== 'undefined' && document.body.classList.contains('in-plaza');
const payRow = (what, id) => PAY()[what === 'week' ? 'weekly' : 'daily'][id];
const typeOf = (list, id) => list.types.find(x => x.id === id) || { id, icon: 'star' };
const taskRow = (what, list) => task => {
  const def = typeOf(list, task.id);
  const wk = inZoo() && def.zoo && task.status !== 'completed' && task.status !== 'claimed' ? whenKey(task.id, zooCtx()) : null; // (a task of Sở Thú that waits for something, while she is there: a "when" note, never the line's pick)
  return { ...(wk ? { wait: true, when: t(wk) } : {}), what, id: task.id, icon: def.icon, go: def.go, text: t(`homequest.task_${task.id}`, { n: task.target }), n: task.progress, need: task.target, coins: task.coins, box: !!(payRow(what, task.id) || {}).box, gifts: giftsOfRow(payRow(what, task.id)), done: task.status === 'completed', claimed: task.status === 'claimed' };
};

export const Quest = {
  get state() { return state; },
  get board() { return board; },
  /** Last week's result on the board (MSG.LEAGUE_RESULT), or null. */
  get result() { return last; },
  /** The scene of the newcomer's scenario to play (game/intro), or null. */
  get intro() { return (state && state.intro) || null; },
  /** A scene is over, or ({ skip: true }) all of them. */
  introDone(msg) { Network.send(MSG.HOME_QUEST, { op: 'intro', ...msg }); },
  /** `fn(what, data)`: 'state', 'paid', 'rank'. */
  on(fn) { listeners.add(fn); },
  heard(d) {
    if (!d) return;
    if (d.op === 'state') state = d;
    else if (d.op === 'rank') board = d;
    tell(d.op, d);
  },
  lastWeek(d) { last = d; tell('state', state); },
  clear() { state = null; board = null; tell('state', null); },
  /** Claim a row; `from` = the button pressed (the coins spring out of it: `pressed`). */
  claim(row, from) { pressed = { from, at: performance.now() }; Network.send(MSG.HOME_QUEST, { op: 'claim', what: row.what, ...(row.id ? { id: row.id } : {}) }); },
  /** The button of the claim just answered, while it still stands. */
  takePressed() { const p = pressed; pressed = null; return p && performance.now() - p.at < PRESSED_MS && p.from.isConnected ? p.from : null; },
  askBoard() { Network.send(MSG.HOME_QUEST, { op: 'rank' }); },
  /** `fn()` → { moment, finds, people } of Sở Thú now (set by ./plugin.js; the facts of the world). */
  setZooCtx(fn) { zooCtx = fn; },
  pet(species) { Network.send(MSG.HOME_QUEST, { op: 'pet', species }); },

  gift() {
    const g = state && !state.intro && state.gift;
    if (!g) return null;
    const D = g.daily, rw = gameData.rewards.dailyLogin, here = g.claimable && D && D.claimable ? rw.coins : 0; // (Quà hôm nay rides on the same press as the calendar's day)
    const gift = r => [r.spiritShards ? t('homequest.giftShards', { n: r.spiritShards }) : '', r.streakTokens ? t('homequest.giftTokens', { n: r.streakTokens }) : ''].filter(Boolean).join(' + ');
    const note = !D ? '' : D.today ? t('homequest.giftMileNow', { gift: gift(D.today) }) : D.next ? t('homequest.giftMile', { n: D.next.left, gift: gift(D.next) }) : '';
    return { what: 'gift', icon: 'gift', text: t('homequest.giftToday', { n: D ? D.streak : 0 }), note, day: g.day, coins: PAY().login[g.day].coins + here, gifts: giftsOfRow(PAY().login[g.day]), done: g.claimable, claimed: !g.claimable };
  },
  tasks() { return (state && state.tasks || []).map(taskRow('task', Q.daily)); },
  week() { return (state && state.week && state.week.tasks || []).map(taskRow('week', Q.weekly)); },
  /** The day's tasks that are done in Sở Thú (data `zoo: true`: the line and the panel say only these while she stands there). */
  zoo() { return this.tasks().filter(r => (Q.daily.types.find(x => x.id === r.id) || {}).zoo); },
  /** The duel's trick card nearest to being earned, with how it is earned, once the day's tasks are done (a hunt is the way to it); nothing to claim. */
  trick() {
    const c = state && state.trick;
    const e = c && gameData.duel.mine.earn[c.id];
    return c ? { what: 'trick', id: c.id, icon: 'lock', go: 'hunt', text: t('homequest.earnTrick', { name: t(`duel.trick_${c.id}`), how: e ? t(`duel.earnHow_${e.count}`, { n: e.need }) : '' }), sep: '\u00a0·\u00a0', two: true, n: c.n, need: c.need, done: false, claimed: false } : null; // ("Dép Lào: Thắng 5 trận săn · 2/5")
  },
  /** Everything waiting to be claimed. */
  ready() { return (inZoo() ? this.zoo() : [this.gift(), ...this.tasks(), ...this.week()]).filter(r => r && r.done); },
  /**
   * A plug-in's row of the moment, said before anything else while it lasts (Thú Hoang coming to the stage: game/wild-beast):
   * `fn()` → { what: 'live', icon, text, run() } or null. `poke()` redraws the line (a countdown ticks).
   */
  addLive(fn) { lives.push(fn); },
  live() { for (const f of lives) { const r = f(); if (r) return r; } return null; },
  poke() { tell('state', state); },
  /** What can be done at once at home besides the tasks (./smart.js): the jar full, an egg ready, a star, coins enough for the pen's upgrade. */
  smart() {
    if (!state || state.intro) return [];
    const coins = (Profile.state && Profile.state.coins) || 0, species = gameData.spirits.species;
    return smartRows(Hooks.call('pen.cue', null), state.goals, coins, id => (species[id] && species[id].name) || id);
  },
  /**
   * The one thing the line says: in Sở Thú its own tasks. At home, in this order: a plug-in's moment that is on now (Thú Hoang
   * fighting), what can be claimed, a task not done, a plug-in's moment coming (Thú Hoang soon), the smart rows (./smart.js), the trick card
   * to earn, a task of the week, last of all "Đi săn". null = all done (in Sở Thú: nothing of its own to do).
   * While I wait in a lobby (./lobby.js) that wait comes before all of these (`shown()`), they wait in the chip.
   */
  now() { return this.shown().main; },
  /** The line's row and the chip at its end: a lobby wait first while I wait, the row it displaces in the chip (a tap swaps them). */
  shown() {
    const lobby = Lobby.row(), raw = this.rawNow();
    if (!lobby) return { main: raw, chip: null };
    return lobbyLine(lobby, raw && raw.what === 'smart' && raw.go === 'hunt' ? null : raw, Lobby.peeking); // ("Đi săn thôi!" is not worth a chip)
  },
  rawNow() {
    const live = this.live();
    if (inZoo()) return live || this.ready()[0] || firstDoable(this.zoo()) || null;
    if (live && live.urgent) return live;
    return this.ready()[0] || firstDoable(this.tasks()) || live || firstDoable(this.smart()) || this.trick() || this.week().find(r => !r.claimed) || huntRow();
  },
  /** The panel's tabs that are there now (in Sở Thú: its own, while it has any). */
  tabs() {
    if (!state || state.intro) return [];
    if (inZoo()) return this.zoo().length ? ['zoo'] : [];
    return ['today', ...(state.week ? ['week'] : []), ...(state.rank ? ['rank'] : [])];
  },
};
