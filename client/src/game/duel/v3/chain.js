/**
 * The chain blast (card rules v3): a finishing blow's leftover damage jumps along the foe's row, one card per hop (0.4 s), the
 * camera following, the shake growing, the multiplier climbing ×1 → ×3 with a higher and faster note each step (the digits catch
 * fire from ×2). A blocked hop (a face-down card, a trap, the rice cooker's shield) sparks, goes "boong" and holds 0.2 s; a
 * scorched card smokes; a cleared row says "SẠCH SÂN!". High: all; Medium: fewer sparks; Low: numbers, words and sounds only.
 * `ev` = { from, mult, hops: [{ side, slot, dmg, result: 'kill'|'scorch'|'blocked'|'trap', blocker?, carried }] }.
 */
import gameData from '@shared/game-data';
import { el } from '../../../ui/dom.js';
import { t, localeOf } from '../../../i18n.js';
import { E } from '../clock.js';
import { snd } from '../sounds.js';
import { squashCard } from '../juice.js';
import { climb, fireOf, multText, shakeAt } from './rules.js';
import { planNow } from './mood.js';
import { vibe } from './vibe.js';
import './sounds.js';

const HEAT = [0xfff0c0, 0xffb040, 0xff5a2a];

/** The multiplier's digits, over the row they run along (not the middle). */
function digits(show) {
  const e = el('b', 'v3-mult');
  e.hidden = true;
  show.hud.floor.append(e);
  return {
    e,
    show(text, fire, x, y, bump = true) {
      const { hud } = show, u = hud.lay.u;
      e.hidden = false; e.textContent = text; e.className = `v3-mult f${fire}${planNow().pulse ? '' : ' still'}`;
      const px = Math.max(60 * u, Math.min(hud.w - 60 * u, x)), py = Math.max(hud.lay.popTop, y);
      e.style.transform = `translate(${px}px,${py}px) translate(-50%,-50%) scale(${u})`;
      if (bump && planNow().pulse) e.animate([{ scale: '1.6' }, { scale: '1' }], { duration: 220, easing: 'cubic-bezier(.3,1.6,.5,1)' });
    },
    free() { e.remove(); },
  };
}

/** @param {object} show player.js Show */
export async function chain(show, ev) {
  const { stage, clock, hud, fx, table } = show, D = gameData.duelStage, C = D.chain, plan = planNow(), hops = ev.hops || [];
  if (!hops.length) return;
  const nominal = hops.length * C.hopMs + (hops.some(h => h.result === 'blocked' || h.result === 'trap') ? C.holdMs : 0) + 300;
  const scale = show.budget.ask('chain', nominal) / nominal, hop = C.hopMs * scale, rungs = climb(C.ladder, ev.mult || 1, hops.length);
  if (stage.now !== 'board') await stage.glide(clock, 'board', 300 * scale);
  const num = digits(show), L = stage.lens, home = { near: L.near, x: L.x, y: L.y, z: L.z };
  let prev = null, step = 0, last = null;
  const foeSide = hops[0].side;
  for (let i = 0; i < hops.length; i++) {
    const h = hops[i], at = table.slot(h.side, h.slot), c = show.board[h.side][h.slot], s = stage.toScreen(at.x, 0.2, at.z + 0.5, {}), above = stage.toScreen(at.x, 0.2, at.z - 1.15, {});
    const mult = rungs[i], heat = fireOf(C, mult);
    last = h;
    // the camera follows the blast along the row, a little closer each hop
    if (plan.camera) { L.x = at.x; L.y = 0.1; L.z = at.z; clock.run(hop * 0.6, k => { L.near = home.near + (C.zoom * (0.5 + 0.5 * (i + 1) / hops.length) - home.near) * k; }, E.out); }
    if (mult !== prev) { num.show(multText(mult, localeOf()), heat, above.x, above.y); snd('duel_mult', { step }); if (heat === 1 && prev !== null && fireOf(C, prev) === 0) snd('duel_fire'); step++; prev = mult; }
    // the bolt arrives
    if (plan.fx > 0) {
      fx.ring(at.x, at.z, { color: HEAT[heat], from: 0.3, to: 1.4, dur: 0.35, y: 0.2, width: 0.25 });
      fx.sparks(at.x, 0.3, at.z, { count: Math.max(2, Math.round(C.sparks * plan.fx * (1 + i * 0.15))), color: HEAT[heat], speed: 1.8, up: 3.2, dur: 0.6, size: 0.9, glow: heat ? 1 : 0.4 });
    }
    stage.kick(shakeAt(C.shake, i, hops.length) * plan.shake, 0.02);
    vibe('blast');
    const wound = h.result === 'blocked' && !h.blocker; // (the blow only hurt it: no block)
    if (h.result === 'blocked' && h.blocker || h.result === 'trap') {
      snd('duel_boong');
      if (plan.fx > 0) fx.sparks(at.x, 0.4, at.z, { count: Math.round(14 * plan.fx), color: 0xffe8a0, speed: 3, up: 2.2, dur: 0.5, size: 0.8, glow: 1 });
      if (h.result !== 'trap') hud.pop(s.x, s.y, t('duel.chainBlocked'), 'skill'); // (a trap says BẪY! itself, in its own clip)
      if (c) { c.move(clock, { roll: 0.08 }, 40).then(() => c.move(clock, { roll: -0.08 }, 60)).then(() => c.move(clock, { roll: 0 }, 40)); }
      await clock.wait(hop + C.holdMs * scale);
      break; // (a block ends it)
    }
    hud.pop(s.x, s.y, `${h.dmg}`, 'skill', 1 + i * 0.12);
    if (wound) { squashCard(clock, c || { p: {} }, 0.2, 70, 140); snd('duel_hit'); await clock.wait(hop); break; }
    snd('duel_hit');
    if (c) {
      squashCard(clock, c, 0.28, 70, 140);
      if (c.known && h.result === 'scorch') c.set({ ...c.card, hpNow: 1 });
    }
    if (h.result === 'scorch') {
      snd('duel_scorch'); hud.pop(s.x, s.y - 26, t('duel.scorch'), 'mini');
      if (plan.fx > 0) fx.puffs(at.x, at.z, { count: Math.max(2, Math.round(6 * plan.fx)), base: 0.1, spread: 0.7, color: 0x4a4038, dur: 1.1, rise: 1.4, drift: 0.3 });
    } else if (h.result === 'kill' && c) {
      // the card leaves for the winner's plate
      const to = hud.plateAt(1 - h.side), g = stage.groundAt('board', to.x, to.y);
      c.move(clock, { x: g.x * 0.9, z: g.z * 0.95, y: 0.6, s: 0.25, roll: 0.5 }, hop * 0.9, { ease: E.in }).then(() => { show.clearSlot(h.side, h.slot, c); show.dropCard(c); });
      // (the cage fills when the carry event that follows is played)
    }
    prev = mult;
    await clock.wait(hop);
  }
  // a cleared row
  const left = show.board[foeSide].filter(Boolean).length;
  if (!left && hops.some(h => h.result === 'kill')) {
    snd('duel_clear'); vibe('blast');
    hud.say(t('duel.chainClear'), 'gold', C.clearMs * scale);
    if (plan.fx > 0) for (const cx of [-1.6, 0, 1.6]) fx.sparks(cx, 0.6, foeSide ? -1.2 : 1.2, { count: Math.round(10 * plan.fx), color: [0xffd23f, 0xff6a3a, 0x7fd0ff][Math.round(cx + 1.6) % 3], speed: 3, up: 5, dur: 1.0, size: 1, glow: 1 });
    stage.kick(0.1 * plan.shake, 0.04);
    await clock.wait(C.clearMs * scale);
  } else await clock.wait(200 * scale);
  show.v3.last = last;
  num.free();
  if (plan.camera) await clock.run(240, k => { L.near = L.near * (1 - k); }, E.both);
  L.near = home.near; L.x = home.x; L.y = home.y; L.z = home.z;
}
