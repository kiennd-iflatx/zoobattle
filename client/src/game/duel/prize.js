/**
 * Two clips of the hunt: a beast robs a bare board (`rob`), a beast of the foe's is carried off (`raid`), and the victory where the winner
 * keeps one of the beasts carried (`victory`): their cards lie in a row on the result screen (result.js), one is tapped, it is the player's.
 */
import gameData from '@shared/game-data';
import { beastCard } from '@shared/duel/cards';
import { starProgress } from '@shared/duel/homes';
import { E } from './clock.js';
import { board } from './result.js';
import { nameOf, pictureOf } from './pics.js';
import { snd, call } from './sounds.js';
import { t } from '../../i18n.js';

const FLAT = -Math.PI / 2;

/** `ev` rob: over to the other side, an egg back. */
export async function rob(show, ev) {
  const { table, clock, hud } = show, c = show.board[ev.side][ev.from], T = show.T.rob, foe = 1 - ev.side, from = hud.plateAt(foe);
  if (c) {
    const a = table.slot(ev.side, ev.from), b = table.slot(foe, ev.from);
    await c.move(clock, { y: 0.5, s: 1.1 }, T * 0.3, { ease: E.out });
    snd('duel_dash');
    await c.move(clock, { z: a.z + (b.z - a.z) * 0.9, y: 0.6 }, T * 0.4, { ease: E.in });
    show.fx.puffs(b.x, b.z, { count: 8, spread: 0.8, base: 0.05, y: 0.1, rise: 0.4, color: 0xe8d2a6, dur: 0.5 });
    show.stage.kick(0.05);
    c.move(clock, { ...a, s: 1 }, T * 0.5);
  }
  snd('duel_egg');
  hud.eggs(foe, ev.foe);
  for (let i = 0; i < ev.n; i++) hud.flyEgg(from.x, from.y, ev.side, 620 / show.speed);
  await clock.wait(640);
  hud.eggs(ev.side, ev.now);
}

/** `ev` raid: the foe's home is bare; a beast darts in and a beast of its hand (or the top of its deck) is carried off (the `carry` after it files the cage). */
export async function raid(show, ev) {
  const { table, clock, hud, stage } = show, c = show.board[ev.side][ev.from], T = show.T.raid, foe = 1 - ev.side;
  hud.say(t('duel.raid'), ev.side ? 'fire' : 'gold', T * 1.1);
  snd('alarm');
  const taken = ev.deck === null ? show.fromHand(foe, ev.card) : null;
  if (ev.deck !== null) show.pile(foe, ev.deck);
  const a = table.slot(ev.side, ev.from), b = table.slot(foe, ev.from);
  if (c) {
    await c.move(clock, { x: a.x, z: a.z + (b.z - a.z) * 0.9, y: 0.6, s: 1.1 }, T * 0.4, { ease: E.in });
    show.fx.puffs(b.x, b.z, { count: 8, spread: 0.8, base: 0.05, y: 0.1, rise: 0.4, color: 0xe8d2a6, dur: 0.5 });
    stage.kick(0.05);
  }
  const back = c ? c.move(clock, { ...a, s: 1 }, T * 0.5) : Promise.resolve();
  let fly = Promise.resolve();
  if (taken) {
    taken.set(ev.card);
    const plate = hud.plateAt(ev.side), goal = stage.groundAt('board', plate.x, plate.y);
    show.layHands(200);
    snd('pop');
    fly = taken.move(clock, { x: goal.x * 0.9, z: goal.z * 0.95, y: 0.9, pitch: FLAT, flip: 0, s: 0.62 }, T * 0.5, { ease: E.both }).then(() => show.dropCard(taken));
  }
  await Promise.all([back, fly]);
}

/**
 * @param {{ ids: string[], coins: number, xp: number, say?: string, have?: () => Object<string, number> | null, onHave?: (fn: () => void) => void }} won the beasts to choose from, what the match paid, the copies owned of each (they come a moment after the end)
 * @param {(id: string) => Promise<{ stars: number, fresh: boolean } | null>} take
 * @returns the beast that comes home (null when the screen was closed)
 *
 * The chooser is the duel-end view (ui/duelend-view.js) fed through result.js: the phase says where we are (ask, taking, carried), the view draws
 * the fly-in, the chosen card growing, the star row and the coins flying; this file keeps the game's part: the sounds, the server's answer, the chips.
 */
export async function victory(show, won, take) {
  const { clock } = show, n = won.ids.length;
  const res = board(show, { won: true, pick: true, coins: won.coins, xp: won.xp, parts: won.parts, say: won.say });
  // each beast is a kit card (its picture, rarity, element, stars) with its name and, on it, what the pick brings; `one` = the newcomer's guide finds it (class dz-one)
  const rows = won.ids.map(id => {
    const c = beastCard(gameData, id) || { id, kind: 'beast' };
    return { id, name: nameOf(id), pic: pictureOf(c, 'dw-img'), rarity: c.rarity, el: c.el, stars: c.stars | 0, one: true, chip: { kind: '', text: '' }, done: false };
  });
  const shown = () => rows.map(({ id, name, pic, rarity, el, stars, one, chip }) => ({ id, name, pic, rarity, el, stars, one, chip }));
  // what the pick brings, one chip: (mới) after the name (not owned yet), +1 · 3/4 (a copy), ★2 (a copy that is the next star), ★5 🪙 (past the last star); the copies owned come from the server a moment after the end (op 'have')
  const fill = () => {
    const have = won.have && won.have();
    if (!have) return;
    let changed = false;
    for (const x of rows) {
      if (x.done) continue;
      const own = have[x.id] | 0;
      x.done = true; changed = true;
      if (own < 1) { x.chip = { kind: 'new', text: '' }; continue; }
      const was = starProgress(gameData.duel, own), now = starProgress(gameData.duel, own + 1), up = !was.max && now.stars > was.stars;
      x.chip = was.max ? { kind: 'spare', text: t('duel.pickSpare') } : up ? { kind: 'up', text: t('duel.pickCopyUp', { star: now.stars }) } : { kind: 'copy', text: t('duel.pickCopy', { have: own + 1, goal: now.goal }) };
    }
    if (changed) res.set({ beasts: shown() });
  };
  const chosen = new Promise(done => { res.onPick = done; });
  fill();
  res.set({ beasts: shown() });
  if (won.onHave) won.onHave(fill);
  rows.forEach((x, i) => clock.wait(120 + i * 110).then(() => { if (!res.dead) snd('pop'); }));
  await clock.wait(480 + n * 110);
  const id = await chosen;
  res.stage = 'taking';
  res.set({ phase: 'taking', picked: id }); // (shown picked until the server has answered: the others fade, no second tap)
  snd('success'); call(id);
  const got = await take(id);
  for (const x of rows) x.one = false; // (nothing is left to choose: the newcomer's guide waits for them to be gone)
  if (res.dead) return null;
  res.set({ beasts: shown() });
  // it grows to the middle, struggles a few beats to a rising lead-in (the view draws it; the notes are ours, carry.js)
  res.stage = 'carried';
  res.set({ phase: 'carried', got: got ? { ...got } : null, keepsLine: !!(got && got.knows), carriedWord: null }); // (no big word over the card: the light "(mới)" and the chip say it, owner 12-15)
  const { signing } = await import('./carry.js');
  await signing(show, { coins: won.coins });
  await clock.wait(500);
  return id;
}
