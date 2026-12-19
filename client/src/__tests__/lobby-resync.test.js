/**
 * An open lobby is always joinable (card rule order) and a returning tab checks its socket
 * (net-probe.js): the owner's "lobby shows but I cannot join until F5" reports.
 */
import { lobbyStep, openBlock } from '../ui/games-card-rules.js';
import { probeSocket } from '../net-probe.js';

describe('card rule order', () => {
  const texts = { guestText: 'guest', pauseText: m => `night ${m}`, boothText: 'booth' };
  test('an open lobby is joined whatever the opening rules say', () => {
    for (const phase of ['invite', 'countdown']) expect(lobbyStep(phase, ['locked', 'racing'])).toBe('join');
    // night, a guest and no booth block only the open step
    expect(openBlock({ guest: true, pauseWait: 9, booth: false, ...texts })).toBe('guest');
    expect(openBlock({ pauseWait: 9, booth: false, ...texts })).toBe('night 9');
    expect(openBlock({ pauseWait: 0, booth: false, ...texts })).toBe('booth');
    expect(openBlock({ pauseWait: 0, booth: true, ...texts })).toBeNull();
  });
  test('a running round and no round', () => {
    expect(lobbyStep('racing', ['locked', 'racing'])).toBe('running');
    expect(lobbyStep('idle', ['locked', 'racing'])).toBe('open');
  });
});

describe('returning tab probes its socket', () => {
  const fake = (connected, answer) => {
    const log = [];
    return {
      log, connected,
      connect: () => log.push('connect'), disconnect: () => log.push('disconnect'),
      timeout: () => ({ emit: (ev, _d, cb) => { log.push(ev); answer(cb); } }),
    };
  };
  test('an answer corrects the clock and keeps the socket', () => {
    const s = fake(true, cb => cb(null, { now: 123 }));
    let clock = 0;
    expect(probeSocket(s, { event: 'net:ping', onClock: n => { clock = n; } })).toBe('probing');
    expect(clock).toBe(123);
    expect(s.log).toEqual(['net:ping']);
  });
  test('no answer: the dead socket is dropped and opened again (the room is rejoined by connect)', () => {
    const s = fake(true, cb => cb(new Error('timeout')));
    let dead = 0;
    probeSocket(s, { event: 'net:ping', onDead: () => { dead++; } });
    expect(dead).toBe(1);
    expect(s.log).toEqual(['net:ping', 'disconnect', 'connect']);
  });
  test('between two reconnect tries it connects at once', () => {
    const s = fake(false, () => {});
    expect(probeSocket(s, { event: 'net:ping' })).toBe('reconnecting');
    expect(s.log).toEqual(['connect']);
  });
});
