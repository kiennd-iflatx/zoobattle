/**
 * The moments of card rules v3 that are not the chain: the act's cue and the trap flips, the ambush, the carry cap, "one more",
 * overtime, the clinch, the draw, the finishing blow. Each is an async clip on the show's clock (so ×2, skip and close work),
 * drawn by what the graphics level allows (rules.js planOf), its length asked of the show's scene budget. Words come from the
 * hud (`say` over the middle for a moment of a second; small chips by the plates for the quiet ones).
 */
import gameData from '@shared/game-data';
import { el } from '../../../ui/dom.js';
import { t } from '../../../i18n.js';
import { Sound } from '../../../audio/sound.js';
import { E } from '../clock.js';
import { snd } from '../sounds.js';
import { planNow } from './mood.js';
import { vibe } from './vibe.js';
import './sounds.js';

const D = () => gameData.duelStage;

/** A small word by a side's plate (not the middle), gone by itself. */
export function chip(show, side, text, cls = '', ms = 1300) {
  const { hud } = show, at = hud.plateAt(side), e = el('b', `v3-chip ${cls}`, text), u = hud.lay.u;
  hud.floor.append(e);
  const x = Math.max(70 * u, Math.min(hud.w - 70 * u, at.x)), y = at.y + (side ? 50 : -60) * u, put = (dy, k) => `translate(${x}px,${y + dy}px) translate(-50%,-50%) scale(${k * u})`;
  e.style.transform = put(0, 1);
  e.animate([{ transform: put(10, 0.5), opacity: 0 }, { transform: put(-2, 1.12), opacity: 1, offset: 0.15 }, { transform: put(0, 1), opacity: 1, offset: 0.8 }, { transform: put(-12, 1), opacity: 0 }], { duration: ms / show.speed, easing: 'ease-out' }).finished.then(() => e.remove(), () => e.remove());
}

/** The act's cue: a ribbon near the top for about a second, the light and the music change. `bare`: the trap flips that follow, played as one burst. */
export async function act(show, ev, bare) {
  const n = ev.act, S = D(), ms = show.budget.ask(`act${n}`, S.cueMs), { hud, clock, stage } = show;
  show.v3.act = n;
  show.mood.to(n);
  show.mood.music();
  hud.markPips();
  snd('duel_cue', { act: n });
  vibe('place');
  const r = el('b', `v3-act a${n}`, t(`duel.actName${n}`));
  hud.root.append(r);
  r.animate([{ transform: 'translate(-50%,0) scale(.6)', opacity: 0 }, { transform: 'translate(-50%,0) scale(1.08)', opacity: 1, offset: 0.18 }, { transform: 'translate(-50%,0) scale(1)', opacity: 1, offset: 0.8 }, { transform: 'translate(-50%,-8px) scale(1)', opacity: 0 }], { duration: ms / show.speed, easing: 'ease-out' }).finished.then(() => r.remove(), () => r.remove());
  if (n === 3 && bare.length) {
    // every trap laid earlier turns face up, one after the other: tạch tạch tạch
    const gap = Math.min(300, show.budget.ask('flips', S.flipMs) / bare.length), plan = planNow();
    await clock.wait(ms * 0.35);
    await Promise.all(bare.map((e, i) => clock.wait(i * gap).then(() => {
      snd('duel_tach', { n: i }); vibe('hit');
      stage.kick(0.025 * plan.shake + 0.01 * i * plan.shake);
      const at = show.table.slot(e.side, e.slot);
      if (plan.fx > 0) show.fx.puffs(at.x, at.z, { count: Math.max(2, Math.round(4 * plan.fx)), spread: 0.6, base: 0.04, y: 0.08, rise: 0.3, color: 0xe8d2a6, dur: 0.4 });
      return show.flipUp(e);
    })));
  } else await clock.wait(ms * 0.55);
}

/** The hunted face-down card snaps face up, "PHỤC KÍCH!", it roars (0.8 s). */
export async function ambush(show, f) {
  const { clock, hud, stage } = show, ms = show.budget.ask('ambush', D().ambushMs), plan = planNow();
  snd('duel_flip');
  await f.obj.move(clock, { flip: 0, s: 1.2 }, Math.max(90, ms * 0.18), { ease: E.back });
  snd('duel_ambush'); vibe('hit');
  hud.say(t('duel.ambush'), 'fire', ms * 0.9);
  stage.kick(0.1 * plan.shake, 0.04);
  if (plan.fx > 0) show.fx.ring(f.home.x, f.home.z, { color: 0xe8402c, from: 0.4, to: 1.8, dur: 0.4, y: 0.2, width: 0.3 });
  await clock.wait(ms * 0.5);
  await f.obj.move(clock, { s: 1.1 }, ms * 0.2);
}

/** "Đủ 2 con lượt này": a small cue by the plate. */
export function cap(show, ev) {
  const n = ev.cap ?? (show.v3.act === 3 ? D().cap.last : D().cap.base);
  chip(show, ev.side, t('duel.capHit', { n }), 'cap', D().cap.ms);
  snd('duel_cap');
}

/** Four carried: the plate glows and beats, the word over the side, the heart louder. */
export function oneMore(show, ev) {
  const { hud } = show, plan = planNow();
  chip(show, ev.side, t('duel.oneMoreLast'), 'one', D().oneMore.ms);
  hud.plates[ev.side].el.classList.add('v3-one');
  snd('duel_one'); vibe('finisher');
  show.mood.heart(true);
  if (plan.fx > 0) { const p = hud.plateAt(ev.side), g = show.stage.groundAt('board', p.x, p.y); show.fx.ring(g.x, g.z, { color: 0xffd23f, from: 0.5, to: 1.6, dur: 0.5, y: 0.2, width: 0.25 }); }
}

/** The whistle, the word, the clock red. */
export async function overtime(show, ev) {
  const { hud, clock } = show, ms = show.budget.ask('overtime', D().overtime.ms);
  hud.root.classList.add('v3-ot');
  snd('duel_whistle'); vibe('place');
  hud.say(t('duel.overtime'), 'fire', ms);
  show.hud.stretch(show.hud.pips.children.length + (ev.turns || 1) * 2); // (the extra turns of both sides: more pips, red)
  await clock.wait(ms * 0.9);
}

/** The duel to the finish: the spotlight comes on, both names big. */
export async function clinch(show) {
  show.v3.clinch = true;
  snd('duel_spot');
  show.mood.spot(true);
  await show.clock.wait(500);
}
/** Both names, big, in a band across the middle between the two beasts (a moment of 1.5 s; the fighters stand above and below it), over the spotlight. */
export function clinchNames(show, sides, nameOf) {
  const { hud } = show, u = hud.lay.u, plan = planNow(), row = el('div', 'v3-clinch'), mine = sides.find(f => f.side === 0) || sides[0], foe = sides.find(f => f !== mine);
  row.append(el('b', 's0', nameOf(mine.card.id)), el('i', '', 'VS'), el('b', 's1', nameOf(foe.card.id)), el('small', '', t('duel.clinchSub')));
  hud.floor.append(row);
  row.style.transform = `translate(${hud.w / 2}px,${hud.root.clientHeight * 0.5}px) translate(-50%,-50%) scale(${u})`;
  const ms = D().clinch.nameMs / show.speed;
  if (plan.pulse) row.animate([{ opacity: 0, scale: '1.6' }, { opacity: 1, scale: '1', offset: 0.22 }, { opacity: 1, offset: 0.8 }, { opacity: 0, scale: '0.9' }], { duration: ms, easing: 'ease-out', fill: 'both' }).finished.then(() => row.remove(), () => row.remove());
  else setTimeout(() => row.remove(), ms);
  return row;
}
export function clinchOver(show) { if (!show.v3.clinch) return; show.v3.clinch = false; show.mood.spot(false); }

/** The match is level: whistle and a short word (the end screen follows). */
export async function tie(show) {
  const ms = show.budget.ask('tie', D().draw.ms);
  snd('duel_whistle');
  show.hud.say(t('duel.drawWord'), 'lose', ms);
  await show.clock.wait(ms * 0.8);
}

/** The aftermath of the finishing blow: the camera pulls back, the loser's cards fly off the table, confetti, the win bell. */
export async function finisher(show, side) {
  const { clock, stage, hud, fx } = show, F = D().finisher, plan = planNow(), foe = 1 - side;
  snd('duel_thud'); vibe('finisher');
  stage.kick(F.shake * plan.shake, F.pull);
  hud.flashOnce('#fff8e0', 260, 0.5);
  if (stage.now !== 'board' && stage.views.board) stage.glide(clock, 'board', 500);
  const fly = [];
  for (let i = 0; i < show.board[foe].length; i++) {
    const c = show.board[foe][i];
    if (!c) continue;
    const dir = (i - 1) * 1.6 + (i === 1 ? 0.8 : 0), from = { x: c.p.x, y: c.p.y, z: c.p.z };
    fly.push(clock.wait(i * 90).then(() => clock.run(F.flyMs, k => { c.p.x = from.x + dir * k * 3.2; c.p.z = from.z + (foe ? -1 : 1) * k * 5; c.p.y = from.y + Math.sin(k * Math.PI) * 3; c.p.roll = k * 9 * (dir || 1); c.p.s = Math.max(0.05, 1 - k * 0.7); }, E.in)));
  }
  await clock.wait(250);
  snd('duel_winbell');
  if (plan.confetti > 0) for (let i = 0; i < 4; i++) fx.sparks((i - 1.5) * 1.3, 0.8, 0, { count: Math.round(F.confetti / 4 * plan.confetti) + 1, color: [0xffd23f, 0xe8402c, 0x7fd0ff, 0x8fd957][i], speed: 3.2, up: 6, dur: 1.4, size: 1.1, glow: 0.8 });
  await Promise.all(fly);
  await clock.wait(F.holdMs);
}
