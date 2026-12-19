/** The duel's juice: the squash and hold numbers, their curves, the replay's last blow, the cards' squash, the egg's stretch, the skill hit frames. */
import fs from 'fs';
import path from 'path';
import gameData from '@shared/game-data';
import { Clock } from '../game/duel/clock.js';
import { JUICE, springBack, holdMs, replayBlow, mocAir, squashCard } from '../game/duel/juice.js';
import { hatchStretchPose, HATCH_STRETCH, HATCH_SOUND } from '../game/spirit-fx/spirit-fx-rules.js';
import { PLAN, HIT, skillSound, ELEMENTS } from '../game/skill-fx/skill-fx-rules.js';

const sound = fs.readFileSync(path.join(__dirname, '../audio/sound.js'), 'utf8') + fs.readFileSync(path.join(__dirname, '../game/duel/sounds.js'), 'utf8');
const hasSound = name => new RegExp(`^\\s*(${name}:|Sound\\.define\\('${name}')`, 'm').test(sound);
const S = gameData.duel.show;

test('a hit presses the beast flat and wide, and it springs back past 1 and settles', () => {
  expect(springBack(JUICE.hit.sy, 0)).toBeCloseTo(JUICE.hit.sy, 6);
  expect(springBack(JUICE.hit.sy, 1)).toBe(1);
  let over = false;
  for (let k = 0; k <= 1; k += 0.02) { const v = springBack(JUICE.hit.sy, k); if (v > 1.01) over = true; expect(v).toBeGreaterThan(0.5); expect(v).toBeLessThan(1.3); }
  expect(over).toBe(true); // the bounce
  expect(JUICE.hit.sy).toBeLessThan(JUICE.wind.sy);
  expect(JUICE.hit.sx).toBeGreaterThan(JUICE.wind.sx);
});

test('an ordinary hit only just holds (the tiers are duelFeel.stop), a replay\'s last blow twice that, a counter its own stop', () => {
  const hit = gameData.duelFeel.stop.hit;
  expect(hit).toBeLessThan(gameData.duelFeel.stop.skill);
  expect(holdMs(S, {})).toBe(hit);
  expect(holdMs(S, { rate: 2 })).toBe(hit / 2);
  expect(holdMs(S, { final: true })).toBe(hit * JUICE.replay.stopMul);
  expect(holdMs(S, { first: true, final: true, rate: 2 })).toBe(S.counterStop);
});

test('the pace estimate of a plain blow covers its parts (wind, lunge, stop, back)', () => {
  expect(S.caps.blow).toBeGreaterThanOrEqual(S.wind + S.lunge + S.stop + S.back * 1.15 + S.gap); // (shared/duel/acts.ts checkCaps)
  expect(S.wind).toBeGreaterThanOrEqual(150);
  expect(S.lunge).toBeGreaterThanOrEqual(130);
});

test('a replay rushes every blow but the last', () => {
  const flags = [0, 1, 2, 3].map(i => replayBlow(i, 4, { speed: 1 }).final);
  expect(flags).toEqual([false, false, false, true]);
  expect(replayBlow(3, 4, null).final).toBe(false); // an ordinary fight: no blow is special
  expect(replayBlow(0, 1, {}).final).toBe(true);
  expect(gameData.duel.replay.ms).toBeGreaterThanOrEqual(3800);
});

test('the root gag is stretched in the air only and lands flat', () => {
  expect(mocAir(0).sy).toBeCloseTo(1, 6);
  expect(mocAir(JUICE.moc.airShare / 2).sy).toBeCloseTo(JUICE.moc.airSy, 6);
  expect(mocAir(JUICE.moc.airShare / 2).sx).toBeLessThan(1);
  expect(mocAir(0.9).sy).toBe(1);
  expect(JUICE.moc.landSy).toBeLessThan(1);
  expect(JUICE.moc.landSx).toBeGreaterThan(1);
});

test('a card is pressed and springs back to exactly 0 on the show clock', async () => {
  const clock = new Clock(), card = { p: {} };
  let peak = 0;
  const done = squashCard(clock, card, 0.2, 80, 120);
  for (let i = 0; i < 40; i++) { clock.update(0.01); await Promise.resolve(); peak = Math.max(peak, card.p.sq || 0); }
  await done;
  expect(peak).toBeCloseTo(0.2, 1);
  expect(card.p.sq).toBeCloseTo(0, 9);
});

test('the wow card kicks harder the rarer it is, and has a colour set for each', () => {
  const order = ['caught', 'star2', 'star3', 'boss', 'legend'].map(id => JUICE.wow.kick[id]);
  expect(order).toEqual([...order].sort((a, b) => a - b));
  for (const id of Object.keys(gameData.duel.wow.ms)) { expect(JUICE.wow.kick[id]).toBeGreaterThan(0); expect(JUICE.wow.colors[id].length).toBeGreaterThan(0); }
  expect(JUICE.wow.burst.count).toBe(14);
  expect(JUICE.wow.outMs).toBe(240);
});

test('the egg stretches tall and thin for a breath, then it bursts with its element\'s sound', () => {
  expect(hatchStretchPose(0)).toMatchObject({ sx: 1, sy: 1, done: false });
  const end = hatchStretchPose(HATCH_STRETCH.sec);
  expect(end.done).toBe(true);
  expect(end.sy).toBeCloseTo(HATCH_STRETCH.sy, 6);
  expect(end.sx).toBeCloseTo(HATCH_STRETCH.sx, 6);
  for (const el of ['hoa', 'kim', 'thuy', 'moc', 'tho']) expect(hasSound(HATCH_SOUND[el])).toBe(true);
  expect(new Set(Object.values(HATCH_SOUND)).size).toBe(5); // one sound each, not a shared poof
});

test('the sounds the juice plays exist', () => {
  for (const n of [JUICE.perk.sound, JUICE.combo.heal.sound, 'duel_hit', 'thud']) expect([n, hasSound(n)]).toEqual([n, true]);
  for (const el of ELEMENTS) for (const ph of ['cast', 'impact']) expect([skillSound(el, ph), hasSound(skillSound(el, ph))]).toEqual([skillSound(el, ph), true]);
  expect(skillSound('gio', 'impact')).toBe('skill_wind_impact');
});

test('earth spikes and vines hit when their picture has risen; the bolt hits with its first flash', () => {
  expect(PLAN.strike.tho.hit).toBe(HIT.spikes);
  expect(PLAN.strike.moc.hit).toBe(HIT.vines);
  expect(PLAN.strike.kim.hit).toBe(HIT.bolt);
  expect(HIT.spikes).toBeGreaterThanOrEqual(0.16 * 1.2 - 0.01); // world3d.js spike: riseHold up 0.16 of life 1.2
  expect(HIT.vines).toBeGreaterThanOrEqual(0.28);
  expect(HIT.bolt).toBeLessThan(0.1);
});

test('each element has its own film in the flash, no longer one shared pair', () => {
  const second = ELEMENTS.map(el => PLAN.flash[el].films[1].id);
  expect(second).not.toContain('collect-burst');
  expect(new Set(second).size).toBeGreaterThanOrEqual(5);
});
