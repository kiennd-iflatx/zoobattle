import { liveMode, addChat, CHAT_MAX, driftAt, DRIFT, LOOP, stepTarget } from '../game/live-view/rules.js';
import gameData from '@shared/game-data';
import vi from '../../../shared/i18n/vi/live.json';
import en from '../../../shared/i18n/en/live.json';

describe('live view: when it is on', () => {
  test('a resident: on, with the body, in every build', () => {
    expect(liveMode({ resident: true, search: '', devBuild: false })).toEqual({ on: true, body: true });
    expect(liveMode({ resident: true, search: '?body=0', devBuild: false })).toEqual({ on: true, body: false });
  });
  test('?live=1 only in a dev / QA build, never in production for a normal account', () => {
    expect(liveMode({ resident: false, search: '?live=1', devBuild: true })).toEqual({ on: true, body: true });
    expect(liveMode({ resident: false, search: '?live=1&body=0', devBuild: true })).toEqual({ on: true, body: false });
    expect(liveMode({ resident: false, search: '?live=1', devBuild: false })).toEqual({ on: false, body: false });
    expect(liveMode({ resident: false, search: '', devBuild: true })).toEqual({ on: false, body: false });
    expect(liveMode({ resident: false, search: '?live=0', devBuild: true }).on).toBe(false);
    expect(liveMode()).toEqual({ on: false, body: false });
  });
});

describe('live view: chat list', () => {
  test('newest at the bottom, at most CHAT_MAX, blank lines ignored, texts kept as text', () => {
    let list = [];
    for (let i = 0; i < CHAT_MAX + 7; i++) list = addChat(list, { name: 'An', text: `hi ${i}`, id: `m${i}` });
    expect(list).toHaveLength(CHAT_MAX);
    expect(list[list.length - 1]).toEqual({ id: `m${CHAT_MAX + 6}`, name: 'An', text: `hi ${CHAT_MAX + 6}` });
    expect(list[0].id).toBe('m7');
    const same = addChat(list, { name: 'X', text: '   ' });
    expect(same).toBe(list);
    expect(addChat(list, null)).toBe(list);
    const html = addChat([], { name: '<b>', text: '<img src=x onerror=alert(1)>' });
    expect(html[0].text).toBe('<img src=x onerror=alert(1)>'); // (drawn with textContent: shown, never run)
    expect(addChat([], { text: 'no name' })[0]).toMatchObject({ name: '', text: 'no name' });
    const a = addChat([], { text: 'a' }), b = addChat(a, { text: 'b' });
    expect(b[0].id).not.toBe(b[1].id);
  });
});

describe('live view: calm camera and the placeholder loop', () => {
  test('the drift turns slowly and breathes within its band', () => {
    const a = driftAt(0, 1), b = driftAt(10, 1);
    expect(a.yaw).toBe(1);
    expect(b.yaw - a.yaw).toBeCloseTo(10 * DRIFT.turn, 6);
    expect(DRIFT.turn).toBeLessThan(0.1); // (calm: under ~6 degrees a second)
    for (let s = 0; s < 120; s += 3) {
      const c = driftAt(s).closer;
      expect(c).toBeGreaterThanOrEqual(DRIFT.closer - DRIFT.breath - 1e-9);
      expect(c).toBeLessThanOrEqual(DRIFT.closer + DRIFT.breath + 1e-9);
    }
  });
  test('every loop spot is a homestead spot, with an existing act or a seat, and both languages', () => {
    const spots = gameData.homestead.spots;
    for (const s of LOOP) {
      expect(spots[s.spot]).toBeTruthy();
      expect(s.sit || ['home_look', 'home_water'].includes(s.act)).toBeTruthy();
      expect(s.sec).toBeGreaterThan(2);
      for (const k of [s.walk, s.at]) {
        const key = k.replace(/^live\./, '');
        expect(vi[key]).toBeTruthy();
        expect(en[key]).toBeTruthy();
      }
    }
    expect(Object.keys(en).sort()).toEqual(Object.keys(vi).sort());
  });
  test('a step stands at origin + spot (+ its step aside); unknown spot or no origin: null', () => {
    const spots = { porch: { x: 1, z: 2 } };
    expect(stepTarget({ spot: 'porch' }, spots, { x: 10, z: 20 })).toEqual({ x: 11, z: 22 });
    expect(stepTarget({ spot: 'porch', near: [0.5, -1] }, spots, { x: 0, z: 0 })).toEqual({ x: 1.5, z: 1 });
    expect(stepTarget({ spot: 'nowhere' }, spots, { x: 0, z: 0 })).toBeNull();
    expect(stepTarget({ spot: 'porch' }, spots, null)).toBeNull();
  });
});
