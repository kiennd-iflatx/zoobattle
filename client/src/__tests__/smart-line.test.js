/** The quest line's smart rows (game/homequest/smart.js, state.js now()): jar → egg ready → star → upgrade affordable, after the tasks; "Đi săn" when nothing else. */
jest.mock('../network.js', () => ({ Network: { send() {}, on() {} } }));
import gameData from '@shared/game-data';
import { smartRows } from '../game/homequest/smart.js';
import { Quest } from '../game/homequest/state.js';
import * as Hooks from '../game/feature-hooks.js';
import { PenCue } from '../game/linh-pen/pen-cue.js';

const name = id => id;
const all = { jar: { coins: 36000, full: true }, egg: { ms: 5400000, ready: false, rarity: 'rare' }, up: 500000 };
const goals = { species: { at: 30, have: 28 }, stars: { at: 150, have: 100 }, near: { id: 'panda', need: 1, to: 3, node: 'thao_nguyen.2' } };

describe('smartRows: only what can be done AT ONCE', () => {
  const ready = { jar: { coins: 36000, full: true }, egg: { ms: -1, ready: true, rarity: 'rare' }, up: 500000 };
  test('the order: full jar with its real coins, egg ready, star, coins enough for the upgrade', () => {
    const rows = smartRows(ready, goals, 600000, name);
    expect(rows.map(r => r.icon)).toEqual(['coinChest', 'egg_forest', 'star', 'coin']);
    expect(rows[0].text).toBe('Rương xu đầy: +36K');
    expect(rows[1].text).toBe('Trứng nở được rồi!');
    expect(rows[2].text).toBe('Săn panda → ★3');
    expect(rows[3].text).toBe('Đủ xu nâng chuồng rồi!');
  });
  test('where a tap goes: the pen for the jar, the egg and the upgrade; a map home for the star', () => {
    expect(smartRows(ready, goals, 600000, name).map(r => r.go)).toEqual(['pen', 'pen', 'map', 'pen']);
    expect(smartRows(ready, goals, 0, name)[2].node).toBe('thao_nguyen.2'); // (the star's row opens the map at that home)
    expect(smartRows(ready, { ...goals, near: { id: 'panda', need: 1, to: 3 } }, 0, name).map(r => r.icon)).not.toContain('star'); // (no playable home: nothing said)
  });
  test('nothing that waits is ever said: an egg hatching, coins missing, a collection milestone', () => {
    const rows = smartRows({ jar: { coins: 5000, full: false }, egg: { ms: 5400000, ready: false, rarity: 'rare' }, up: 500000 }, { species: { at: 30, have: 28 }, stars: { at: 150, have: 100 }, near: null }, 160000, name);
    expect(rows).toEqual([]);
    expect(JSON.stringify(smartRows(ready, goals, 0, name))).not.toMatch(/nâng chuồng|Còn|nở sau/);
  });
  test('with nothing to do at once the line says "Đi săn thôi!", last of all', () => {
    Quest.heard({ op: 'state', intro: null, tasks: [{ id: 'win', progress: 1, target: 1, status: 'claimed', coins: 1000 }], week: null, goals: null, gift: { claimable: false, day: 0 } });
    Hooks.define('pen.cue', () => ({ jar: { coins: 0, full: false }, egg: null, up: 0 }));
    expect(Quest.now()).toMatchObject({ what: 'smart', icon: 'paw', go: 'hunt', text: 'Đi săn thôi!' });
  });
});

describe('the line says them after the day\'s tasks', () => {
  const state = (tasks, goalsOf) => ({ op: 'state', intro: null, tasks, week: null, goals: goalsOf, gift: { claimable: false, day: 0 } });
  const done = { id: 'win', progress: 1, target: 1, status: 'claimed', coins: 1000 };
  const open = { id: 'hunt', progress: 0, target: 2, status: 'active', coins: 1000 };
  const cue = { jar: { coins: 36000, full: true }, egg: null, up: 0 };
  beforeEach(() => Hooks.define('pen.cue', () => cue));
  test('an open task comes first, then the jar', () => {
    Quest.heard(state([open], goals));
    expect(Quest.now().what).toBe('task');
    Quest.heard(state([done], goals));
    expect(Quest.now()).toMatchObject({ what: 'smart', icon: 'coinChest' });
  });
  test('Thú Hoang fighting beats all; coming soon waits for the tasks, then beats the smart rows', () => {
    Quest.heard(state([done], goals));
    Quest.addLive(() => (global.__wild ? { what: 'live', text: 'wild', urgent: global.__wild === 'on' } : null));
    global.__wild = 'on';
    Quest.heard(state([open], goals));
    expect(Quest.now().what).toBe('live');
    global.__wild = 'soon';
    expect(Quest.now().what).toBe('task');
    Quest.heard(state([done], goals));
    expect(Quest.now().what).toBe('live');
    global.__wild = null;
    expect(Quest.now().what).toBe('smart');
  });
});

describe('the pen\'s cue', () => {
  const at = Date.now();
  test('the jar is counted on from the moment it was told, never past what is left of the day or its cap', () => {
    PenCue.set({ mine: true, up: 500000, eggs: [], cue: { jar: 1000, cap: 6000, rate: 3600, left: 4000, now: 0 } });
    expect(PenCue.get(at).jar).toEqual({ coins: 1000, full: false, frac: 1000 / 6000 }); // (frac: how full the 3D jar at the gate is drawn)
    expect(PenCue.get(at + 3600000)).toMatchObject({ jar: { coins: 4000, full: false } }); // (the day's cap: 4000 left)
    expect(PenCue.get(at + 2 * 3600000).jar.full).toBe(true);
  });
  test('an egg shows within linhPen.cue.eggSoonMin of hatching, and is ready past it', () => {
    const min = gameData.linhPen.cue.eggSoonMin;
    PenCue.set({ mine: true, up: 0, eggs: [{ id: 'a', rarity: 'epic', hatchAt: at + (min + 5) * 60000 }, { id: 'b', rarity: 'rare', hatchAt: at + (min * 3) * 60000 }], cue: { jar: 0, cap: 0, rate: 0, left: 0, now: 0 } });
    expect(PenCue.get(at).egg).toBeNull();
    expect(PenCue.get(at + 10 * 60000).egg).toMatchObject({ rarity: 'epic', ready: false });
    expect(PenCue.get(at + (min + 6) * 60000).egg).toMatchObject({ ready: true });
  });
  test('a visitor\'s look says nothing', () => {
    PenCue.set({ mine: false, eggs: [], cue: { jar: 1, cap: 1, rate: 1, left: 1 } });
    expect(PenCue.get()).toBeNull();
  });
});
