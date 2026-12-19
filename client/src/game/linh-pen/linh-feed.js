/**
 * Cho ăn Linh Thú, the client's side (server: server/src/linh-pen op feed, game-data linhPen.feed): "Cho ăn" in a Linh Thú's menu
 * (ui/animal-icons.js asks the hook linh.feed) gives it the home bag's best food it eats; nobody begs, nothing is asked.
 * It eats, bounces with joy and a heart floats; a Linh Thú that is a full friend wears a golden heart over its head and, now
 * and then, dances (its own: a trick, then a bounce). What the home shows of the feeding comes with the pen's look (`fed`).
 *   setFed(map) the look's fed map · feedMenu(an) the hook · fedHeard(d) the server's 'fed'
 */
import * as THREE from 'three';
import gameData from '@shared/game-data';
import { MSG } from '@shared/protocol';
import { Network } from '../../network.js';
import { getWorld } from '../state.js';
import { app } from '../player.js';
import { onFrame } from '../frame-hooks.js';
import { fxSparks } from '../fx.js';
import { SIM_SPEED } from '../config.js';
import { Carry } from '../homestead/carry.js';
import { floatOver } from '../animal-actions.js';
import { UI } from '../../ui/hud.js';
import { Sound } from '../../audio/sound.js';
import { t } from '../../i18n.js';
import * as Hooks from '../feature-hooks.js';
import { canFeedNow } from './feed-rules.js';

const F = gameData.linhPen.feed, HEART_Y = 0.45, DANCE_NEAR = 16, DANCE_EVERY = [9, 18];
let fed = {}, heartMat = null, stop = null;
const lastFed = new Map(); // species → when it was fed last (the Action button goes back to the pat for a while)
const hearts = new Map(); // animal → { sprite, next: when it dances again }

export const setFed = map => { fed = map || {}; wake(); };

/** The food the bag offers a Linh Thú: the best (most bond) while it still has room to grow, else the cheapest (a full friend only wants its meals). */
function pick(id) {
  const full = !!(fed[id] && fed[id].full), foods = Carry.entries().map(([item]) => item).filter(item => item in F.items);
  foods.sort((a, b) => full ? F.items[a] - F.items[b] : F.items[b] - F.items[a]);
  return foods[0] || null;
}
/** Is "Cho ăn" what the Action button offers by this Linh Thú now (hook linh.canFeed)? */
export const canFeed = an => !!an && !!an.isSpirit && canFeedNow({ fedInfo: fed[an.type], mealCap: F.mealCap, lastFedAt: lastFed.get(an.type), now: performance.now() });
/** Does the bag hold a food this Linh Thú eats? */
export const hasFood = id => !!pick(id);
export function feedMenu(an) {
  if (!an || !an.isSpirit) return;
  const item = pick(an.type);
  if (!item) {
    if (Hooks.call('stall.open', false)) return; // in Sở Thú: the food stall's own panel opens here, buy on the spot (plaza/stall.js)
    UI.toast(t('pen.feedNone'), 5200); Hooks.call('home.go', null, 'garden'); // (at home: where food comes from, and on the way to the nearest garden bed)
    return;
  }
  Network.send(MSG.HOME_PEN, { op: 'feed', id: an.type, item });
}

const beastOf = id => (getWorld() ? getWorld().animals.filter(a => a.isSpirit && a.type === id && a.g.visible) : []);
const care = (an, list, at) => { // the same bounce as a patted Linh Thú (animal-actions.js reactSpirit), with its own steps
  an.careQueue = list.map(([s, secs]) => [s, secs * SIM_SPEED]);
  if (at) an.careAt = at;
  an.careHold = performance.now() / 1000 + 1.8;
  an.timer = 0;
  if (!an.petSlot) an.state = 'care';
};

/** The server's 'fed': the Linh Thú eats and shows its joy. */
export function fedHeard(d) {
  lastFed.set(d.id, performance.now());
  const me = app.player, at = me ? { x: me.g.position.x, z: me.g.position.z } : null;
  for (const an of beastOf(d.id).slice(0, 1)) {
    care(an, [['eating', 2.5], ['happy', 2]], at);
    floatOver(an, d.full ? '💛 ✨' : '❤️');
    const p = an.g.position;
    fxSparks(p.x, p.y + (an.tagTop || 1.2) * an.s * 0.8, p.z, { count: d.fresh ? 18 : 8, color: d.full ? 0xffd23f : 0xff8fa8, glow: 1 });
    Sound.animal(an.type);
  }
  UI.toast(d.fresh ? t('pen.fedFresh') : t('pen.fedOk', { meals: d.meals, bond: d.bond, max: d.bondMax }), d.fresh ? 5200 : 3200);
}

/** One golden heart, drawn once and shared. */
function heartSprite() {
  if (!heartMat) {
    const c = document.createElement('canvas'); c.width = c.height = 48;
    const g = c.getContext('2d');
    g.fillStyle = '#ffcf33'; g.strokeStyle = '#b8830b'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(24, 42); g.bezierCurveTo(2, 26, 6, 6, 24, 14); g.bezierCurveTo(42, 6, 46, 26, 24, 42); g.fill(); g.stroke();
    g.fillStyle = '#fff3b0'; g.beginPath(); g.ellipse(15, 16, 4, 3, -0.6, 0, 7); g.fill();
    heartMat = new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false });
  }
  const s = new THREE.Sprite(heartMat);
  s.scale.set(0.5, 0.5, 1);
  return s;
}

function tick(dt, now) {
  const w = getWorld(), t0 = now / 1000, me = app.player;
  const full = w ? w.animals.filter(a => a.isSpirit && !a.isPet && a.g.visible && fed[a.type] && fed[a.type].full) : [];
  for (const [an, h] of hearts) if (!full.includes(an) || !an.g.parent) { if (h.sprite.parent) h.sprite.parent.remove(h.sprite); hearts.delete(an); }
  for (const an of full) {
    let h = hearts.get(an);
    if (!h) { h = { sprite: heartSprite(), next: t0 + DANCE_EVERY[0] + Math.random() * DANCE_EVERY[1] }; w.dynamicRoot.add(h.sprite); hearts.set(an, h); }
    const p = an.g.position;
    h.sprite.position.set(p.x, p.y + (an.tagTop || 1.2) * an.s + HEART_Y + Math.sin(t0 * 2.4 + p.x) * 0.06, p.z);
    if (t0 > h.next && me) {
      h.next = t0 + DANCE_EVERY[0] + Math.random() * (DANCE_EVERY[1] - DANCE_EVERY[0]);
      const m = me.g.position;
      if (!an.careQueue && an.state !== 'sleep' && Math.hypot(m.x - p.x, m.z - p.z) < DANCE_NEAR) { care(an, [['trick', 1.8], ['happy', 2]], null); fxSparks(p.x, p.y + 1, p.z, { count: 6, color: 0xffd23f, glow: 1 }); }
    }
  }
  if (!full.length && !hearts.size && stop) { stop(); stop = null; }
}
/** The loop runs only while some Linh Thú is a full friend. */
function wake() { if (!stop && Object.values(fed).some(f => f.full)) stop = onFrame('linhFeed', tick); }
