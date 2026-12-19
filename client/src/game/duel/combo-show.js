/**
 * How a combo looks in a match. One function, one call (player.js on_combo): its name is shouted, its show plays
 * (game-data comboActs.<id>, combo-act.js), and what it did to the cards is seen as the show says so.
 */
import gameData from '@shared/game-data';
import { isBig } from '@shared/duel/combos';
import { comboShout } from './combos.js';
import { ComboAct } from './combo-act.js';
import { playDivine } from './skill-act.js';
import { E } from './clock.js';
import { snd } from './sounds.js';
import { JUICE, squashCard } from './juice.js';
import { colourOf } from './cards.js';
import { formatNum } from '../../ui/big-number.js';

/** @param {import('./player.js').Show} show @param {object} ev the event `combo` (shared/duel/engine.ts) */
export async function showCombo(show, ev) {
  const { clock, hud, fx } = show, trap = ev.spent !== undefined ? show.board[ev.side][ev.spent] : null;
  if (trap) { // the trap that made it shows itself and is gone
    trap.set({ kind: 'trick', id: ev.trick, eggs: gameData.duel.tricks[ev.trick].eggs });
    snd('duel_flip');
    await trap.move(clock, { flip: 0 }, 180, { arc: 0.6, ease: E.back });
    fx.puffs(trap.p.x, trap.p.z, { count: 8, base: 0.1, spread: 0.7, color: 0xfff2d0 });
    trap.move(clock, { s: 0.02, y: 0.6 }, 200, { ease: E.in }).then(() => { show.dropCard(trap); show.clearSlot(ev.side, ev.spent, trap); });
  }
  const { kind, of } = gameData.duel.combos[ev.id], score = gameData.comboActs[ev.id], again = show.played.has(score);
  show.played.add(score);
  let told = false;
  const happen = () => { if (!told) { told = true; happened(show, ev); } };
  if (kind === 'element' && gameData.skillLooks.divine[of]) { // (a Thần Thú: the new summon scene, its cut-in carries the name)
    await playDivine(show, ev, of, share => { if (share >= 1) happen(); });
    happen();
    hud.hush();
    return;
  }
  show.shout(comboShout(ev.id), kind === 'element' ? of : '');
  const act = new ComboAct(show, score, ev, { rate: again ? 1 / show.T.again : 1, el: kind === 'element' ? of : '', happen, tier: isBig(gameData.duel.combos[ev.id]) ? 'big' : 'skill' });
  await act.play();
  happen();
  hud.hush();
}

/** The numbers on the cards, the eggs: what the event says they are now. */
export function happened(show, ev) {
  const { hud, fx, table, stage } = show;
  let wait = 0;
  const paint = (c, now) => show.clock.wait(1 + wait++ * 40).then(() => { if (c.known) c.set({ ...c.card, ...now }); }); // (a card's face takes a moment to paint: one a frame)
  for (const f of ev.fx) {
    if (f.op === 'egg' || f.op === 'steal') hud.eggs(ev.side, f.now);
    if (f.op === 'steal') { hud.eggs(1 - ev.side, f.foe); const p = hud.plateAt(1 - ev.side); for (let i = 0; i < f.n; i++) hud.flyEgg(p.x, p.y, ev.side, 620 / show.speed); }
    if (!f.on) continue;
    const c = show.board[f.on.side][f.on.slot], at = table.slot(f.on.side, f.on.slot), s = stage.toScreen(at.x, 0.2, at.z, {});
    if (c && c.known && (f.op === 'hurt' || f.op === 'heal')) { paint(c, { hpNow: f.hp }); if (f.op === 'hurt') squashCard(show.clock, c, JUICE.combo.hurt.sq, JUICE.combo.hurt.inMs, JUICE.combo.hurt.outMs); if (f.hp !== f.was) hud.pop(s.x, s.y, `${f.hp > f.was ? '+' : '−'}${Math.abs(f.hp - f.was)}`, f.op === 'heal' ? 'heal mini' : 'mini'); }
    else if (c && c.known && f.op === 'grow') { paint(c, { hpNow: f.hp, hp: f.of, atk: f.atk }); hud.pop(s.x, s.y, '⬆', 'heal mini'); }
    else if (f.op === 'tire') show.dizzy(at.x, at.z);
    else if (f.op === 'boost') hud.pop(s.x, s.y, `×${formatNum(f.mult)}`, 'skill mini');
    if (f.op === 'hurt') fx.sparks(at.x, 0.3, at.z, { count: 6, color: c && c.card && c.card.el ? colourOf(c.card.el) : 0xff8a4a, speed: 2, up: 2.4, glow: 0.6 }); // (the card's own colour)
    else if (f.op === 'heal' || f.op === 'grow') { const H = JUICE.combo.heal; fx.film(H.film, at.x, H.y, at.z, { scale: H.scale, lean: 0.8 }); snd(H.sound); }
  }
}
