/**
 * Client Game Registry (client/src/game/games.js).
 *
 * 1. The registry itself: order, late deps, first-taker hooks, tips, dev handles.
 * 2. Equivalence: before the registry, player.js / app.js / the icons read `app.hide` and
 *    `app.race` by name. The OLD code is copied below verbatim (as functions of hide and race)
 *    and compared, case by case, with what the core does now through the registry, over fake
 *    hide and race controls in every combination the game can be in. Same stand/pose, same
 *    moved() calls, same speed, leash, toast, wading, pushing, Space and focus answers.
 */
import { Games, moveGate, speedFactor, leashOf, busyMessage, joinKind } from '../game/games.js';

/* ── Fake controls with the flags the real ones carry (hide-seek.js, race.js) ── */
function fakeHide(o) {
  const st = { still: !!o.still, moves: 0 };
  return {
    focus: true,
    busyMsg: '🙈 Đang chơi trốn tìm, chơi xong rồi làm nhé',
    frozen: () => !!o.frozen,
    still: () => st.still,
    speedMult: () => o.speed ?? 1,
    act: () => o.act ?? null,
    // like the real one: a disguise drops at once, a transform inside its grace stays
    moved: () => { st.moves++; if (!o.graceHold) st.still = false; },
    _st: st,
  };
}
function fakeRace(o) {
  const st = { skills: 0 };
  return {
    busyMsg: '🏁 Đang đua thú, đua xong rồi làm nhé',
    noPush: true,
    frozen: () => !!o.frozen,
    speedMult: () => o.speed ?? 1,
    skill: () => { st.skills++; },
    wade: () => !!o.wade,
    leash: () => o.leash ?? null,
    _st: st,
  };
}

/* ── The OLD core code, copied from player.js / app.js / icons before the registry ── */
function oldStep(app, len, isPlayer, hunger) {
  const hide = isPlayer ? app.hide : null;
  const race = isPlayer ? app.race : null;
  const a = { state: 'go', act: 'before' };
  if (race && race.frozen()) { a.state = 'stand'; return { a }; }
  if (hide) {
    if (hide.frozen()) { a.state = 'stand'; a.act = hide.act(); return { a }; }
    if (hide.still() && len > 0.3) hide.moved();
    if (hide.still()) { a.state = 'stand'; a.act = hide.act(); return { a }; }
  }
  const spd = (hide && hide.speedMult ? hide.speedMult() : 1) * (race ? race.speedMult() : isPlayer ? hunger : 1);
  const leash = race && race.leash ? race.leash() : null;
  return { a, spd, leash };
}
function oldBusyToast(app) {
  if (app.hide) return '🙈 Đang chơi trốn tìm, chơi xong rồi làm nhé';
  if (app.race) return '🏁 Đang đua thú, đua xong rồi làm nhé';
  return null;
}
const oldWade = app => !!(app.race && app.race.wade && app.race.wade());
const oldNoPush = app => !!app.race;
function oldSpace(app) { if (app.race && app.race.skill) { app.race.skill(); return true; } return false; }
const oldPlaying = app => !!(app.hide || app.race);
const oldFocus = app => !!app.hide;

/* ── The NEW core code (player.js / app.js now) over the registry ── */
const cur = { hide: null, race: null };
Games.define({ id: 'race', order: 20, control: () => cur.race });
Games.define({ id: 'hideSeek', order: 10, control: () => cur.hide });
const NO_GAMES = [];
function newStep(len, isPlayer) {
  const a = { state: 'go', act: 'before' };
  const games = isPlayer ? Games.controls() : NO_GAMES;
  const gate = games.length ? moveGate(games, len) : null;
  if (gate) { a.state = 'stand'; if (gate.act !== undefined) a.act = gate.act; return { a }; }
  const spd = isPlayer ? speedFactor(games) : 1;
  const leash = leashOf(games);
  return { a, spd, leash };
}

/* ── Every state the game can be in ── */
const HIDES = [null];
for (const frozen of [false, true]) for (const still of [false, true]) for (const graceHold of [false, true])
  for (const act of [null, 'hide_count', 'hide_stun', 'hide_transform']) for (const speed of [1, 0.85])
    HIDES.push({ frozen, still, graceHold, act, speed });
const RACES = [null];
for (const frozen of [false, true]) for (const speed of [1, 1.3]) for (const wade of [false, true])
  for (const leash of [null, { x: 1, z: 2, r: 8 }]) RACES.push({ frozen, speed, wade, leash });

const cases = [];
for (const h of HIDES) for (const r of RACES) {
  // The server keeps a player in one game at a time; even so both together are compared, except a
  // frozen race with a hider (race.frozen() is always false: the old code checked it before hide)
  if (h && r && r.frozen) continue;
  for (const len of [0, 0.2, 0.31, 1]) for (const isPlayer of [true, false]) cases.push({ h, r, len, isPlayer });
}

describe('Game Registry: same behaviour as the old app.hide / app.race code', () => {
  it('covers a few thousand states', () => { expect(cases.length).toBeGreaterThan(2000); });

  it('player step: stand, pose, moved() calls, speed and leash', () => {
    for (const c of cases) {
      const oldH = c.h && fakeHide(c.h), oldR = c.r && fakeRace(c.r);
      const newH = c.h && fakeHide(c.h), newR = c.r && fakeRace(c.r);
      const before = oldStep({ hide: oldH, race: oldR }, c.len, c.isPlayer, 1); // hunger no longer slows anyone
      cur.hide = newH; cur.race = newR;
      const after = newStep(c.len, c.isPlayer);
      const tag = JSON.stringify(c);
      expect([tag, after]).toEqual([tag, before]);
      expect([tag, newH ? newH._st.moves : 0]).toEqual([tag, oldH ? oldH._st.moves : 0]);
    }
  });

  it('toast, wading, pushing, Space, playing and focus', () => {
    for (const c of cases) {
      const oldApp = { hide: c.h && fakeHide(c.h), race: c.r && fakeRace(c.r) };
      cur.hide = c.h && fakeHide(c.h); cur.race = c.r && fakeRace(c.r);
      const tag = JSON.stringify(c);
      expect([tag, busyMessage(Games.controls())]).toEqual([tag, oldBusyToast(oldApp)]);
      expect([tag, Games.wade()]).toEqual([tag, oldWade(oldApp)]);
      expect([tag, Games.noPush()]).toEqual([tag, oldNoPush(oldApp)]);
      expect([tag, Games.playing()]).toEqual([tag, oldPlaying(oldApp)]);
      expect([tag, Games.focus()]).toEqual([tag, oldFocus(oldApp)]);
      expect([tag, Games.skill()]).toEqual([tag, oldSpace(oldApp)]);
      expect([tag, cur.race ? cur.race._st.skills : 0]).toEqual([tag, oldApp.race ? oldApp.race._st.skills : 0]);
    }
    cur.hide = null; cur.race = null;
  });
});

describe('Game Registry: hooks', () => {
  it('lists games in order and refuses a missing or repeated id', () => {
    expect(Games.list().map(g => g.id).slice(0, 2)).toEqual(['hideSeek', 'race']);
    expect(() => Games.define({})).toThrow();
    expect(() => Games.define({ id: 'race' })).toThrow();
  });

  it('hands deps to every game, also to one defined later', () => {
    const got = [];
    Games.define({ id: 'depA', order: 50, setDeps: d => got.push(['a', d.tag]) });
    Games.setDeps({ tag: 1 });
    Games.define({ id: 'depB', order: 51, setDeps: d => got.push(['b', d.tag]) });
    expect(got).toEqual([['a', 1], ['b', 1]]);
  });

  it('runs update and reset on every game, in order', () => {
    const log = [];
    Games.define({ id: 'u2', order: 61, update: dt => log.push('u2:' + dt), reset: () => log.push('r2') });
    Games.define({ id: 'u1', order: 60, update: dt => log.push('u1:' + dt), reset: () => log.push('r1') });
    Games.update(0.5); Games.reset();
    expect(log).toEqual(['u1:0.5', 'u2:0.5', 'r1', 'r2']);
  });

  it('gives a tap and a footprint to the first game that takes it', () => {
    const taps = [];
    Games.define({ id: 't1', order: 70, tap: () => { taps.push('t1'); return null; }, footprint: () => null });
    Games.define({ id: 't2', order: 71, tap: () => { taps.push('t2'); return 'pick'; }, footprint: m => (m.mount ? { r: 2 } : null) });
    Games.define({ id: 't3', order: 72, tap: () => { taps.push('t3'); return 'never'; } });
    expect(Games.tap(1, 2)).toBe('pick');
    expect(taps).toEqual(['t1', 't2']);
    expect(Games.footprint({ mount: true })).toEqual({ r: 2 });
    expect(Games.footprint({})).toBeNull();
  });

  it('asks the games where a held player\'s Linh Thú team waits: the first answer, null for a player no game holds', () => {
    Games.define({ id: 'fw1', order: 73, followersWait: () => null });
    Games.define({ id: 'fw2', order: 74, followersWait: m => (m.inRing ? { x: 1, z: 2, h: 0 } : null) });
    Games.define({ id: 'fw3', order: 75, followersWait: () => ({ x: 9, z: 9, h: 0 }) });
    expect(Games.followersWait({ inRing: true })).toEqual({ x: 1, z: 2, h: 0 });
    expect(Games.followersWait({})).toEqual({ x: 9, z: 9, h: 0 }); // fw3 answers for everyone (a test game)

  });

  it('passes agent props to every game', () => {
    const seen = [];
    Games.define({ id: 'p1', order: 80, agentProps: (m, d) => seen.push([m.id, d.disguise]) });
    Games.agentProps({ id: 7 }, { disguise: 'rock' });
    expect(seen).toEqual([[7, 'rock']]);
  });

  it('collects tips, tip buttons and dev handles', () => {
    const when = () => true;
    Games.define({ id: 'tp', order: 90, tips: [{ id: 'tp_go', when }], tipButtons: { 'tp:go': '.tp-go' }, dev: () => ({ tp: 1 }) });
    Games.define({ id: 'tq', order: 91, dev: { tq: 2 } });
    expect(Games.tips().map(t => t.id)).toContain('tp_go');
    expect(Games.tipButton('tp:go')).toBe('.tp-go');
    expect(Games.tipButton('nope')).toBeNull();
    expect(Games.dev()).toMatchObject({ tp: 1, tq: 2 });
  });

  it('hands a room state (MSG.GAME_STATE envelope) to the game with that id only', () => {
    const got = [];
    Games.define({ id: 'st1', order: 95, onState: s => got.push(['st1', s]) });
    Games.define({ id: 'st2', order: 96, onState: s => got.push(['st2', s]) });
    Games.state('st2', { phase: 'invite' });
    Games.state('nope', { phase: 'x' });
    Games.state('st1', null);
    expect(got).toEqual([['st2', { phase: 'invite' }], ['st1', { phase: 'idle' }]]);
  });

  it('touch HUD hooks (primary, status, fitArea): the first active control with an answer decides', () => {
    expect(Games.primary()).toBeNull();
    expect(Games.status()).toBeNull();
    expect(Games.fitArea()).toBeNull();
    let on = null;
    const run = () => {};
    Games.define({ id: 'hud1', order: 97, control: () => on && { primary: () => null, status: () => null, fitArea: () => ({ r: 9 }) } });
    Games.define({ id: 'hud2', order: 98, control: () => on && { primary: () => ({ label: 'Hù!', run }), status: () => ({ tone: 'go', word: 'CHẠY!' }), fitArea: () => ({ r: 4 }) } });
    expect(Games.primary()).toBeNull(); // no round on
    on = true;
    expect(Games.primary()).toEqual({ label: 'Hù!', run });
    expect(Games.status()).toEqual({ tone: 'go', word: 'CHẠY!' });
    expect(Games.fitArea()).toEqual({ r: 9 }); // the first game with one
    on = null;
  });

  it('busyMessage falls back to a plain line for a game without its own', () => {
    expect(busyMessage([])).toBeNull();
    expect(busyMessage([{}])).toBe('Đang chơi trò chơi, chơi xong rồi làm nhé');
  });

  it('moveGate: a still object told about a key walks once it is a person again', () => {
    const h = fakeHide({ still: true });
    expect(moveGate([h], 0.1)).toEqual({ act: null }); // no key: stays an object
    expect(h._st.moves).toBe(0);
    expect(moveGate([h], 1)).toBeNull();               // a key: back to a person, walks
    expect(h._st.moves).toBe(1);
  });
});

describe('joinKind (what a ROOM_JOINED is for the games)', () => {
  test('the first room, the same room again, another room', () => {
    expect(joinKind(false, null, 'room_1')).toBe('first');
    expect(joinKind(true, 'room_7', 'room_7')).toBe('rejoin');
    // a world room before a server restart, the zoo (or a renumbered world room) after it
    expect(joinKind(true, 'room_7', 'room_1')).toBe('switch');
  });
  test('a switch resets every game: a raid the server forgot leaves no clock nor rings behind', () => {
    const st = { me: true, exits: 4 };
    Games.define({ id: 'fake_raid_join', order: 999, control: () => (st.me ? {} : null), reset: () => { st.me = false; st.exits = 0; } });
    expect(Games.playing()).toBe(true);
    if (joinKind(true, 'room_7', 'room_1') === 'switch') Games.reset();
    expect(st).toEqual({ me: false, exits: 0 });
    expect(Games.playing()).toBe(false);
  });
});

describe('Games.resume (MSG.RESUME of a held seat)', () => {
  // The order on the page: ROOM_JOINED runs Games.reset() first, the world is built, then the held RESUME is replayed
  it('a game defined later gets a resume that came before it, once', () => {
    const got = [];
    expect(Games.resume('lazyA', { n: 1 })).toBe(false);
    Games.define({ id: 'lazyA', resume: p => got.push(p) });
    expect(got).toEqual([{ n: 1 }]);
    Games.resume('lazyA', { n: 2 });
    expect(got).toEqual([{ n: 1 }, { n: 2 }]);
  });
  it('the join\'s reset comes BEFORE the replay: a resume replayed after it is kept for a game defined later', () => {
    const got = [];
    Games.reset();                   // ROOM_JOINED handler
    Games.resume('lazyB', { n: 1 }); // the held RESUME, replayed once the world stands
    Games.define({ id: 'lazyB', resume: p => got.push(p) });
    expect(got).toEqual([{ n: 1 }]);
  });
  it('a reset AFTER the resume (the room was left) forgets it: a game defined later is not resumed into another room', () => {
    const got = [];
    Games.resume('lazyC', { n: 1 });
    Games.reset();
    Games.define({ id: 'lazyC', resume: p => got.push(p) });
    expect(got).toEqual([]);
  });
});
