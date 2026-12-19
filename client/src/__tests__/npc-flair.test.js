/**
 * What the make-believe people wear (client/src/game/flair/npc-flair.js npcStyle / rollTier): real
 * looks in their own slots, cheap ones common and dear ones rare, VIPs fully dressed with a plate,
 * a league badge and a title a player could have.
 */
jest.mock('../game/flair/flair.js', () => ({ Flair: { has: () => true }, wearFlair: jest.fn(), dropFlair: jest.fn() }));
jest.mock('../game/state.js', () => ({ getWorld: () => null, getEngine: () => null }));
jest.mock('../game/settings.js', () => ({ Settings: { get: () => 'high' } }));
jest.mock('../game/outfits.js', () => ({ applyOutfit: jest.fn() }));
jest.mock('../game/config.js', () => ({ NAME_POOLS: { kid: ['Bin'], male: ['Minh'], female: ['Lan'] } }));

const gameData = require('../../../shared/game-data');
const { npcStyle, rollTier } = require('../game/flair/npc-flair.js');

const ITEMS = gameData.flair.items;
const cost = id => ITEMS[id].price || (ITEMS[id].unlock ? 2500000 : 300000);
function seeded(seed) { // mulberry32
  return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

describe('npc looks', () => {
  it('about half of the people wear something, a few are VIPs; fewer at low quality', () => {
    const rng = seeded(1), n = 4000, count = { vip: 0, fancy: 0, light: 0, none: 0 };
    for (let i = 0; i < n; i++) count[rollTier(rng) || 'none']++;
    expect(count.vip / n).toBeGreaterThan(0.04); expect(count.vip / n).toBeLessThan(0.1);
    expect(1 - count.none / n).toBeGreaterThan(0.45); expect(1 - count.none / n).toBeLessThan(0.7);
    let lowWear = 0; for (let i = 0; i < n; i++) if (rollTier(rng, true)) lowWear++;
    expect(lowWear).toBeLessThan(n - count.none);
  });

  it('every look is a real one, worn in its own slot', () => {
    const rng = seeded(2);
    for (let i = 0; i < 500; i++) {
      for (const tier of ['vip', 'fancy', 'light', null]) {
        const st = npcStyle(rng, tier);
        for (const [slot, id] of Object.entries(st.worn)) { expect(ITEMS[id]).toBeTruthy(); expect(ITEMS[id].slot).toBe(slot); }
        for (const [slot, id] of Object.entries(st.outfit)) { expect(gameData.items[id].slot).toBe(slot); expect(gameData.items[id].wear).toBeFalsy(); }
        if (tier === 'light') for (const id of Object.values(st.worn)) expect(cost(id)).toBeLessThanOrEqual(900000);
      }
    }
  });

  it('a VIP: two or three looks, a fancy plate, a top league badge, a "Bạn thân của …" title', () => {
    const rng = seeded(3), top = gameData.league.tiers.slice(3).map(t => t.badge);
    for (let i = 0; i < 200; i++) {
      const st = npcStyle(rng, 'vip');
      const looks = Object.keys(st.worn).filter(s => s !== 'plate');
      expect(looks.length).toBeGreaterThanOrEqual(2);
      expect(cost(st.worn.plate)).toBeGreaterThanOrEqual(800);
      expect(top).toContain(st.badge);
      expect(st.title).toMatch(/^Bạn thân của /);
      expect(st.vip).toBe(true);
    }
  });

  it('dear looks are rare on ordinary people and common on VIPs', () => {
    const rng = seeded(4), share = (tier) => {
      let dear = 0, all = 0;
      for (let i = 0; i < 2000; i++) for (const [s, id] of Object.entries(npcStyle(rng, tier).worn)) if (s !== 'plate') { all++; if (cost(id) >= 2500000) dear++; }
      return dear / all;
    };
    expect(share('fancy')).toBeLessThan(0.25);
    expect(share('vip')).toBeGreaterThan(0.45);
  });
});
