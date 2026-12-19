/**
 * Cà khịa, the screen's plug-in (server: server/src/ca-khia, MSG.KHIA; rules docs/nana/luat-choi.md "Cà khịa"). Always here and
 * small: the messages, the Cà khịa section at the end of the Tương tác card (ui/playtogether.js section: tap = the fight starts at
 * once, no asking), the result notice (./note.js), the Danh hiệu and Lịch sử tabs of the Xã hội panel (./panel.js, through the
 * hook 'friends.tabs' of game/home-friends/panel.js; "Xem lịch sử" on a result opens it there: hook 'friends.open'), the hook other parts ask
 * (`khia.fights` the live fights: Sở Thú's map). The show itself (brawl-fx, the bandage look, titles over heads, the "Giúp" buttons,
 * sounds) is ./world.js, downloaded the first time one is in Sở Thú, or in a home whose owner (me, or the one I visit: op 'home') is bandaged.
 * The bandage shows only in the world (Sở Thú, homes), never on the duel's cards. Remove it: this folder and its line in main.ts (server/src/ca-khia/plugin.js lists the rest).
 */
import { MSG } from '@shared/protocol';
import { Network } from '../../network.js';
import { Multiplayer } from '../../multiplayer.js';
import { PlayTogether } from '../../ui/playtogether.js';
import { UI } from '../../ui/hud.js';
import { Auth } from '../../auth.js';
import { Sound } from '../../audio/sound.js';
import * as Hooks from '../feature-hooks.js';
import { worldNow } from '../server-clock.js';
import { fresh } from '../../fresh-import.js';
import { loadFeature } from '../../ui-packs/loader.js';
import { sectionOf, mapMarks, scriptFor } from './rules.js';
import { createSection } from './section.js';
import { S } from './state.js';
import { t } from '../../i18n.js';
import gameData from '@shared/game-data';

const loadWorld = fresh(() => import('./world.js'));
const loadPanel = fresh(() => import('./panel.js'));
const loadNote = fresh(() => import('./note.js'));
const send = msg => Network.send(MSG.KHIA, msg);
let world = null, panel = null, hist = null; // ./world.js, ./panel.js once here; my history as last heard

function wantWorld() {
  const t = worldNow();
  if (world || !(S.where === 'zoo' || (S.where === 'home' && S.me && S.me.band > t) || (S.where === 'visit' && S.home && S.home.band > t))) return;
  loadFeature('khia').catch(() => {});
  loadWorld().then(m => { world = m; m.start(S.where); }).catch(e => console.error('[khia]', e));
}
const tell = (what, d) => { if (world) world.heard(what, d); };

/* ── The section of the Tương tác card ─────────────────── */
let sec = null;
PlayTogether.section(card => {
  if (!card || S.where !== 'zoo' || card.who == null) { S.lookWho = null; S.look = null; return null; }
  if (card.who !== S.lookWho) { S.lookWho = card.who; S.look = null; send({ op: 'look', who: card.who }); }
  if (!sec) {
    loadFeature('khia').catch(() => {});
    sec = createSection({
      start: () => { const who = S.lookWho; if (who == null || !S.look || !S.look.can) return; Sound.play('click'); send({ op: 'start', who }); PlayTogether.closeCard(); },
    });
  }
  sec.update(sectionOf(S.look));
  return sec.el;
});

/* ── My Danh hiệu and Lịch sử: two tabs of the Xã hội panel (game/home-friends/panel.js draws them in its own boxes) ── */
const TABS = { titles: 'khiaTitles', history: 'khiaHistory' }; // (./panel.js TAB_TITLES / TAB_HISTORY)
Hooks.define('friends.tabs', {
  list: () => [{ id: TABS.titles, label: t('khia.titles') }, { id: TABS.history, label: t('khia.tabHistory') }],
  draw: (id, host) => {
    send({ op: id === TABS.titles ? 'me' : 'history' });
    loadFeature('khia').catch(() => {});
    loadPanel().then(m => { panel = m; m.mount(id, host, { send }); if (S.me) m.me(S.me); if (hist) m.history(hist); }).catch(e => { console.error('[khia]', e); });
  },
});
/** "Xem lịch sử": the Xã hội panel on its Lịch sử tab (nothing when the Friends plug-in is not there). */
function openPanel() { Hooks.call('friends.open', null, TABS.history); }

/** "Trả đũa": walk to them and pick on them (./world.js does the walk; at home there is nobody to pay back). */
function revenge(agent) {
  if (S.where !== 'zoo' || !world) return; // (a result reaches me only in the room of the fight)
  world.revenge(agent, () => send({ op: 'start', who: agent }));
}

/* ── The messages ──────────────────────────────────────── */
const fightOf = d => ({ ...d, helpers: (d.helpers || [[], []]).map(h => h.slice()), win: d.win === undefined ? null : d.win, script: d.script || null, over: false, helped: false });
Network.on('onKhia', d => {
  if (!d || typeof d !== 'object') return;
  try {
    switch (d.op) {
      case 'look': if (d.who === S.lookWho) { S.look = d; if (sec) sec.update(sectionOf(d)); } break;
      case 'no': if (d.reason) UI.toast(d.reason); break;
      case 'me':
        S.me = d;
        if (Multiplayer.localAgentId != null) S.marks.set(Multiplayer.localAgentId, { band: d.band || 0, title: d.shown || null });
        wantWorld(); tell('marks'); tell('me');
        if (panel) panel.me(d);
        break;
      case 'history': hist = d.list || []; if (panel) panel.history(hist); break;
      case 'home': if (S.where === 'visit') { S.home = { owner: d.owner, band: d.band || 0 }; wantWorld(); tell('marks'); } break; // (the visited owner's bandage)
      case 'marks':
        for (const m of d.list || []) {
          S.marks.set(m.a, { band: m.band || 0, title: m.title || null });
          if (m.a === Multiplayer.localAgentId && S.me) { S.me.band = m.band || 0; S.me.shown = m.title || null; }
        }
        tell('marks');
        break;
      case 'fights': for (const v of d.list || []) { const f = fightOf(v); f.script = scriptFor(gameData, f); S.fights.set(f.id, f); tell('start', f); } break;
      case 'start': { const f = fightOf(d); S.fights.set(f.id, f); tell('start', f); break; }
      case 'join': { const f = S.fights.get(d.id); if (f && !f.helpers[d.side].includes(d.a)) { f.helpers[d.side].push(d.a); tell('join', { f, side: d.side, a: d.a, name: d.name }); } break; }
      case 'lock': { const f = S.fights.get(d.id); if (f) { f.win = d.win; f.band = d.band || {}; f.script = (f.script || []).concat(d.script || []); tell('lock', f); } break; }
      case 'end': { const f = S.fights.get(d.id); if (f) { f.over = true; tell('end', f); S.fights.delete(d.id); } break; }
      case 'result':
        loadFeature('khia').catch(() => {}); loadNote().then(m => m.show(d, { revenge, history: openPanel })).catch(e => console.error('[khia]', e));
        if (d.band) { if (S.me) S.me.band = d.band; wantWorld(); }
        if (panel) { send({ op: 'me' }); send({ op: 'history' }); } // (the tabs were seen: a title or a line just came, they show it)
        break;
      default: break;
    }
  } catch (e) { console.error('[khia]', e); }
});

Network.on('onJoined', data => {
  const meta = (data && data.meta) || {}, me = Auth.getUser && Auth.getUser(), owner = meta.isWorld ? meta.worldOwnerId : null;
  S.where = meta.plaza ? 'zoo' : !meta.isWorld ? null : owner > 0 && !(me && me.id === owner) ? 'visit' : 'home';
  S.fights.clear(); S.marks.clear(); S.look = null; S.lookWho = null; S.home = null;
  if (world) world.reset(S.where);
  Network.whenJoined(() => { send({ op: 'me' }); wantWorld(); });
});

/* ── What other parts ask ──────────────────────────────── */
// Sở Thú's map (game/plaza/map-panel.js): the fights going on, a dust mark each
Hooks.define('khia.fights', () => mapMarks(S.fights));
