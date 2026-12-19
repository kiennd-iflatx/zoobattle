/**
 * The scenes, by the name game-data homeQuest.intro gives them: each plays from its beginning whatever stands there already
 * (a reload starts it again) and ends when what it asks for is done. `c`: ./index.js Run. A new scene = a function here and
 * its line in game-data; one is taken out with its line.
 */
import gameData from '@shared/game-data';
import { MSG } from '@shared/protocol';
import { Network } from '../../network.js';
import { Sound } from '../../audio/sound.js';
import { feel } from '../../ui/feeling-bubbles.js';
import { AnimalAI } from '../ai.js';
import { AutoWalk } from '../auto-walk.js';
import { feedMenu } from '../linh-pen/linh-feed.js';
import { nestAt, nestOut, penJarAt, jiggle } from '../linh-pen/pen-world.js';
import { fxSparks } from '../fx.js';
import { getEngine, getWorld } from '../state.js';
import { Carry } from '../homestead/carry.js';
import { loadGame, loadHome } from '../duel/parts.js';
import { firstBeast, lightBeast, petPoint } from '../homequest/beast.js';
import { Quest } from '../homequest/state.js';
import { Egg, neighbor } from './props.js';
import { giftBox, inBox, popOut, reveal } from './hud.js';

const FOOD = 'carrot';
const GLIDE = 2, SWOOP = { x: -5, z: -7, closer: -0.75 }; // s; how far out over the home
const CLOSE = { closer: 2.6, fit: { r: 2.6, below: 0, above: 2 } }, NEAR = { closer: 1.8, fit: { r: 4.2, below: 0, above: 2 } }, RUNNING = 1.4; // the framing on any screen (app.viewFocus)
const hearts = p => fxSparks(p.x, p.y + 1.1, p.z, { count: 14, color: 0xff7f9c, speed: 1.8, up: 2.8, dur: 0.9 });
const inside = (a, x, z) => { const s = a.sp, r = (a.r || 0.6) + 0.2; a.g.position.x = Math.max(s.x1 + r, Math.min(s.x2 - r, x)); a.g.position.z = Math.max(s.z1 + r, Math.min(s.z2 - r, z)); };

/** Beside her, on the side the camera looks from. */
function beside(c, m) {
  const p = c.me.g.position, eye = getEngine().camera.position, d = Math.hypot(eye.x - p.x, eye.z - p.z) || 1, fx = (eye.x - p.x) / d, fz = (eye.z - p.z) / d;
  const x = p.x + fx * m + fz * 1.1, z = p.z + fz * m - fx * 1.1;
  return { x, y: c.ground(x, z), z };
}
/** The middle of two places, for the camera. */
const between = (a, b, k) => ({ x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k, ...CLOSE });

/** Where the egg falls: the middle of the straw nest of her Linh Thú pen (she learns where the pen is), else beside her. */
async function eggSpot(c) {
  await c.until(() => nestAt(), 15, true);
  const n = nestAt();
  return n ? { x: n.x, y: n.y, z: n.z } : beside(c, 2);
}

async function egg(c) {
  const spot = await eggSpot(c), p = c.me.g.position, far = c.far(spot);
  const view = { ...between(p, spot, 0.5), fit: { r: Math.max(CLOSE.fit.r, far / 2 + 2.2), below: 0, above: 2 } };
  const homeP = loadHome();
  homeP.then(m => m.yard([])).catch(() => {}); // (the beasts' models, meanwhile)
  let it = null, t = 0;
  c.own(() => { if (it) it.free(); });
  c.run(dt => { if ((t += dt) < GLIDE - 0.9) return false; it = new Egg(spot, () => c.face(spot)); return true; });
  await c.glide(view, SWOOP, GLIDE);
  await c.until(() => it && it.landed, 10);
  await c.tap({ at: () => c.at(spot, 1.1, 0.75), words: 'egg' });
  c.done('egg').catch(() => {});
  it.crack(2);
  await c.wait(0.6);
  const home = await c.within(homeP, 20, 'the home part');
  await c.wait(0.65);
  // the server gives the first Linh Thú when it hears the scene is over (done('egg') asks again every few seconds); none: she is let go, the same Linh Thú comes with the skip
  if (!await c.until(() => Quest.state && Quest.state.beast, 25)) { c.skip(); return; }
  const id = Quest.state.beast;
  if (home) await c.within(home.yard([id]), 20, 'the pet model');
  // it hatches right there on the nest (wobble, cracks, pop) and the Linh Thú leaps out of it into the pen, in front of the nest
  const out = nestOut() || spot;
  c.look({ x: spot.x + (out.x - spot.x) * 0.45, z: spot.z + (out.z - spot.z) * 0.45, closer: 2.4, fit: { r: 2.4, below: 0, above: 1.8 } }); // (close in on the nest)
  await c.within(it.hatch((gameData.creatures[id] || {}).element, firstBeast, out, an => { Sound.animal(id); hearts(an.g.position); }), 12, 'the hatch');
  const an = firstBeast();
  if (an) AnimalAI.callAnimal(an, 60); // (then it trots over to her)
  await c.wait(0.3);
}

async function pet(c) {
  await c.until(() => firstBeast(), 20, true);
  const an = firstBeast();
  if (!an) return;
  loadGame().catch(() => {}); // (the match, meanwhile)
  if (c.far(an.g.position) > 3) { const s = beside(c, 2); inside(an, s.x, s.z); }
  lightBeast(an);
  const p = an.g.position;
  c.look(between(c.me.g.position, p, 0.6));
  await c.wait(0.4);
  await c.tap({ at: () => c.at(p, 1.1, 0.6), words: 'pet' });
  lightBeast(null);
  AnimalAI.callAnimal(an, 12);
  await c.walk(p, 1.3);
  c.face(p);
  await c.until(() => petPoint(an), 1, true);
  await c.use(petPoint(an));
  feel(an, 'loving');
  hearts(p);
  await feed(c, an);
  c.payFrom = an;
  await c.done('pet');
  await c.wait(0.5);
}

/** Nana pulls one carrot (the lit bed, one tap) and feeds it to the Linh Thú: it is fed (the pen's meal: it will get up once in a match). */
async function feed(c, an) {
  const h = c.home, plot = h.crops.plots.find(q => q.item === FOOD), bed = plot && { x: h.origin.x + (plot.rect[0] + plot.rect[2]) / 2, z: h.origin.z + (plot.rect[1] + plot.rect[3]) / 2 };
  if (bed && Carry.countOf(FOOD) < 1) {
    const b = { ...bed, y: c.ground(bed.x, bed.z) };
    c.look({ ...bed, ...NEAR });
    await c.wait(0.9);
    await c.tap({ at: () => c.at(b, 2.4, 0.4), words: 'pick' });
    c.look(null);
    await c.walk(bed, 1.6);
    await c.use(getWorld().points.find(q => q.plot === plot));
    await c.until(() => Carry.countOf(FOOD) >= 1, 6, true);
  }
  if (Carry.countOf(FOOD) < 1) return; // (no carrot came: nothing to feed, the scene goes on)
  const p = an.g.position;
  c.look({ x: p.x, z: p.z, ...CLOSE });
  AnimalAI.callAnimal(an, 12);
  await c.walk(p, 1.6);
  c.face(p);
  c.look({ x: p.x, z: p.z, ...CLOSE });
  feedMenu(an); // the pen's feed: the Linh Thú eats and shows its joy (linh-feed.js fedHeard)
  await c.wait(1.8);
  feel(an, 'loving');
  hearts(p);
  c.look(null);
}

/** Straight into the match at the first of the homes the server gives: a newcomer's is the lesson (game-data duel.lesson). */
async function match(c) {
  const game = await loadGame();
  let there = false;
  heard = () => { there = true; };
  Network.send(MSG.DUEL, { op: 'homes' });
  await c.until(() => there, 5, true);
  const quick = import.meta.env.DEV && new URLSearchParams(location.search).has('duelquick');
  if (there) game.openDuel({ home: 0, ...(quick ? { quick } : {}) });
}
let heard = null;
Network.on('onDuel', d => { if (heard && d && d.op === 'homes') { heard(); heard = null; } });

async function hunt(c) {
  const h = c.home, g = h.data.spots.gate, at = { x: h.origin.x + g.x - 4, z: h.origin.z + g.z + 0.6 };
  c.look({ x: at.x - 0.5, z: at.z, ...CLOSE });
  await c.wait(0.4);
  c.own(neighbor(at.x, at.z));
  Sound.play('whistle');
  c.light.show({ at: () => c.at({ ...at, y: c.ground(at.x, at.z) }, 0.8, 1.4), words: 'neighbor', say: true });
  await c.wait(1.2);
  c.light.hide();
  popOut(HUNT);
  c.own(() => document.querySelectorAll(HUNT).forEach(b => b.classList.remove('in-out')));
  await c.wait(0.2);
  await c.tap({ at: () => c.el(HUNT), words: 'hunt' });
  await match(c);
  await c.until(() => c.dueling, 3, true);
  await c.human(() => !c.dueling || Quest.intro !== 'hunt'); // (left or lost: he waves again)
}

async function carry(c) {
  if (!c.dueling) return; // (back after a reload: it is home already)
  await c.human(() => !c.dueling || document.querySelector('.dz-one'));
  if (c.dueling) c.light.show({ at: () => c.el('.dz-one'), pass: true });
  await c.human(() => !c.dueling || !document.querySelector('.dz-one'));
  c.light.hide();
  await c.human(() => !c.dueling);
  await c.until(() => AutoWalk.walking, 4, true); // home.js: she runs in from the gate
  const me = c.me.g.position;
  c.look({ x: me.x, z: me.z, closer: RUNNING });
  const eye = c.focus;
  await c.until(() => { eye.x = me.x; eye.y = me.y; eye.z = me.z; return !AutoWalk.walking; }, 16, true);
  await c.wait(0.8); // it hops off
}

/** The new pen: the Linh Thú walks into it, the coin chest fills (~7 s, nothing to tap). */
async function pen(c) {
  await c.until(() => nestAt() && penJarAt(), 12, true);
  const n = nestAt(), jar = penJarAt(), an = firstBeast();
  if (!n || !jar) return; // (no pen up: nothing to show, the scenario goes on)
  c.look({ x: n.x * 0.35 + jar.x * 0.65, z: n.z * 0.35 + jar.z * 0.65, ...CLOSE });
  await c.wait(0.6);
  if (an) AnimalAI.runTo(an, n.x, n.z, 5);
  c.light.show({ at: () => c.at(jar, 1.2, 0.5), words: 'pen', say: true });
  for (let i = 0; i < 3; i++) { await c.wait(0.9); jiggle(); Sound.play('coin'); }
  if (an) { feel(an, 'loving'); hearts(an.g.position); }
  await c.wait(0.9);
  c.light.hide();
}

/** Sở Thú, said at the real gate: the camera on the portal, the hand on it, one line of what one does there (6 s, or her tap: it does not take her out). */
async function plaza(c) {
  const h = c.home, g = h.data.spots.gate;
  if (!g || !(gameData.plaza && gameData.plaza.open)) return; // (no portal: nothing to point at)
  const at = { x: h.origin.x + g.x, z: h.origin.z + g.z };
  c.look({ x: at.x, z: at.z, ...CLOSE });
  await c.wait(0.8);
  let hit = false;
  c.light.show({ at: () => c.at({ ...at, y: c.ground(at.x, at.z) }, 1.6, 1), words: 'plaza', tapped: () => { hit = true; } });
  await c.until(() => hit, 6, true);
  c.light.hide();
}

async function gift(c) {
  c.light.skipper.hidden = true; // (it is where a button comes out)
  await reveal(260);
  let got = null;
  c.onPaid = d => { got = d; };
  await Promise.all([c.done('gift'), giftBox(box => {
    c.onPaid = null;
    if (got) inBox(box, got);
  })]);
  popOut(QUEST);
  await c.wait(0.5);
  await first(c);
}

/** The scenario ends on the quest line: its first task is lit (a hint only: the line takes the tap itself and starts it); six seconds, or her tap. */
async function first(c) {
  const line = document.querySelector(QUEST);
  if (!line || !line.getClientRects().length) return;
  let hit = false;
  const mark = () => { hit = true; };
  line.addEventListener('pointerdown', mark, true);
  c.own(() => line.removeEventListener('pointerdown', mark, true));
  c.light.show({ at: () => c.el('[data-ui="hud-quest-tap"]'), words: 'first', pass: true });
  await c.until(() => hit, 6, true);
  c.light.hide();
}

/** The Đi săn button (the controls view's) and the quest line (the HUD view's). */
const HUNT = '[data-ui="ctl-hunt"]', QUEST = '[data-ui="hud-quest"]';

export const SCENES = { egg, pet, hunt, carry, pen, plaza, gift };
