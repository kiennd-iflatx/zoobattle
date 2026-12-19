/**
 * The finishing blow's slow motion as a beat on purpose: the clock eases down (never a lurch), black bars and a dark rim come in, a low
 * "whoom" sounds, it holds only `capMs` of real time and snaps back to full speed at the impact. Low quality / reduced motion: no bars,
 * a milder, shorter slow. Pure numbers in game-data duelStage.finisher.
 */
import gameData from '@shared/game-data';
import { el } from '../../ui/dom.js';
import { Settings } from '../settings.js';
import { snd } from './sounds.js';
import { slowPlan } from './slowmo-rules.js';
import './slowmo.css';

export function beginSlow(show) {
  const F = gameData.duelStage.finisher, plan = slowPlan(F, Settings.get('quality'), Settings.get('reduceMotion'));
  endSlow(show, false);
  const { clock } = show;
  clock.speedTo(show.speed * plan.slow, F.rampMs);
  snd('duel_whoom');
  if (plan.bars) { const bars = el('div', 'dz-slowmo'); bars.append(el('i', 'top'), el('i', 'bottom')); show.hud.root.append(bars); show.slowBars = bars; void bars.offsetWidth; bars.classList.add('on'); /* (a forced layout lets the bars slide in; no extra frame loop) */ }
  show.slowTimer = setTimeout(() => { show.slowTimer = 0; if (show.slowBars || show.slowing) clock.speedTo(show.speed, F.rampMs); }, plan.cap); // (never longer than the beat: the blow's end waits for no one)
  show.slowing = true;
}

/** Back to full speed at once (the impact) and the bars away. */
export function endSlow(show, snap = true) {
  clearTimeout(show.slowTimer); show.slowTimer = 0;
  if (show.slowing && snap) show.clock.speedTo(show.speed, 0);
  show.slowing = false;
  const bars = show.slowBars;
  show.slowBars = null;
  if (bars) { bars.classList.remove('on'); setTimeout(() => bars.remove(), 260); }
}
