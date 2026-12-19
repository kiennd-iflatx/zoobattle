/**
 * Hunger never slows anyone: walking speed comes from the games only (speedFactor, game/games.js).
 * From hunger.warnAt down the player is "peckish": a snack eaten then gives its treat (the server
 * decides; game/buffs.js shows it with the time left on the server's clock).
 */
import gameData from '@shared/game-data';
import { Hunger } from '../game/hunger.js';
import { Profile } from '../game/profile-state.js';
import { speedFactor } from '../game/games.js';
import { activeBuffs, xpBuff, multText, clockText } from '../game/buffs.js';

const H = gameData.hunger;

describe('hunger', () => {
  afterEach(() => { Profile.set(null); });

  it('never slows the walk, hungry or not', () => {
    Profile.set({ fullness: 0, hungry: true });
    expect(speedFactor([])).toBe(1);
    expect(speedFactor([{ speedMult: () => 1.3 }])).toBe(1.3);
    expect(speedFactor([{ speedMult: () => 0.85 }, {}])).toBe(0.85);
  });

  it('is peckish from warnAt down, not above', () => {
    Profile.set(null);
    expect(Hunger.peckish).toBe(false);
    Profile.set({ fullness: H.warnAt + 1, hungry: false });
    expect(Hunger.peckish).toBe(false);
    Profile.set({ fullness: H.warnAt, hungry: false });
    expect(Hunger.peckish).toBe(true);
    Profile.set({ fullness: 0, hungry: true });
    expect(Hunger.peckish).toBe(true);
  });

  it('every snack has a treat for eating it hungry, and the treat is a known XP buff', () => {
    for (const [id, s] of Object.entries(gameData.snacks.items)) {
      const b = s.grants && gameData.rewards.buffs[s.grants.buff];
      expect([id, !!b, b && b.affect, s.grants && s.grants.sec > 0]).toEqual([id, true, 'xp', true]);
    }
  });
});

describe('buffs', () => {
  afterEach(() => { Profile.set(null); });

  it('lists the active ones, the one ending last first, and finds the XP one', () => {
    const now = Date.now();
    Profile.set({ buffs: {
      fed: { until: now + 120000, name: 'No căng', icon: '🌭', affect: 'xp', mult: 2 },
      luck: { until: now + 300000, name: 'Phúc lành', icon: '🧧', affect: 'coins', mult: 1.2 },
      old: { until: now - 1000, name: 'x', icon: 'x', affect: 'xp', mult: 3 },
    } });
    expect(activeBuffs().map(b => b.kind)).toEqual(['luck', 'fed']);
    expect(xpBuff()).toMatchObject({ kind: 'fed', mult: 2 });
    expect(multText(2)).toBe('×2');
    expect(multText(1.5)).toBe('×1,5');
    expect(clockText(245)).toBe('4:05');
  });
});
