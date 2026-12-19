/**
 * The comic acts of the tricks that are earned: under a second each. What flashes, rings and sounds is a score in data
 * (game-data duel.trickActs, played by act.js over two places of the table: `me` where it comes from, `foe` where it lands;
 * its `hit` is when it works); the prop itself is moved here, on the same clock. fight.js calls them (TRAPS, BAITS).
 *   a trap's:  (show, { ev, beast, from, to }) the hunter's beast is out of its card already
 *   a bait's:  (show, { ev, at, obj }) obj: the card it is used on
 */
import gameData from '@shared/game-data';
import { Act } from './act.js';
import { place } from './combo-act.js';
import { prop } from './props.js';
import { E } from './clock.js';
import { t } from '../../i18n.js';

const TAU = Math.PI * 2;
const lerp = (a, b, k) => a + (b - a) * k;
/** How far through `at`..`to` (ms) the time is, 0..1. */
const part = (ms, at, to) => Math.max(0, Math.min(1, (ms - at) / (to - at)));

/** A trick's score over two places, `tick(ms)` every frame; `hit`: what it does is seen. */
async function play(show, id, from, to, tick, hit) {
  const score = gameData.duel.trickActs[id];
  let done = false;
  const land = () => { if (!done) { done = true; hit(); } };
  const act = new Act(show, score, { me: place(from), foe: place(to) }, { hit: land });
  await Promise.all([act.play(), show.clock.run(score.ms, k => tick(k * score.ms), E.line)]);
  land();
}
/** A word or a number over a place. */
function pop(show, at, text, cls, high = 0.8) { const s = show.stage.toScreen(at.x, high, at.z); show.hud.pop(s.x, s.y, text, cls); }
/** How a thing leans back, to be seen from the front by a camera looking down. */
const lean = (show, k = 0.75) => -show.stage.views.board.pitch * k;
/** The ground under a player's plate. */
function under(show, side) { const p = show.hud.plateAt(side); return show.stage.groundAt('board', p.x, p.y); }

export const TRAP_ACTS = {
  /** It pounces on a teddy, flat on its face in the stuffing. */
  async plush(show, c) {
    const { scene } = show.stage, m = c.beast.m, toy = prop('plush', scene), { from, to } = c, x = lerp(from.x, to.x, 0.86), z = lerp(from.z, to.z, 0.86);
    toy.position.set(to.x, 0.08, to.z); toy.scale.setScalar(0.01);
    await play(show, 'plush', from, to, ms => {
      const up = E.back(part(ms, 0, 180)), flat = part(ms, 400, 440), leap = E.both(part(ms, 170, 400)), sit = part(ms, 400, 860);
      toy.scale.set(1.25 * up * (1 + flat * 0.5), Math.max(0.01, 1.25 * up * (1 - flat * 0.9)), 1.25 * up * (1 + flat * 0.5)); toy.rotation.set(lean(show), 0, Math.sin(ms / 60) * 0.12);
      m.x = lerp(from.x, x, leap); m.z = lerp(from.z, z, leap); m.y = E.hop(leap) * 0.9;
      m.tilt = leap < 1 ? -0.4 * leap : -0.4 * (1 - sit); m.sy = leap < 1 ? 1 : lerp(0.6, 1, E.spring(sit)); m.sx = 2 - m.sy; m.roll = leap < 1 ? 0 : Math.sin(sit * 34) * 0.12 * (1 - sit);
    }, () => {
      pop(show, to, t('duel.fakeOut'), 'skill', 1.1);
      for (let i = 0; i < 2; i++) show.fx.puffs(to.x, to.z, { count: 14, base: 0.25, spread: 1.3, color: 0xfffaf0, rise: 1.5, dur: 0.9 });
      show.fx.sparks(to.x, 0.4, to.z, { count: 12, color: 0xfff3dc, speed: 2.4, up: 3 });
      hurt(show, c);
    });
    toy.free();
  },
  /** It springs at the mirror and meets itself. */
  async mirror(show, c) {
    const m = c.beast.m, glass = prop('mirror', show.stage.scene), { from, to } = c, d = Math.hypot(to.x - from.x, to.z - from.z) || 1, dx = (to.x - from.x) / d, dz = (to.z - from.z) / d, far = Math.max(0.5, 1 - 0.75 / d);
    await play(show, 'mirror', from, to, ms => {
      const up = E.back(part(ms, 0, 200)), go = E.in(part(ms, 230, 400)), back = E.out(part(ms, 410, 720)), end = part(ms, 720, 880);
      glass.position.set(to.x, lerp(-1.4, 0.1, up) + (ms > 400 ? Math.sin(ms / 14) * 0.03 * (1 - back) : 0), to.z); glass.scale.setScalar(Math.max(0.01, 0.9 * (1 - E.in(end)))); glass.rotation.set(lean(show), 0, ms > 400 ? Math.sin(ms / 30) * 0.1 * (1 - back) : 0);
      const k = go * far * (1 - back);
      m.x = lerp(from.x, to.x, k) - dx * E.hop(back) * 0.5; m.z = lerp(from.z, to.z, k) - dz * E.hop(back) * 0.5; m.y = E.hop(go) * 0.35 + E.hop(back) * 0.8;
      m.tilt = back ? 0.6 * (1 - back) : -0.5 * go; m.spin = back * TAU;
    }, () => { pop(show, to, t('duel.mirrored'), 'skill', 1.2); hurt(show, c); });
    glass.free();
  },
};
/** What the hunter loses: the number (a pot on its head: none). */
function hurt(show, c) {
  const f = c.ev.fx.find(x => x.op === 'hurt' || x.op === 'reflect'), at = { x: c.beast.m.x, z: c.beast.m.z };
  c.told = true;
  if (f && f.shield) show.clang(at, c.hunter); else if (f) pop(show, at, `-${f.was - f.hp}`, 'counter', 0.7);
  c.beast.paint('white');
  show.clock.wait(90).then(() => { if (!c.beast.gone) c.beast.paint(null); });
}

export const BAIT_ACTS = {
  /** Whirling across the table: a slap. */
  async slipper(show, b) {
    const { at, obj, ev } = b, shoe = prop('slipper', show.stage.scene), from = under(show, ev.side), way = from.x < at.x ? 1 : -1;
    await play(show, 'slipper', from, { ...at, obj }, ms => {
      const k = part(ms, 0, 380), stuck = part(ms, 380, 600), off = E.in(part(ms, 600, 820));
      shoe.position.set(lerp(from.x, at.x, k) + way * off * 0.7, lerp(0.5, 0.2, k) + E.hop(k) * 1.3 + E.hop(off) * 0.3, lerp(from.z, at.z, k) + off * 0.5);
      shoe.rotation.set(0.25 * (1 - k), k * TAU * 2.5 + way * off * 2, stuck ? 0 : 0.3); shoe.scale.set(1.5, 1.5 * (stuck && stuck < 1 ? 1 - 0.6 * (1 - E.spring(stuck)) : 1), 1.5).multiplyScalar(Math.max(0.01, 1 - off));
    }, () => {
      const f = ev.fx.find(x => x.op === 'hurt');
      pop(show, at, t('duel.crash'), 'skill', 0.9);
      if (!f || !obj) return;
      if (obj.known) obj.set({ ...obj.card, hpNow: f.hp });
      show.clock.wait(120).then(() => pop(show, at, `-${f.was - f.hp}`, 'counter', 0.2));
    });
    shoe.free();
  },
  /** A masked fox out of the smoke, with the eggs from one counter to the other. */
  async eggthief(show, b) {
    const { ev } = b, { hud, fx } = show, f = ev.fx.find(x => x.op === 'steal') || { n: 0 }, from = under(show, 1 - ev.side), to = under(show, ev.side), fox = prop('thief', show.stage.scene);
    const a = { x: from.x * 0.55, z: from.z * 0.8 }, z = { x: to.x * 0.55, z: show.table.slot(ev.side, 0).z };
    let dust = 0;
    await play(show, 'eggthief', a, z, ms => {
      const k = E.both(part(ms, 160, 700)), x = lerp(a.x, z.x, k) + Math.sin(k * Math.PI) * 1.1, Z = lerp(a.z, z.z, k), size = E.back(part(ms, 40, 160)) * (1 - E.in(part(ms, 720, 820)));
      fox.rotation.x = lean(show, 0.6); fox.rotation.y = Math.atan2(-(z.z - a.z), (z.x - a.x) + Math.cos(k * Math.PI) * 2);
      fox.position.set(x, 0.1 + Math.abs(Math.sin(k * 16)) * 0.22, Z); fox.rotation.z = Math.sin(k * 32) * 0.1; fox.scale.setScalar(Math.max(0.01, 1.25 * size));
      if (k > dust && k < 1) { dust += 0.2; fx.puffs(x, Z, { count: 3, spread: 0.5, base: 0.05 }); }
    }, () => { hud.eggs(1 - ev.side, f.foe ?? 0); pop(show, { x: a.x, z: show.table.slot(1 - ev.side, 0).z }, t('duel.sneak'), 'skill', 0.4); });
    fox.free();
    const p = show.stage.toScreen(z.x, 0.3, z.z, {});
    for (let i = 0; i < f.n; i++) hud.flyEgg(p.x + i * 14, p.y, ev.side, 320 / show.speed);
    show.clock.wait(300).then(() => hud.eggs(ev.side, f.now));
  },
  /** Down onto its head. It stays there as a hat. */
  async ricecooker(show, b) {
    const { at, obj } = b, pot = prop('ricecooker', show.stage.scene);
    await play(show, 'ricecooker', at, { ...at, obj }, ms => {
      const fall = E.in(part(ms, 0, 280)), jump = part(ms, 280, 500), to = E.both(part(ms, 480, 700)), hat = obj.hatSpot();
      pot.position.set(lerp(at.x, hat.x, to), lerp(2.4, 0.1, fall) + E.hop(jump) * 0.35 * (1 - to), lerp(at.z, hat.z, to));
      pot.scale.setScalar(lerp(1.3, hat.s, to)); pot.scale.y *= jump > 0 && jump < 1 ? 1 - 0.3 * (1 - E.spring(jump)) : 1; pot.rotation.set(lean(show), 0, Math.sin(jump * 22) * 0.25 * (1 - jump));
    }, () => pop(show, at, t('duel.clang'), 'skill', 0.9));
    pot.free();
    show.helmet(obj);
  },
  /** A hat over it, a poof, stars: the card is in its owner's hand again. */
  async magichat(show, b) {
    const { at, obj, ev } = b, hat = prop('tophat', show.stage.scene);
    let gone = false;
    await play(show, 'magichat', at, { ...at, obj }, ms => {
      const fall = E.in(part(ms, 0, 230)), shake = part(ms, 230, 430), off = E.out(part(ms, 430, 800));
      hat.position.set(at.x, lerp(2.2, 0.08, fall) + off * 1.2, at.z); hat.rotation.set(lean(show, 0.7), 0, Math.sin(shake * 26) * 0.16 * (1 - off) + off * 3); hat.scale.setScalar(Math.max(0.01, 1.15 * (1 - E.in(part(ms, 560, 800)))));
    }, () => {
      if (gone) return;
      gone = true;
      pop(show, at, t('duel.abra'), 'heal', 0.9);
      show.fx.film('poof', at.x, 0.15, at.z, { scale: 0.9, lean: 0.8 });
      show.fx.sparks(at.x, 0.5, at.z, { count: 18, color: 0xffe066, speed: 2.6, up: 3.4, glow: 0.8 });
      show.toHand(ev.on.side, ev.on.slot, obj);
    });
    hat.free();
  },
};
