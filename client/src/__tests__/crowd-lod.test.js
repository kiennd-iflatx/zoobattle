jest.mock('../game/settings.js', () => ({ Settings: { get: () => 'medium', on: () => () => {} } }));
jest.mock('../game/conceal.js', () => ({ refreshConcealed: () => {} }));
jest.mock('../game/crowd-impostor.js', () => ({ impostorReady: () => true, showImpostor: () => {}, resetImpostors: () => {} }));
jest.mock('../game/animal-batch.js', () => ({ animalBatchOn: () => true }));
jest.mock('../game/crowd-instanced.js', () => ({ canInst: () => true, instReady: () => true, showInst: () => {}, instTick: () => {}, resetInst: () => {} }));
import { crowdTiers, CROWD } from '../game/crowd-lod.js';

describe('crowd tiers', () => {
  const lim = { full: 2, shown: 4, keepM: 10 };
  it('the nearest in full, then plain, the farthest hidden past keepM', () => {
    const list = [50, 5, 20, 60, 1, 30, 8].map((d, i) => ({ id: i, d }));
    const t = crowdTiers(list, lim);
    expect(t.get(4)).toBe('full'); expect(t.get(1)).toBe('full');
    expect(t.get(6)).toBe('lite'); expect(t.get(2)).toBe('lite');
    expect(t.get(5)).toBe('hidden'); expect(t.get(0)).toBe('hidden'); expect(t.get(3)).toBe('hidden');
  });
  it('past keepM the next `far` ones are pictures (nearest first), the rest hidden', () => {
    const list = [50, 5, 20, 60, 1, 30, 8].map((d, i) => ({ id: i, d }));
    const t = crowdTiers(list, { ...lim, far: 2 });
    expect(t.get(5)).toBe('far'); expect(t.get(0)).toBe('far'); expect(t.get(3)).toBe('hidden');
    const many = Array.from({ length: 300 }, (_, i) => ({ id: i, d: 1 + i }));
    const n = tier => [...crowdTiers(many, CROWD.medium).values()].filter(v => v === tier).length;
    expect(n('full')).toBe(CROWD.medium.full);
    expect(n('full') + n('lite')).toBe(CROWD.medium.shown);
    expect(n('far')).toBe(Math.min(CROWD.medium.far, 300 - CROWD.medium.shown));
    expect(crowdTiers([{ id: 'k', d: 99, keep: true }, ...many], CROWD.low).get('k')).toBe('full');
  });
  it('a near one is never hidden (within keepM), a kept one never hidden and first served', () => {
    const list = Array.from({ length: 10 }, (_, i) => ({ id: i, d: 2 + i * 0.5 }));
    list.push({ id: 'friend', d: 90, keep: true });
    const t = crowdTiers(list, lim);
    expect(t.get('friend')).toBe('full');
    expect([...t.values()].filter(v => v === 'hidden')).toHaveLength(0); // all within 10 m
  });
  it('the budgets grow with the quality', () => {
    expect(CROWD.low.full).toBeLessThan(CROWD.medium.full);
    expect(CROWD.medium.shown).toBeLessThan(CROWD.high.shown);
  });
});

import { settledTier, HOLD_MS } from '../game/crowd-lod.js';
describe('a tier holds before it changes (no blinking at the edge)', () => {
  it('keeps the old tier until HOLD_MS went by, then takes the new one', () => {
    expect(settledTier(undefined, 'full', 0, 0)).toBe('full');
    expect(settledTier('full', 'lite', 1000, 1000 + HOLD_MS - 1)).toBe('full');
    expect(settledTier('full', 'lite', 1000, 1000 + HOLD_MS)).toBe('lite');
    expect(settledTier('lite', 'lite', 0, 10)).toBe('lite');
  });
});

describe('the batched tier (crowd-instanced.js)', () => {
  const many = (n, o = {}) => Array.from({ length: n }, (_, i) => ({ id: i, d: 1 + i, inst: true, ...o }));
  const count = (t, tier) => [...t.values()].filter(v => v === tier).length;
  it('takes the lite places first, then reaches past `shown` before any impostor', () => {
    const t = crowdTiers(many(300), CROWD.medium);
    expect(count(t, 'full')).toBe(CROWD.medium.full);
    expect(count(t, 'lite')).toBe(0);
    expect(count(t, 'inst')).toBe(CROWD.medium.inst);
    expect(count(t, 'far')).toBe(Math.min(CROWD.medium.far, 300 - CROWD.medium.full - CROWD.medium.inst));
    // nearest first: the batch ends where the impostors start
    const lastInst = Math.max(...[...t].filter(([, v]) => v === 'inst').map(([id]) => id));
    const firstFar = Math.min(...[...t].filter(([, v]) => v === 'far').map(([id]) => id));
    expect(lastInst).toBeLessThan(firstFar);
  });
  it('off (`inst` 0, ?inst=0) gives exactly the old tiers', () => {
    const list = many(300), off = { ...CROWD.medium, inst: 0 };
    const old = crowdTiers(list.map(({ inst, ...e }) => e), off);
    expect(crowdTiers(list, off)).toEqual(old);
    expect(count(old, 'lite')).toBe(CROWD.medium.shown - CROWD.medium.full);
  });
  it('one that cannot be batched (a rider) stays a model in the lite places, a picture past them', () => {
    const list = many(200);
    list[30].inst = false; list[150].inst = false;
    const t = crowdTiers(list, CROWD.medium);
    expect(t.get(30)).toBe('lite');                 // within `shown` (80)
    expect(t.get(150)).toBe('far');                 // past `shown`: not a model, an impostor
    expect(count(t, 'inst')).toBe(CROWD.medium.inst);
  });
  it('kept and near ones past the batch budget are still models, never pictures', () => {
    const lim = { full: 2, shown: 4, keepM: 10, far: 5, inst: 3 };
    const list = Array.from({ length: 12 }, (_, i) => ({ id: i, d: 1 + i * 0.5, inst: true }));
    const t = crowdTiers(list, lim);
    expect(count(t, 'inst')).toBe(3);
    expect([...t.values()].filter(v => v === 'far' || v === 'hidden')).toHaveLength(0); // all within 10 m
    expect(count(t, 'lite')).toBe(12 - 2 - 3);
  });
  it('the batch caps grow with the quality and stay over `shown − full`', () => {
    expect(CROWD.low.inst).toBeLessThan(CROWD.medium.inst);
    expect(CROWD.medium.inst).toBeLessThan(CROWD.high.inst);
    for (const q of ['low', 'medium', 'high']) expect(CROWD[q].inst).toBeGreaterThanOrEqual(CROWD[q].shown - CROWD[q].full);
  });
});

import { followerPlan, crowdRowFor } from '../game/crowd-lod.js';
describe('followers drawn (companions, Linh Thú teams) with the animal batch', () => {
  const T = 100000;
  const row = (tiers, o = {}) => tiers.map((tier, i) => ({ id: i, tier, pet: true, team: 2, ...o }));
  it('a full player always keeps its companion; past them the nearest up to `pets`, never far or hidden ones', () => {
    const p = followerPlan(row(['full', 'full', 'inst', 'lite', 'inst', 'far', 'hidden']), { spirits: 0, pets: 2 }, T);
    expect([...p.pets]).toEqual([0, 1, 2, 3]);
    expect(p.petsUsed).toBe(2);
    expect([...followerPlan(row(['full', 'inst']), { spirits: 0, pets: 0 }, T).pets]).toEqual([0]); // batch off: as before
  });
  it('teams share `spirits`: only full players, or every player drawn as a person with `teamAll`', () => {
    const list = row(['full', 'inst', 'lite', 'far']);
    expect([...followerPlan(list, { spirits: 10 }, T).teams]).toEqual([0]);
    const all = followerPlan(list, { spirits: 5, teamAll: true }, T);
    expect([...all.teams]).toEqual([0, 1]); // 2 + 2, the next 2 do not fit in the 1 left
    expect(all.spirits).toBe(4);
  });
  it('those already on keep their places; a newcomer waits HOLD_MS after its last change', () => {
    const list = row(['inst', 'inst', 'inst']);
    list[2].petOn = true; list[2].teamOn = true;
    const p = followerPlan(list, { spirits: 2, pets: 1, teamAll: true }, T);
    expect([...p.pets]).toEqual([2]); expect([...p.teams]).toEqual([2]);
    const fresh = row(['inst'], { petAt: T - 100, teamAt: T - 100 });
    const q = followerPlan(fresh, { spirits: 9, pets: 9, teamAll: true }, T);
    expect(q.pets.size).toBe(0); expect(q.teams.size).toBe(0);
  });
  it('the row: the animal batch adds companions and a larger team budget; off gives the old row', () => {
    const on = crowdRowFor(CROWD.medium, true, true), off = crowdRowFor(CROWD.medium, true, false);
    expect(on.pets).toBe(CROWD.medium.pets); expect(on.spirits).toBe(CROWD.medium.spiritsAll); expect(on.teamAll).toBe(true);
    expect(off.pets).toBe(0); expect(off.spirits).toBe(CROWD.medium.spirits); expect(off.teamAll).toBeUndefined();
    expect(crowdRowFor(CROWD.medium, false, true).inst).toBe(0);
    for (const k of ['low', 'medium', 'high']) expect(CROWD[k].spiritsAll).toBeGreaterThanOrEqual(CROWD[k].spirits);
  });
});
