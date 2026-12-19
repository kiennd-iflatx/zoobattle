/**
 * The fights acted out on game/brawl-fx and its fighters (./brawl-fx/fighter.js: the battle demo's choreography): the server decided
 * everything, this plays its script on the beasts walking beside the two (and the helpers' squads). A fight runs 15–30 s: the
 * squads run in to their rows, then both engage pair by pair (each beast spars by itself: chains of bites, rams, charges, stomps,
 * dives, spits, circling and bouncing, knocked sliding and tumbling by weight, the big blows bursting in the element), the script's
 * blows land as the big ones of the moment, a dust cloud swallows the lead pair round the lock (and any pair locked long enough),
 * the losers are knocked flying by the script's last blows and sit dizzy, the winners hop and cheer, then everybody goes home.
 * Only a fight near me (or mine) is drawn; the element bursts only for one near (LOUD_M) or mine; the others are only on the map.
 * My own fight: its beasts grow a little (GROW) and `mine()` says where it is (./camera.js eases the view there).
 * One frame: the script, the fighters' step, fx.update, fx.apply (after the game's poses).
 *   createShow({ root, quality, modelOf, me, onShake }) → { add(f), join(f, side), lock(f), frame(dt), mine(), busy(a), release(), stats(), dispose() }
 */
import { createBrawlFx } from '../brawl-fx/index.js';
import { createFighters } from '../brawl-fx/fighter.js';
import { kit } from '../../engine/kit.js';
import { Sound } from '../../audio/sound.js';
import { cardOf } from '@shared/creature-card';
import { worldNow } from '../server-clock.js';
import { t } from '../../i18n.js';
import { phaseAt, cloudOf, dueBlows, standOf, slotSpot, DRAW_M, AFTER_MS } from './rules.js';
import { brawlSound } from './sounds.js';

const LOUD_M = 18, GROW = 1.2, DIN = 'khia_din';
export const WORDS = ['khia.w_1', 'khia.w_2', 'khia.w_3', 'khia.w_4', 'khia.w_5'];
const pick = list => list[Math.floor(Math.random() * list.length)];

export function createShow({ root, quality, modelOf, me, onShake }) {
  const words = WORDS.map(k => t(k));
  const posOf = info => { const a = info && (info.victim || info.a || info.hitter); return a && a.g ? a.g.position : info && info.x !== undefined ? info : null; };
  const massOf = a => (a && a._khiaMass) || 1;
  let mineNow = false; // (the sound or shake of the fight being stepped: is it mine?)
  const fx = createBrawlFx({
    root, toonMat: kit.toonMat, quality,
    onSound: (name, info) => {
      const s = brawlSound(name), p = posOf(info);
      if (!s || !p) return;
      const v = info && info.victim; // a hit sounds by the weight of the one hit (k: a heavy one thuds lower)
      Sound.at(s, p.x, p.z, v ? { k: Math.max(0.6, Math.min(1.8, massOf(v))) } : undefined);
    },
    onShake: k => { if (mineNow && onShake) onShake(k); }, // (others' blows never shake my screen)
  });
  const ring = createFighters({ fx, quality });
  const runs = new Map(); // id → the fight's run
  let din = 0, dinAt = 0;

  /** Who is in it: each beast of each side's squad and helpers' squads, with its place. */
  function resolve(R) {
    const f = R.f, seen = new Set(), mine = isMine(f);
    for (let side = 0; side < 2; side++) {
      const owners = [f.sides[side].a, ...(f.helpers[side] || [])];
      R.slots[side] = [];
      owners.forEach((agent, k) => {
        const m = modelOf(agent), squad = (m && m._plazaSquad) || [];
        squad.forEach((a, i) => {
          if (!a || !a.g || !a.g.parent) return;
          seen.add(a);
          if (k === 0) R.slots[side][i] = a;
          if (!R.beasts.has(a)) {
            const c = cardOf(a.type) || null;
            const b = { side, i, n: squad.length, back: k ? 1 + (k - 1) * 0.5 : 0, helper: k > 0 };
            R.beasts.set(a, b);
            a.held = true;
            a._khiaMass = (c && c.base && c.base.mass) || 1;
            ring.enter(R.g, a, { side, mass: a._khiaMass, element: c ? c.element : null, role: c ? c.role : null, fly: !!(c && c.body && c.body.way === 'fly'),
              spot: slotSpot(R.stand, side, i, squad.length, b.back), face: R.stand.sides[1 - side] });
            if (mine) fx.grow(a, GROW);
          }
        });
      });
    }
    for (const a of [...R.beasts.keys()]) if (!seen.has(a)) { R.beasts.delete(a); free(a); } // (its owner left: it goes with them)
  }
  function free(a) { ring.leave(a); a.held = false; a.vel = 0; a.state = 'idle'; a._khiaMass = undefined; fx.release(a); }

  function add(f) {
    if (runs.has(f.id)) { runs.get(f.id).f = f; return; }
    const from = modelOf(f.sides[0].a), to = modelOf(f.sides[1].a);
    const stand = standOf(f, from && from.g.position, to && to.g.position);
    runs.set(f.id, { f, stand, g: ring.group({ x: stand.x, z: stand.z, words }), beasts: new Map(), slots: [[], []], lockCloud: false, lastT: worldNow(), drawn: false, ended: false, nextLook: 0 });
  }
  function join(f, side) {
    const R = runs.get(f.id);
    if (!R || !R.drawn) return;
    const s = R.stand.sides[side];
    fx.word(t('khia.reinforce'), s.x, 2.6, s.z, 1.15);
    Sound.at('khia_cheer', s.x, s.z, { gain: 0.6 });
    R.nextLook = 0;
  }
  function lock(f) { const R = runs.get(f.id); if (R) R.f = f; }

  /** Is this fight mine (I am a side or a helper)? */
  const isMine = f => { const m = me(); return m != null && (f.sides.some(s => s.a === m) || f.helpers.some(h => h.includes(m))); };
  const myDist = R => { const m = modelOf(me()), p = m && m.g && m.g.position; return p ? Math.hypot(p.x - R.stand.x, p.z - R.stand.z) : Infinity; };

  /** A script blow: the hitter runs in and lands it as the big blow of the moment (kind 2: the knock-out of a loser). */
  function play(R, h) {
    const [, side, hs, vs, kind] = h, u = R.slots[side][hs], v = R.slots[1 - side][vs], f = R.f;
    if (!u || !v || !u.g.visible || !v.g.visible) return;
    const word = Math.random() < (kind ? 0.75 : 0.35) ? pick(words) : null;
    ring.strike(R.g, u, v, {
      level: kind, word,
      onHit: () => { if (kind === 2) { fx.dizzy(v, Math.max(1, (f.endAt - worldNow() + AFTER_MS) / 1000)); ring.sit(v); } },
    });
  }

  function step(R, dt, now) {
    const f = R.f, ph = phaseAt(f, now);
    if (ph === 'gone') { finish(R); return false; }
    if (now >= R.nextLook) {
      R.nextLook = now + 400;
      const mine = isMine(f), d = myDist(R), want = mine || d < DRAW_M;
      if (!want && R.drawn) { for (const a of R.beasts.keys()) free(a); R.beasts.clear(); }
      R.drawn = want;
      R.mine = mine;
      ring.loud(R.g, mine || d < LOUD_M);
      if (want) resolve(R);
    }
    if (!R.drawn) { R.lastT = now; return true; }
    mineNow = R.mine;
    // run in to the rows first, then everyone engages
    ring.spar(R.g, ph === 'blows' || ph === 'cloud');
    // the lead pair (and who fights them) vanish into the dust round the lock: the suspense
    const [c0, c1] = cloudOf(f);
    if (ph === 'cloud' && !R.lockCloud && now >= c0 && now < c1) {
      const lead = [R.slots[0][0], R.slots[1][0]].filter(Boolean);
      for (const a of lead) ring.foe(a, lead.find(b => b !== a));
      R.lockCloud = !!ring.cloud(R.g, lead, Math.max(0.5, (c1 - now) / 1000)); // (a lead mid-blow: next frame)
    }
    for (const h of dueBlows(f, f.script, R.lastT, now)) play(R, h);
    if (ph === 'done' && !R.ended) {
      R.ended = true;
      if (f.win === 0 || f.win === 1) {
        const lose = 1 - f.win;
        for (const [a, b] of R.beasts) {
          if (b.side === lose) { fx.dizzy(a, AFTER_MS / 1000 + 0.4); ring.sit(a); } else ring.cheer(a);
        }
        const w = R.stand.sides[f.win], l = R.stand.sides[lose];
        fx.word(t('khia.win'), w.x, 2.4, w.z, 1.3); fx.word(t('khia.loss'), l.x, 2.2, l.z, 1.1);
        Sound.at('khia_cheer', w.x, w.z); Sound.at('khia_boo', l.x, l.z, { gain: 0.8 });
      }
    }
    R.lastT = now;
    return true;
  }
  function finish(R) {
    for (const a of R.beasts.keys()) free(a);
    R.beasts.clear();
    ring.drop(R.g);
    runs.delete(R.f.id);
  }

  /** The din of the fights near me: a noise bed that swells with the blows (4 times a second). */
  function dinStep(now) {
    if (now < dinAt) return;
    dinAt = now + 250;
    let lv = 0;
    for (const R of runs.values()) if (R.drawn) { const d = R.mine ? 0 : myDist(R); lv = Math.max(lv, Math.min(1, ring.heat(R.g) / 5) * Math.max(0, 1 - d / DRAW_M)); }
    if (lv > 0.02) { din = lv; Sound.bed(DIN, lv, { lo: 420, hi: 1500, min: 0.012, max: 0.085 }); } else if (din) { din = 0; Sound.bed(DIN, null); }
  }

  return {
    add, join, lock,
    /** Once a frame, after the game's poses. */
    frame(dt) {
      const now = worldNow();
      for (const R of [...runs.values()]) step(R, dt, now);
      ring.step(dt);
      fx.update(dt);
      fx.apply();
      dinStep(performance.now());
    },
    /** My own fight now ({ x, z, done }), or null: the camera eases toward it. */
    mine() {
      for (const R of runs.values()) if (R.drawn && R.mine) return { x: R.stand.x, z: R.stand.z, done: phaseAt(R.f, worldNow()) === 'done' };
      return null;
    },
    /** The beasts in fights now (the bandage look leaves them alone). */
    busy: a => !!a.held && [...runs.values()].some(R => R.beasts.has(a)),
    has: id => runs.has(id),
    /** The fight's run (its stand, phase, beasts by side), for the people round it (./crowd.js). */
    runs: () => runs,
    /** Words of the show compiled once (their pictures are made the first time: done here, off screen, at the entry of Sở Thú). */
    warm() { for (const w of [...words, t('khia.win'), t('khia.loss'), t('khia.reinforce'), 'x3']) for (let i = 0; i < 2; i++) fx.word(w, 0, -60, 0, 1); },
    release() { for (const R of [...runs.values()]) finish(R); if (din) { din = 0; Sound.bed(DIN, null); } },
    stats: () => ({ fights: runs.size, ...fx.stats(), ...ring.stats() }),
    dispose() { this.release(); fx.dispose(); },
  };
}
