/** The scenario's own things in the world: the egg, the neighbour at the gate. All of it goes with the scene. */
import gameData from '@shared/game-data';
import { Registry } from '../../engine/registry.js';
import { t } from '../../i18n.js';
import { getEngine, getWorld } from '../state.js';
import { onFrame } from '../frame-hooks.js';
import { fxPuffs, fxSparks } from '../fx.js';
import { spiritEgg } from '../spirit-egg.js';
import { eggDrop, eggCrack } from '../spirit-fx/egg.js';
import { playHatch } from '../spirit-fx/hatch-show.js';
import { Sound } from '../../audio/sound.js';

const BIG = 2, SKY = 11, FALL = 0.75;

/** The old game's Linh Thú egg (spirit-egg.js, spirit-fx): it falls at { x, y, z }, then rocks until it is cracked. */
export class Egg {
  constructor(at, onLand) {
    this.at = at;
    this.egg = spiritEgg('dawn');
    this.scale = this.egg.look.scale * BIG;
    this.t = 0; this.landed = false;
    getWorld().dynamicRoot.add(this.egg.g);
    this.egg.g.position.set(at.x, at.y + SKY, at.z); this.egg.g.scale.setScalar(this.scale);
    this.onLand = onLand;
    this.fx = eggDrop(at, { egg: this.egg, scale: this.scale, sky: SKY, fall: FALL, onLand: () => this.land(onLand) });
    Sound.play('spirit_fly', { gain: 0.6 });
    this.off = onFrame('introEgg', dt => this.frame(Math.min(dt, 0.1)));
  }
  land(then) {
    if (this.landed) return;
    this.landed = true;
    fxSparks(this.at.x, this.at.y + 0.6, this.at.z, { count: 16, color: 0xffe27a, speed: 2.6, up: 3 });
    Sound.play('egg_land');
    then();
  }
  frame(dt) {
    this.t += dt;
    if (this.show) return; // (the hatch show drives the egg)
    if (this.fx) {
      this.fx.update(dt);
      if (this.fx.done) { this.fx.dispose(); this.fx = null; this.land(this.onLand); /* (landed, whatever the frames were) */ if (this.end) { const f = this.end; this.end = null; f(); } }
    } else if (this.egg.g.parent) { // something inside wants out
      const r = this.t % 1.6;
      this.egg.g.rotation.z = r < 0.5 ? Math.sin(r * 30) * 0.14 * (1 - r / 0.5) : 0;
    }
  }
  /** It shakes and cracks (stage 1..3). */
  crack(stage) {
    if (this.fx) this.fx.dispose();
    Sound.play('egg_crack', { k: stage / 3 });
    this.fx = eggCrack(this.egg, stage);
    return new Promise(done => { this.end = done; });
  }
  /**
   * It hatches where it lies (spirit-fx/hatch-show.js): wobbles, cracks, pops, and `beast()` (the Linh Thú, hidden until the pop) leaps out and
   * lands at `out`. @returns a Promise that resolves when the show ends.
   */
  hatch(element, beast, out, onLand) {
    if (this.fx) this.fx.dispose();
    this.fx = null;
    this.egg.g.rotation.z = 0;
    this.show = playHatch(this.egg, { at: this.at, size: this.scale, grow: 1.1, element, beast, out, onLand, removeEgg: false });
    return this.show.done;
  }
  free() { this.off(); if (this.show) this.show.skip(); if (this.fx) this.fx.dispose(); this.egg.g.removeFromParent(); }
}

/** The neighbour (the first one hunted: game-data duel.lesson), waving at whoever looks. @returns the function that takes him away */
export function neighbor(x, z) {
  const world = getWorld(), y = world.lifts.length ? world.liftAt(x, z) : 0, eye = getEngine().camera.position;
  const space = world.addSpace(x - 1, z - 1, x + 1, z + 1, y);
  const a = world.spawnPerson(space, x, z, Registry.characters.get(gameData.duel.homes.list[gameData.duel.lesson.home].character).look, 'scripted', { name: t(`duel.house_${gameData.duel.lesson.home}`) });
  const p = a.g.position;
  a.heading = a.g.rotation.y = Math.atan2(-(eye.z - p.z), eye.x - p.x);
  a.state = 'stand'; a.timer = 999; a.onEnd = () => { a.timer = 999; };
  a.overlay = { id: 'wave', act: 'wave', t: 1e6 };
  fxPuffs(x, z, { count: 8, base: y, spread: 0.8 });
  const out = (list, it) => { const i = list.indexOf(it); if (i >= 0) list.splice(i, 1); };
  return () => { a.g.removeFromParent(); out(world.people, a); out(space.agents, a); out(world.spaces, space); };
}
