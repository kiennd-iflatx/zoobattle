import { MSG, packAgent, unpackAgent, reportAge } from '../protocol';

describe('protocol', () => {
  it('message names are strings with a namespace', () => {
    for (const [k, v] of Object.entries(MSG)) expect([k, typeof v === 'string' && v.length > 0]).toEqual([k, true]);
  });

  it('snapshot agents pack to JSON-safe arrays and come back unchanged', () => {
    const agents = [
      { id: 7, type: 'player', x: -12.341, z: 33.2, heading: 1.5708, state: 'walk', vel: 1.7 },
      { id: 8, type: 'npc', x: 0, z: 0, heading: 0, state: 'stand', vel: 0 },
      { id: 9, type: 'player', x: 1, z: 2, heading: -3.1, state: 'sit', vel: 0, act: 'wave', posture: 'sit_ground', carry: 'ice_cream', link: { role: 'follow', with: 7, kind: 'hold_hand' } },
      { id: 10, type: 'odd', x: 1, z: 1 },
    ];
    for (const a of agents) {
      const p = packAgent(a);
      expect(JSON.parse(JSON.stringify(p))).toEqual(p);
      const back = unpackAgent(p);
      expect(back).toMatchObject({ id: a.id, type: a.type, state: a.state || 'stand', vel: a.vel || 0 });
      expect(back.x).toBeCloseTo(a.x, 2);
      expect(back.z).toBeCloseTo(a.z, 2);
      expect(back.h).toBeCloseTo(a.heading || 0, 2);
      for (const k of ['act', 'posture', 'carry', 'link'] as const) expect(back[k]).toEqual((a as Record<string, unknown>)[k]);
    }
  });

  it('a player still at its reported spot carries the age of that report', () => {
    const ms = 1_000_000;
    const walker = { id: 7, type: 'player', x: 3.5, z: -2, heading: 0, state: 'walk', vel: 1.5, _repX: 3.5, _repZ: -2, _repAt: ms - 63 };
    const dressed = { ...walker, act: 'wave' };
    const moved = { ...walker, x: 4 }; // the server moved it since (a dash, a teleport): this tick's own spot
    const npc = { id: 8, type: 'npc', x: 3.5, z: -2, _repX: 3.5, _repZ: -2, _repAt: ms - 63 };
    for (const [a, age] of [[walker, 63], [dressed, 63], [moved, 0], [npc, 0]] as const) {
      const back = unpackAgent(packAgent(a, ms));
      expect(back.age || 0).toBe(age);
      expect(reportAge(a, ms)).toBe(age);
      expect(back.act).toEqual((a as Record<string, unknown>).act);
    }
    // An old client reads the 8th entry as extras: 0 when there are none
    expect(packAgent(walker, ms)[7]).toBe(0);
  });
});
