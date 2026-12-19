import { pickAction, chooseAction, resetPick, HYST_M, tierOf } from '../game/action-pick.js';

// Candidates as player.js context() builds them (the metadata of each feature: collect near+mounted, ride near / self, gates bias 3…)
const collect = d => ({ id: 'action:collect', label: 'Nhặt', dist: d, priority: 12, mounted: true });
const pat = d => ({ id: 'action:pet_animal', label: 'Vuốt ve', dist: d, priority: 11 });
const person = d => ({ id: 'action:player_menu', label: 'Người', dist: d, priority: 12.5, mounted: true });
const ride = d => ({ id: 'action:ride_linh', label: 'Cưỡi', dist: d, priority: 12.5, mounted: true });
const off = () => ({ id: 'action:ride_linh', label: 'Xuống', dist: 0, self: true, priority: 12.5, mounted: true });
const eat = () => ({ id: 'action:eat', label: 'Ăn', dist: 1, priority: 10 });
const gate = d => ({ id: 'point:plaza_gate', label: 'Sở Thú', dist: d, bias: 3, mounted: true });
const point = (k, d) => ({ id: 'point:' + k, label: k, dist: d });
const seat = d => ({ id: 'seat', label: 'Ngồi', dist: d });
const standUp = () => ({ id: 'self:standUp', label: 'Đứng dậy', dist: 0, self: true, priority: -1 });
const id = c => (c ? c.id : null);
const pick = (...c) => id(pickAction(c.filter(Boolean)));

describe('the action button: one rule', () => {
  test('tiers: urgent, then the nearest thing, then a state action', () => {
    expect(tierOf({ urgent: true })).toBe(0);
    expect(tierOf({ dist: 1 })).toBe(1);
    expect(tierOf({ self: true })).toBe(2);
    expect(pick(point('shop', 0.2), { id: 'action:catch', urgent: true, dist: 9 })).toBe('action:catch');
    expect(pick()).toBe(null);
  });

  test('riding next to a pick-up: Space picks it up (it does not get off)', () => {
    expect(pick(off(), collect(2.5))).toBe('action:collect');
  });
  test('riding next to an enclosure animal or a stall: that, not Xuống', () => {
    expect(pick(off(), pat(2.4))).toBe('action:pet_animal');
    expect(pick(off(), point('zoo_shop', 2.9))).toBe('point:zoo_shop');
  });
  test('riding with nothing in reach: Space is Xuống', () => {
    expect(pick(off())).toBe('action:ride_linh');
    expect(pickAction([off()]).label).toBe('Xuống');
  });
  test('riding next to my other Linh Thú: Xuống (no mount to switch to while riding; ride shows only on foot)', () => {
    expect(pickAction([off()]).self).toBe(true);
  });
  test('walking next to my rideable Linh Thú: Cưỡi, the pat is not on Space (the beast point is off for a rider)', () => {
    expect(pick(ride(1.2))).toBe('action:ride_linh');
    expect(pick(ride(1.2), point('crop', 2.0))).toBe('action:ride_linh');
  });
  test('the nearest of two things wins whatever its kind', () => {
    expect(pick(collect(1.0), pat(2.0))).toBe('action:collect');
    expect(pick(collect(2.5), pat(1.2))).toBe('action:pet_animal');
    expect(pick(ride(0.8), seat(1.9))).toBe('action:ride_linh');
    expect(pick(seat(0.6), ride(1.6))).toBe('seat'); // the swing beats a Linh Thú further off
  });
  test('a zoo animal plus a pick-up: the nearer; at an exact tie the higher priority (pick-up), never list order', () => {
    expect(pick(pat(2), collect(2))).toBe('action:collect');
    expect(pick(collect(2), pat(2))).toBe('action:collect');
  });
  test('the pen gate and a Linh Thú: the nearer; a gate (yields) counts 3 m further', () => {
    expect(pick(point('linh_pen', 1.0), ride(1.8))).toBe('point:linh_pen');
    expect(pick(gate(0.5), ride(2.4))).toBe('action:ride_linh');
    expect(pick(gate(0.5), pat(3.8))).toBe('point:plaza_gate'); // the gate counts 3.5 m: it wins only over what is further
  });
  test('a person plus an animal: the nearer', () => {
    expect(pick(person(1.5), pat(2.3))).toBe('action:player_menu');
    expect(pick(person(2.8), pat(1.0))).toBe('action:pet_animal');
  });
  test('carrying food next to an enclosure: the food in hand (1 m) beats an animal further off, loses to one at her feet', () => {
    expect(pick(eat(), pat(2.2))).toBe('action:eat');
    expect(pick(eat(), pat(0.6))).toBe('action:pet_animal');
  });
  test('sitting: Đứng dậy only when nothing else is offered', () => {
    expect(pick(standUp())).toBe('self:standUp');
    expect(pick(standUp(), eat())).toBe('action:eat');
  });
  test('a state action never beats a thing in reach, and several state actions go by priority', () => {
    expect(pick(off(), standUp())).toBe('action:ride_linh');
    expect(pick(point('drink', 2.1), off())).toBe('point:drink');
  });
  test('the answer does not depend on the order of the list', () => {
    const l = [collect(1.3), pat(1.1), seat(2), point('trash', 1.9), off()];
    for (let i = 0; i < l.length; i++) expect(pick(...l.slice(i), ...l.slice(0, i))).toBe('action:pet_animal');
  });
});

describe('hysteresis', () => {
  test('the one offered last keeps the button unless a rival is nearer by more than HYST_M', () => {
    expect(id(pickAction([collect(1.0), pat(1.0 - HYST_M + 0.05)], 'action:collect'))).toBe('action:collect');
    expect(id(pickAction([collect(1.0), pat(1.0 - HYST_M - 0.05)], 'action:collect'))).toBe('action:pet_animal');
  });
  test('walking back and forth between two targets does not flicker', () => {
    resetPick();
    const seen = [];
    // she walks from the pick-up towards the animal in 0.1 m steps and back: the label changes once each way, never rapidly
    const path = [...Array(21).keys()].map(i => i * 0.1), there = [...path, ...path.slice().reverse()];
    for (const x of there) seen.push(id(chooseAction([collect(0.5 + x), pat(2.5 - x)])));
    const flips = seen.filter((v, i) => i && v !== seen[i - 1]).length;
    expect(flips).toBeLessThanOrEqual(2);
    // the same walk without memory flips at the middle both ways too, but a shuffle around the middle is steady with it
    resetPick();
    const wob = [1.0, 1.1, 0.95, 1.05, 1.0, 0.9, 1.1].map(x => id(chooseAction([collect(x), pat(2.0 - x)])));
    expect(new Set(wob).size).toBe(1);
  });
  test('hysteresis never keeps a thing that is gone, nor lifts a near thing over an urgent or past a lower tier', () => {
    expect(id(pickAction([pat(1)], 'action:collect'))).toBe('action:pet_animal');
    expect(id(pickAction([off(), collect(2)], 'action:ride_linh'))).toBe('action:collect');
    expect(id(pickAction([{ id: 'u', urgent: true, dist: 9 }, collect(0.2)], 'action:collect'))).toBe('u');
  });
});
