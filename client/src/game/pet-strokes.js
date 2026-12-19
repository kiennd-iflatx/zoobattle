/**
 * Vuốt ve "càng bấm càng có tiền" (server: server/src/pet-strokes.js, game-data rewards.petStroke, shared/pet-stroke).
 * "Vuốt ve" on an animal opens a stroke session in the care HUD (ui/care-hud.js): focus mode, a big round
 * "VUỐT!" thumb button bottom right with a ring that fills towards the animal's limit (leaf → sun → roof), a small ✕ beside it,
 * the mood face and the running coin pill over the animal's head, the camera a little closer. Each tap or Space press is one
 * stroke; holding does nothing. No rhythm: tap
 * as fast as you like, every stroke counts (the server allows one per minGapMs). Each stroke knocks a few coins
 * out of the animal that scatter, bounce and lie on the ground (CoinJuice.drop); a quick run builds a combo, now
 * and then a stroke is golden (a burst). The animal's patience is hidden, but its mood shows: happy → uneasy
 * (a small "hừm" puff) → annoyed (it puffs up, grumbles): stop in time, or it SLAPS (Comedy.slap, spinning on
 * the spot: the victim is never moved) and only a part of the coins fly in. Stop tapping for a second (or walk
 * away, or press Xong) and every coin on the ground flies in a stream into the HUD counter (CoinJuice.collect).
 * The strokes go to the server as they happen (PET_TAPS), which judges them and pays once.
 */
import gameData from '@shared/game-data';
import { MSG } from '@shared/protocol';
import { fadeOf, flowMult, goldenAt, moodOf } from '@shared/pet-stroke';
import { Network } from '../network.js';
import { app, Player } from './player.js';
import { Sound } from '../audio/sound.js';
import { sfxText } from '../ui/sfx-text.js';
import { fxRing, fxPuffs, fxStars } from './fx.js';
import { coinBurst } from './coin-burst.js';
import { CoinJuice } from './coin-juice.js';
import { Comedy } from './comedy/index.js';
import { slapBeats } from './comedy/comedy-rules.js';
import { CareHud } from '../ui/care-hud.js';
 // (loaded only when a feature is switched on)
import { formatGain } from '../ui/big-number.js';
import { Settings } from './settings.js';

import { t as tt } from '../i18n.js';
import { ti } from '../ui/input-text.js';
const C = gameData.rewards.petStroke;
const S = { s: null, el: null, timer: 0, ending: null, ghost: null };
const FIRST_TAP_MS = 8000;   // a session nobody strokes in ends by itself
const ASK_MS = 4000;         // a start nobody answered in this long may be asked again
const END_WAIT_MS = 1800;    // the end's answer is late: ask once more, then let the coins on the ground go
const SEND_EVERY_MS = 140;   // strokes go out in small batches (≤ 7 messages a second)
let _UI = null;
export function setPetUI(UI) { _UI = UI; }
const toast = t => { if (_UI && _UI.toast) _UI.toast(t); };
const now = () => performance.now();
const calm = () => !!Settings.get('reduceMotion');
const buzz = (p) => { try { if (navigator.vibrate && !calm()) navigator.vibrate(p); } catch (_) { /* no haptics here */ } };

/** "Vuốt ve" on an animal (animal-actions.js): ask the server to open a session. */
export function beginStrokes(animal) {
  // one request at a time: a second tap while the first is on its way (the animal still trotting over, the answer not back)
  // must not open a second session, whose id the strokes would then miss
  if (!animal || S.s || S.ending || (S.pending && now() - S.askedAt < ASK_MS)) return;
  S.pending = animal; S.askedAt = now();
  Network.send(MSG.PET_START, { species: animal.type });
}

/** GAME_RESULT 'pet_start' / 'pet_strokes' (multiplayer.js). */
export function onPetResult(op, r) {
  if (op === 'pet_start') {
    const an = S.pending; S.pending = null;
    if (!r.ok) { if (r.reason) toast(r.reason); return; }
    if (S.s && S.s.id === r.id) return; // the same session said twice
    if (!an) return;
    S.s = {
      id: r.id, an, species: r.species, seed: r.seed | 0, t0: now(), taps: [], pend: [], lastSend: 0, run: 0, combo: 1, per: r.perStroke,
      marks: { uneasyAt: r.uneasyAt, grumbleAt: r.grumbleAt }, mood: 0, idle: (r.idleEndMs || C.idleEndMs), max: (r.maxSec || C.maxSec) * 1000, est: 0, golden: 0,
    };
    show();
    return;
  }
  if (op === 'pet_strokes') {
    // an answer of a session that is not mine any more (an older one closed late): never closes the one in hand
    const mine = (S.s && S.s.id === r.id) || (S.ending && S.ending.id === r.id);
    if (r.id !== undefined && !mine) return;
    // the slap can come in the middle of the session (the server judged the strokes as they came): close the card first
    if (S.s) { hide(); S.ending = S.s; S.s = null; }
    finish(r);
  }
}

/** Where the care HUD's tag stands: just over the animal's head. */
const headOf = an => { const p = an.g.position; return { x: p.x, y: p.y + (an.r || 0.6) * 1.6 + 0.7, z: p.z }; };
/** The camera frames the animal and me, a little closer than usual. */
function focusOf(an) {
  const me = app.player;
  if (!an || !an.g || !me || !me.g) return null;
  const a = an.g.position, b = me.g.position;
  return { x: a.x * 0.6 + b.x * 0.4, y: 0.8, z: a.z * 0.6 + b.z * 0.4, closer: 1.35 };
}

function show() {
  hide();
  const an = S.s.an;
  // one press = one stroke: nothing strokes by itself (no hold loop, no key repeat), so coins come only from taps
  S.el = CareHud.open({ kind: 'pet', label: tt('play.vuot'), sub: tt('play.bamNhanh'), hint: ti('play.spaceVuot'), anchor: () => (an && an.g ? headOf(an) : null), focus: () => focusOf(an),
    onDown: () => stroke(), onClose: () => end() });
  // Space (each press, a held key's repeats do not count) strokes; Esc ends
  S.key = (e) => { if (e.code === 'Space') { e.preventDefault(); e.stopPropagation(); if (!e.repeat) stroke(); } else if (e.code === 'Escape') end(); };
  window.addEventListener('keydown', S.key, true);
  S.timer = setInterval(tick, 100);
  countText();
}
function hide() {
  clearInterval(S.timer);
  if (S.key) window.removeEventListener('keydown', S.key, true);
  S.key = null;
  if (S.el) S.el.close();
  S.el = null;
}
/** Space presses still coming in (a held or hammered key) must not start a bench or a stall the moment the session closes. */
function swallowKeys(ms) {
  if (S.ghost) window.removeEventListener('keydown', S.ghost, true);
  S.ghost = (e) => { if (e.code === 'Space') { e.preventDefault(); e.stopPropagation(); } };
  window.addEventListener('keydown', S.ghost, true);
  setTimeout(() => { if (S.ghost) window.removeEventListener('keydown', S.ghost, true); S.ghost = null; }, ms);
}
/** The care HUD after a stroke: coins on the animal, its mood, the ring towards its limit, the combo on the button. */
function countText() {
  if (!S.el || !S.s) return;
  const s = S.s, m = s.marks || {};
  const limit = Math.max(1, (m.grumbleAt || 12) + 2); // the ring is full a little past the grumble mark (the patience stays hidden)
  S.el.set({
    coins: s.taps.length ? `${formatGain(s.est)} 🪙` : null, mood: s.mood, ring: s.taps.length / limit,
    tone: s.mood === 2 ? 'roof' : s.mood === 1 ? 'sun' : 'leaf', on: s.combo > 1,
    sub: s.combo > 1 ? `COMBO ×${s.combo}` : s.mood === 2 ? tt('play.dungThoi') : tt('play.bamNhanh'),
  });
}

/** Coins a stroke knocks out: more with a combo; a golden one bursts. */
const coinsOf = (combo, gold) => (gold ? 9 : 2 + (combo > 1 ? 1 : 0) + (combo >= 3 ? 1 : 0));

/** One stroke: coins fall out now; the time goes to the server in a batch; the number shown is a guess the server settles. */
function stroke() {
  const s = S.s;
  if (!s) return;
  const t = Math.round(now() - s.t0);
  if (t > s.max) return; // past the longest session: the server counts nothing more
  const last = s.taps[s.taps.length - 1];
  if (last !== undefined && t - last < C.minGapMs) { if (S.el) S.el.pop(); return; } // faster than a hand strokes (max ~10 a second): the ring still answers, never a dead tap
  const i = s.taps.length;
  s.run = last !== undefined && t - last <= C.flowMs ? s.run + 1 : 0;
  const m = flowMult(s.run, C);
  if (m > s.combo) { Sound.play('combo_up'); if (s.an.g) sfxText(s.an, `COMBO ×${m}!`, 'sun'); }
  s.combo = m;
  s.taps.push(t); s.pend.push(t);
  const gold = goldenAt(s.seed, i, C);
  // honest number: only the strokes before the animal's grumble mark are sure to be paid (its patience is never less than that);
  // past it the guess stops growing and no more coins fall (the next ones may well end in a slap)
  const sure = i < (s.marks.grumbleAt || 0);
  if (sure) s.est += s.per * fadeOf(i, C) * m * (gold ? C.goldenMult : 1);
  if (gold) s.golden++;
  const an = s.an;
  Sound.play('pet_stroke', { combo: Math.min(12, s.run) });
  buzz(gold ? [10, 30, 14] : 6);
  if (an && an.g && an.g.visible) {
    const p = an.g.position, top = (an.r || 0.6) * 1.6 + 0.4;
    if (sure) CoinJuice.drop(an, coinsOf(m, gold), { gold });
    if (gold) {
      Sound.play('gold_stroke'); sfxText(an, tt('play.vang'), 'sun');
      if (!calm()) { fxRing(p.x, p.z, { color: 0xffd23f, from: 0.3, to: 2.2, dur: 0.5 }); fxStars(an, 0.8, top); }
    }
    an.g.scale.y = 0.93; setTimeout(() => { if (an.g) { an.g.scale.y = 1; an.g.scale.x = 1; an.g.scale.z = 1; } }, 90);
    moodStep(s, an);
  }
  flush(false);
  countText();
  if (S.el) S.el.pop();
}

/** The animal's mood follows the strokes it has had (the marks come from the server, never the patience itself). */
function moodStep(s, an) {
  const mood = moodOf(s.taps.length, s.marks);
  const p = an.g.position, top = (an.r || 0.6) * 1.6 + 0.3;
  if (mood > s.mood) {
    s.mood = mood;
    if (mood === 1) { sfxText(an, tt('play.hum'), 'roof'); if (!calm()) fxPuffs(p.x, p.z, { count: 3, y: top, spread: 0.3, color: 0xe6d6b8, dur: 0.5, rise: 0.5 }); }
    if (mood === 2) { Sound.play('grumble'); Sound.bark(an.type, 'angry'); sfxText(an, tt('play.hu4'), 'roof'); }
  }
  if (s.mood === 2) { // puffed up and twitching with every stroke it cannot stand
    an.g.scale.x = 1.06; an.g.scale.z = 1.06;
    if (!calm()) fxPuffs(p.x, p.z, { count: 2, y: top, spread: 0.25, color: 0xd9a08a, dur: 0.4, rise: 0.4 });
  }
}

/** Send the strokes not sent yet: at once when the last batch is old enough, else on the next batch time. */
function flush(final) {
  const s = S.s;
  if (!s || !s.pend.length) return;
  const wait = SEND_EVERY_MS - (now() - s.lastSend);
  if (!final && wait > 0) { if (!s.flushT) s.flushT = setTimeout(() => { s.flushT = 0; flush(false); }, wait); return; }
  s.lastSend = now();
  Network.send(MSG.PET_TAPS, { id: s.id, taps: s.taps }); // ALL strokes so far: the server keeps the longest list, a lost batch costs nothing
  s.pend = [];
}

function tick() {
  const s = S.s;
  if (!s) return;
  const me = app.player;
  // walking away ends it (the animal may wander in its pen: measured from where I stood)
  if (me && me.g && !s.at) s.at = { x: me.g.position.x, z: me.g.position.z };
  const far = !me || !me.g || Math.hypot(me.g.position.x - s.at.x, me.g.position.z - s.at.z) > 3;
  const t = now(), last = s.taps.length ? s.t0 + s.taps[s.taps.length - 1] : s.t0;
  const idle = s.taps.length ? t - last > s.idle : t - s.t0 > FIRST_TAP_MS;
  if (far || idle || t - s.t0 >= s.max) end();
}
function end() {
  const s = S.s;
  if (!s) return;
  hide();
  clearTimeout(s.flushT);
  swallowKeys(600);
  const sendEnd = () => Network.send(MSG.PET_END, { id: s.id, taps: s.taps });
  sendEnd();
  S.ending = s;
  S.s = null;
  // no answer: once more; still none: the coins on the ground go (the server pays what it judged, the purse shows it)
  clearTimeout(S.endT);
  S.endT = setTimeout(() => {
    if (S.ending !== s) return;
    sendEnd();
    S.endT = setTimeout(() => { if (S.ending === s) { S.ending = null; CoinJuice.discard(); } }, END_WAIT_MS);
  }, END_WAIT_MS);
}
function finish(r) {
  clearTimeout(S.endT);
  const s = S.ending; S.ending = null;
  const an = s && s.an;
  if (!r.ok || !r.strokes) { CoinJuice.discard(); return; }
  swallowKeys(600);
  const me = app.player;
  if (r.slap && an && me) {
    // too much: the animal slaps the player round on the spot (the player is never moved: nothing to get stuck in),
    // the pocket coins fly, and only a part of the coins on the ground gets counted
    buzz([70, 40, 110]);
    const close = an.g && Math.hypot(an.g.position.x - me.g.position.x, an.g.position.z - me.g.position.z) < 1.8;
    const still = { knock: 0, commit: false };
    Player.stun(me, slapBeats(calm()).total);
    if (close) Comedy.slap(an, me, { coins: 6, ...still });
    else Comedy.play({ v: 1, kind: 'slap', victim: 'me', species: an.type, coins: 6 }, { modelOf: () => me, opts: still });
    toast(tt('play.vuotQuaTayAn', { p0: formatGain(r.coins) }));
    if (r.coins > 0) setTimeout(() => { if (!CoinJuice.collect(r.coins, { keep: C.slapKeep })) coinBurst(an, r.coins); }, 900);
    else CoinJuice.discard();
    return;
  }
  if (an && r.coins > 0 && !CoinJuice.collect(r.coins)) coinBurst(an, r.coins);
  if (an && an.g && r.coins > 0) sfxText(an, `+${formatGain(r.coins)}`, 'sun'); // the bubble settles to the real pay
  if (an && an.g) sfxText(an, r.combo >= 3 ? tt('play.suongQua') : r.combo > 1 ? tt('play.thichQua') : tt('play.hihi'), 'leaf');
  Sound.bark(r.species, 'happy'); // (its own call, a happy chirp on top)
  if (r.robot) toast(tt('play.nhipDeuNhuMay'));
}
export function resetStrokes() { hide(); clearTimeout(S.endT); clearTimeout(S.s && S.s.flushT); S.s = null; S.pending = null; S.ending = null; CoinJuice.discard(); }
