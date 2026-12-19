/**
 * Thú Hoang (FEATURES.wildBeast), the part that is always there and small: the quest line counts down to the beast's hour
 * ("Thú Hoang ở Sân Khấu: 3:12", "· Chưa có!" when it is one I lack; a tap walks to the gate at home, to the stage in Sở Thú),
 * and the Sân Khấu is drawn in Sở Thú (game/show-stage.js: its builder). No button of its own. The fight's view (./fight.js:
 * the beast, ĐÁNH / CHIÊU, its HUD) is downloaded the first time one stands in Sở Thú. Server: server/src/wild-beast (MSG.WILD).
 */
import gameData from '@shared/game-data';
import { nextSlot, phaseOf, clockOf } from '@shared/wild-beast';
import { venueOf } from '@shared/show-stage';
import { MSG } from '@shared/protocol';
import { Network } from '../../network.js';
import { Profile } from '../profile-state.js';
import { getWorld } from '../state.js';
import { zooMap } from '../map-model.js';
import { Quest, inZoo } from '../homequest/state.js';
import { walk } from '../homequest/go.js';
import * as Hooks from '../feature-hooks.js';
import { fresh } from '../../fresh-import.js';
import { t, textOf } from '../../i18n.js';

export const loadFight = fresh(() => import('./fight.js'));
const loadBanner = fresh(() => import('./banner.js')); // (the last round's best fighter, hung at the stage)

{
  const W = () => gameData.wildBeast;
  let soon = null;    // MSG.WILD 'soon' of this room: { key, at, endAt, species, has }
  let fight = null;   // ./fight.js, once loaded
  let early = [];     // its messages that came before it loaded (a late joiner's 'start' comes with the join)
  let live = false;   // the line has a row of the beast now (it ticks every second)
  let here = false;   // the room joined last is one of Sở Thú
  let on = null;      // { endAt } while a round is on in this room (the line says so)
  let watchNote = null; // the server's word to one busy in a match or a race: the beast is here, they only watch (until their game ends)
  let over = null;    // the key of the slot whose round is over here (the line says nothing more of it)

  Network.on('onWild', d => {
    if (!d) return;
    if (d.op === 'soon') { soon = d; Quest.poke(); }
    if (d.op === 'busy') { watchNote = d.notice || null; Quest.poke(); }
    if (d.op === 'role' && d.role === 'fight') { watchNote = null; Quest.poke(); }
    if (d.op === 'banner' || (d.op === 'end' && d.banner)) loadBanner().then(m => m.setBanner(d.banner || d)).catch(e => console.error(e));
    if (d.op === 'start') loadBanner().then(m => m.setBanner(null)).catch(e => console.error(e)); // (it comes down as the next round starts)
    if (d.op === 'start') on = { endAt: Date.now() + (d.fightIn || 0) + (d.end || 0) };
    if (d.op === 'end') { on = null; watchNote = null; over = soon ? soon.key : (nextSlot(Date.now(), gameData) || {}).key; Quest.poke(); }
    if (fight) { try { fight.wild(d); } catch (e) { console.error('wild', e); } return; }
    if (d.op === 'result' || d.op === 'start' || early.length) early.push(d);
    if (d.op === 'result' || d.op === 'start') loadFight().then(m => { fight = m; const was = early; early = []; for (const x of was) m.wild(x); }).catch(e => console.error(e));
  });
  Network.on('onJoined', data => {
    soon = null; early = []; on = null; watchNote = null;
    if (fight) fight.reset();
    here = !!(data && data.meta && data.meta.plaza);
    Quest.poke();
    if (here) devCall();
    if (here) loadFight().then(m => { fight = m; Network.whenJoined(() => { const was = early; early = []; for (const x of was) m.wild(x); }); }).catch(e => console.error(e));
  });

  // developers' link (?wild | ?wild=<species>): on the first Sở Thú room the beast is called now with 6 helpers, once per page load;
  // at home the player is sent to Sở Thú (the server refuses 'dev' where debug tools are off)
  const flag = new URLSearchParams(location.search).get('wild');
  let called = false;
  const devCall = () => {
    if (flag === null || called) return;
    called = true;
    Network.send(MSG.WILD, { op: 'dev', helpers: 6, ...(flag ? { species: flag } : {}) });
  };
  if (flag !== null) {
    let sent = false;
    Profile.on(p => {
      if (!p || sent) return;
      sent = true;
      setTimeout(() => {
        if (here || called) return;
        Network.send(MSG.PLAZA, { op: 'go' }); // (the plaza plug-in loads the zoo when the room it joins is Sở Thú)
      }, 2500);
    });
  }

  /* ── The quest line's row of the moment ─────────────────── */
  const stage = () => venueOf({ objects: zooMap.stamps || [] });
  const toStage = () => { const st = stage(); if (st) walk(st.cx, st.cz + st.fenceA - 2); };
  const toGate = () => { const w = getWorld(), p = w && w.points && w.points.find(q => q.kind === 'plaza_gate'); if (p) walk(p.x, p.z); };
  Hooks.define('wild.go', () => toStage()); // (the quest line's task "fight Thú Hoang": to the stage)
  Quest.addLive(() => {
    if (!W().open || (fight && fight.busy())) return null;
    // this room's own word first (the server chose the beast for who is here, and may have called it early), else the hours
    const now = Date.now(), told = inZoo() && soon && now < soon.endAt ? soon : null;
    const slot = told || nextSlot(now, gameData);
    if (inZoo() && !on && slot && slot.key === over) return null;
    if (watchNote && on && now < on.endAt) return { what: 'live', icon: 'arena', text: textOf(watchNote), two: true, urgent: false, run: () => toStage() }; // (busy: watching only)
    const ph = inZoo() && on && now < on.endAt ? 'on' : phaseOf(now, slot, W());
    if (!ph) return null;
    const sp = told && gameData.spirits.species[told.species];
    const clock = clockOf(ph === 'soon' ? slot.at - now : ((on && on.endAt) || slot.endAt) - now);
    let text = sp ? t(ph === 'soon' ? 'wild.lineSoonName' : 'wild.lineOnName', { name: sp.name, clock }) : t(ph === 'soon' ? 'wild.lineSoon' : 'wild.lineOn', { clock });
    if (sp && !told.has) text += ` · ${t('wild.isNew')}`;
    return { what: 'live', icon: 'arena', text, two: true, urgent: ph === 'on', run: () => (inZoo() ? toStage() : toGate()) }; // (two: may wrap, never cut: the clock and "Chưa có!" are the point)
  });
  setInterval(() => { const o = !!Quest.live(); if (o || live) Quest.poke(); live = o; }, 1000);
}
