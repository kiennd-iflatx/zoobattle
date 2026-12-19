/**
 * The clips of the new events of card rules v3, put on the Show (player.js: `Object.assign(Show.prototype, V3)`): the show plays
 * events by name (`on_<event>`) and works nothing out. Events: act, chain, mult, carryCap, oneMore, finisher, overtime, tie (the
 * match's draw), clinch; `fight` carries `first` ('hunter' | 'ambush' | 'lower' | 'second') and fight.js draws that.
 */
import gameData from '@shared/game-data';
import { localeOf } from '../../../i18n.js';
import { snd } from '../sounds.js';
import { chain } from './chain.js';
import { act, cap, oneMore, overtime, clinch, tie, finisher, chip } from './moments.js';
import { multText } from './rules.js';
import { planNow } from './mood.js';
import { vibe } from './vibe.js';
import './sounds.js';
import './v3.css';

export const V3 = {
  /** The state of the new rules' show: the act, a duel to the finish, a finishing blow to come, the last hop. */
  freshV3() { return { act: 1, clinch: false, fin: null, last: null, side: 0, mult: 1, saw: false }; },
  async on_act(ev) {
    this.v3.saw = true;
    const bare = [];
    if (ev.act === 3) while (this.queue.length && this.queue[0].e === 'bare') bare.push(this.queue.shift()); // (the traps laid before turn up as one burst)
    await act(this, ev, bare);
  },
  async on_chain(ev) { await chain(this, ev); },
  /** The multiplier changed outside a chain: a small word by the hunter's plate, the note of its step. */
  async on_mult(ev) {
    const ladder = gameData.duelStage.chain.ladder, step = Math.max(0, ladder.findIndex(x => x >= ev.value));
    this.v3.mult = ev.value;
    chip(this, ev.side ?? this.v3.side, multText(ev.value, localeOf()), 'mult', 900);
    snd('duel_mult', { step });
    await this.clock.wait(160);
  },
  /** Rush hatch: the eggs go (3 for a card; the draw follows as its own event). */
  async on_hatch(ev) { this.hud.eggs(ev.side, ev.now); snd('duel_egg'); vibe('place'); await this.clock.wait(this.T.egg); },
  on_carryCap(ev) { if (ev.left === 0 || ev.left === undefined) cap(this, ev); },
  on_oneMore(ev) { oneMore(this, ev); },
  async on_overtime(ev) { await overtime(this, ev); },
  async on_clinch() { await clinch(this); },
  async on_tie() { await tie(this); },
  /**
   * The finishing blow. Before its fight: the fight plays its last blow slow and hard. After it: the same beat here (slow, the camera
   * drawn in). Either way the pull-back, the loser's cards flying off and the confetti come with the win (`endFinisher`).
   */
  async on_finisher(ev) {
    this.v3.fin = ev.side;
    if (this.v3.slowed) return; // (the fight's last blow was the slow one)
    const F = gameData.duelStage.finisher, plan = planNow();
    this.stage.kick(F.shake * plan.shake, F.pull);
    vibe('finisher');
    this.hud.flashOnce('#fff8e0', 220, 0.4);
    snd('duel_big');
    const hold = this.speed * F.slow; // (after the impact: a short held breath, eased in and out, ~0.5 s of real time; never a long freeze)
    this.clock.speedTo(hold, F.rampMs);
    await this.clock.wait(F.holdMs * F.slow);
    this.clock.speedTo(this.speed, F.rampMs);
  },
  /** The win: if it was a finishing blow, the table sees it out first. */
  async endFinisher() {
    const side = this.v3.fin;
    this.v3.fin = null;
    if (side === null) return;
    await finisher(this, side);
  },
};
