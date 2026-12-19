/**
 * The light and the music of the three acts (game-data duelStage): the sky's colour, the sun, the table's tint and a warm vignette
 * change from one act to the next (a short tween on the show's clock; at once on Low or with reduced motion), the score adds its
 * layers, the heartbeat of the last act sits under it. Also a spotlight (the clinch) that dims everything but the two. Nothing
 * here makes a mesh or a light of its own: it sets the colours of the scene's own lights.
 */
import * as THREE from 'three';
import gameData from '@shared/game-data';
import { el } from '../../../ui/dom.js';
import { Settings } from '../../settings.js';
import { Score } from '../../../audio/score.js';
import { planOf } from './rules.js';
import { E } from '../clock.js';

const lerp = (a, b, k) => a + (b - a) * k;
const COLOURS = ['bg', 'sun', 'sky', 'ground', 'table'], NUMBERS = ['sunI', 'hemiI', 'vignette'];

export const planNow = () => planOf(Settings.get('quality'), Settings.get('reduceMotion') || (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches));

export class Mood {
  constructor(show) {
    this.show = show; this.act = 0; this.dim = 0; this.run = 0;
    this.v = { ...Object.fromEntries(COLOURS.map(k => [k, new THREE.Color()])), sunI: 0, hemiI: 0, vignette: 0 };
    this.set(1, true);
    this.vig = el('div', 'v3-vig');
    show.hud.root.append(this.vig);
    this.off = Settings.on(key => { if (key === 'quality' || key === 'reduceMotion') this.apply(); });
    this.apply();
  }
  /** The numbers of an act (colours as THREE.Color). */
  target(act) { const A = gameData.duelStage.acts[act] || gameData.duelStage.acts[1]; return { ...Object.fromEntries(COLOURS.map(k => [k, new THREE.Color(A[k])])), sunI: A.sunI, hemiI: A.hemiI, vignette: A.vignette }; }
  set(act, instant) { Object.assign(this.v, this.target(act)); this.act = act; if (!instant) this.apply(); }
  /** Move to the light of `act` over `ms` (the show's clock). */
  async to(act, ms = gameData.duelStage.tweenMs) {
    if (act === this.act) return;
    const from = { ...Object.fromEntries(COLOURS.map(k => [k, this.v[k].clone()])), sunI: this.v.sunI, hemiI: this.v.hemiI, vignette: this.v.vignette }, to = this.target(act), id = ++this.run;
    this.act = act;
    const plan = planNow();
    if (!plan.tween) { Object.assign(this.v, to); this.apply(); return; }
    await this.show.clock.run(ms, k => {
      if (id !== this.run) return;
      for (const c of COLOURS) this.v[c].lerpColors(from[c], to[c], k);
      for (const n of NUMBERS) this.v[n] = lerp(from[n], to[n], k);
      this.apply();
    }, E.both);
    if (id === this.run) { Object.assign(this.v, to); this.apply(); }
  }
  /** The spotlight of a duel to the finish: the room goes darker round the two (0 = off, 1 = the stage's own `dim`). */
  spot(on) {
    const from = this.dim, to = on ? gameData.duelStage.clinch.dim : 0, id = ++this.run;
    if (!planNow().tween) { this.dim = to; this.apply(); return Promise.resolve(); }
    return this.show.clock.run(400, k => { if (id === this.run) { this.dim = lerp(from, to, k); this.apply(); } }, E.both);
  }
  /** Write it to the scene (a still table is woken to draw it). */
  apply() {
    const { show, v } = this, S = show.stage, L = S.lights, plan = planNow(), keep = 1 - this.dim * 0.8;
    if (!L) return;
    S.scene.background.copy(v.bg).multiplyScalar(1 - this.dim * 0.7);
    L.sun.color.copy(v.sun); L.sun.intensity = v.sunI * (1 + this.dim * 0.6);
    L.hemi.color.copy(v.sky); L.hemi.groundColor.copy(v.ground); L.hemi.intensity = v.hemiI * keep;
    const tex = show.table && show.table.painting && show.table.painting.mesh;
    if (tex) tex.material.color.copy(v.table).multiplyScalar(1 - this.dim * 0.6);
    this.vig.style.opacity = plan.vignette ? String(Math.min(1, v.vignette + this.dim * 1.2)) : '0';
    this.vig.classList.toggle('spot', this.dim > 0.2);
    this.vig.classList.toggle('beat', plan.pulse && this.act === 3);
    S.awake = performance.now() + 400;
  }
  /** The score for this act (the heartbeat loud at "one more"). */
  music() { if (this.act) Score.play(this.act, gameData.duelStage.score); }
  heart(loud) { Score.heart(gameData.duelStage.score, loud); }
  free() { this.off && this.off(); this.vig.remove(); Score.stop(); }
}
