/**
 * Khoảnh khắc Sở Thú (server/src/moment), the part that is always there and small: the quest line says what is on ("Cánh cụt
 * diễu hành! Chạy theo đoàn · 0:42", a tap walks there) while a moment runs in the room and I have not joined it. No panel and
 * no button of its own. The picture of the moment (./view.js: penguins, monkeys and peels, the spray, the swarm) is downloaded
 * the first time one starts. Messages: MSG.MOMENT (start / upd / end / joined).
 */
import { Network } from '../../network.js';
import { Quest, inZoo } from '../homequest/state.js';
import { walk } from '../homequest/go.js';
import * as Hooks from '../feature-hooks.js';
import { fresh } from '../../fresh-import.js';
import { t } from '../../i18n.js';
import { Multiplayer } from '../../multiplayer.js';
import { app } from '../player.js';
import { fxRing } from '../fx.js';
import { Sound } from '../../audio/sound.js';
import { sfxText, rewardPop } from '../../ui/sfx-text.js';
import { newState, apply, shown } from './progress.js';

const loadView = fresh(() => import('./view.js'));

{
  let on = null;      // { kind, endAt, f: [x, z], joined } while a moment runs in this room
  let view = null;    // ./view.js, once loaded
  let early = [];     // its messages that came before it loaded
  let ticking = false;
  const mine = newState(), nowS = () => performance.now() / 1000;
  let ringAt = 0;

  // Kinds with things to pick up (peels, light spots): the line walks to the nearest one and is hidden when none is left.
  const PICK = { banana: 'pl', fireflies: 'sp' };
  const nearest = () => {
    const p = app.player && app.player.g && app.player.g.position, pts = on && on.pts;
    if (!p || !pts || !pts.length) return null;
    let best = null, bd = Infinity;
    for (const q of pts) { const d = Math.hypot(q[0] - p.x, q[1] - p.z); if (d < bd) { bd = d; best = q; } }
    return best;
  };
  const toIt = () => { if (!on) return; const q = PICK[on.kind] ? nearest() : on.f; if (q) walk(q[0], q[1]); };
  Hooks.define('moment.go', toIt);
  Hooks.define('moment.now', () => (on && Date.now() < on.endAt ? (() => { const q = PICK[on.kind] && nearest() || on.f; return { kind: on.kind, x: q[0], z: q[1] }; })() : null)); // (the Sở Thú map pulses it)

  /** The one answer to "did it count": the reward over my head (coins by formatGain, XP, the moment's name), its sound; a smaller share or an already-paid one says so. */
  function showJoined(d) {
    const me = app.player;
    if (!me) return;
    Sound.play('success', { gain: 0.6 });
    if (d.again) { sfxText(me, t('moment.again'), 'leaf'); return; }
    const name = t(`moment.name_${d.kind}`);
    if (!rewardPop(me, { coins: d.gain || 0, xp: d.xp || 0, reason: t('moment.joined_in', { name }) })) sfxText(me, t('moment.joined'), 'sun');
    if (d.full) setTimeout(() => sfxText(me, t('moment.full', { pct: d.pct }), 'leaf', 2.9), 900);
  }

  Network.on('onMoment', d => {
    if (!d) return;
    apply(mine, d, nowS());
    if (d.op === 'joined') showJoined(d);
    if (d.op === 'end' && on && !on.joined && inZoo()) { if (app.player) sfxText(app.player, t('moment.over'), 'leaf'); } // (it ended and I did not take part: said once, no reward)
    if (d.op === 'prog') { const g = app.player && app.player.g; if (g && nowS() - ringAt > 0.5) { ringAt = nowS(); fxRing(g.position.x, g.position.z, { color: 0xffe27a, from: 0.4, to: 1.3, dur: 0.6 }); } }
    if (d.op === 'prog') { Quest.poke(); return; }
    if (d.op === 'start') on = { kind: d.kind, endAt: Date.now() + d.sec * 1000, f: d.f, joined: false, pts: [] };
    else if (on && d.op === 'upd') on.f = d.f;
    if (on && d.kind === on.kind && PICK[on.kind] && d[PICK[on.kind]]) { // [id, x, z, …] → [[x, z], …]
      const a = d[PICK[on.kind]]; on.pts = [];
      for (let i = 0; i + 2 < a.length + 0; i += 3) on.pts.push([a[i + 1], a[i + 2]]);
    }
    else if (d.op === 'joined' && on) on.joined = true;
    else if (d.op === 'end') on = null;
    Quest.poke();
    if (view) { try { view.moment(d); } catch (e) { console.error('moment', e); } return; }
    if (d.op === 'start' || early.length) early.push(d);
    if (d.op === 'start') loadView().then(m => { view = m; const was = early; early = []; for (const x of was) m.moment(x); }).catch(e => console.error(e));
  });
  Network.on('onJoined', () => { on = null; early = []; if (view) view.reset(); Quest.poke(); });

  Quest.addLive(() => {
    if (!inZoo() || !on || on.joined || Date.now() >= on.endAt) return null;
    if (PICK[on.kind] && !on.pts.length) return null; // nothing left to pick up: no line
    const s = Math.max(0, Math.ceil((on.endAt - Date.now()) / 1000));
    const line = t(`moment.line_${on.kind}`, { clock: `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` }), p = shown(mine, nowS());
    return { what: 'live', icon: 'star', text: p ? `${line} · ${t('moment.prog', p)}` : line, two: true, run: toIt };
  });
  setInterval(() => { if (on) { ticking = true; Quest.poke(); } else if (ticking) { ticking = false; Quest.poke(); } }, 1000);
}
