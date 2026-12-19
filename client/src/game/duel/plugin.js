/**
 * Đấu Linh Thú (the card duel), the client's side of the plug-in: the hunt's paw button in the home, "Thú của tôi" in its bag, the same at the gate
 * (a tap on it, or Space there). The hunt's screen (./hunt.js), the game itself (./index.js) and what happens back home
 * (./home.js) are downloaded when first used. Rules: shared/duel; server: server/src/duel. Remove it: this folder and
 * its lines (listed in server/src/duel/plugin.js).
 */
import { Registry } from '../../engine/registry.js';
import { Network } from '../../network.js';
import { btn } from '../../ui/dom.js';
import { Controls } from '../../ui/controls-glue.js';
import { UI } from '../../ui/hud.js';
import { HudBar } from '../../ui/hud-registry.js';
import { Profile } from '../profile-state.js';
import { t } from '../../i18n.js';
import { loadHunt, loadGame, loadHome, loadDeck, loadInvite } from './parts.js';
import { hudLine } from './map-entry.js';
import { warmDuel } from './warm.js';


{
  let loading = false;
  const once = load => async () => {
    if (loading) return;
    loading = true;
    Controls.setHuntBusy(true);
    try { await load(); } catch (e) { console.error(e); UI.toast(t('duel.noLoad')); } finally { loading = false; Controls.setHuntBusy(false); }
  };
  const hunt = once(async () => (await loadHunt()).openHunt());
  Controls.onHunt(hunt); // (the big button of the bottom-right cluster, ui/controls-glue.js: it shows while the profile is there)
  hudLine(); // (the hunting map's next target under it)
  Profile.on(p => { if (p) { warmDuel(); scene(); } });
  // developers' scenes (?duelscene=chain3 | ambush | act3 | onemore | finisher | overtime | clinch | draw | hatch | mult3 | drag | hint | boost | helped): the server refuses them where debug tools are off
  let sceneDone = false;
  const scene = () => {
    const name = new URLSearchParams(location.search).get('duelscene');
    if (!name || sceneDone) return;
    sceneDone = true;
    setTimeout(once(async () => (await loadGame()).openDuel({ scene: name })), 1800);
  }; // (the home is up: the match is warmed while she looks at it)
  HudBar.define({ id: 'mybeasts', order: 50, icon: 'cardfan', label: t('duel.myBeasts'), visible: () => Profile.online, onClick: once(async () => (await loadDeck()).openDeck(null, 'deck')) });
  if (import.meta.env.DEV && new URLSearchParams(location.search).has('duelwatch')) { // a match of two machines
    const w = btn(t('duel.try'), once(async () => (await loadGame()).openDuel({ auto: true })), 'duel-watch');
    w.style.cssText = 'position:fixed;left:8px;top:84px;z-index:50';
    document.body.append(w);
  }

  // (the home's gate leads to Sở Thú only: hunting has its own button)
  // a match left by a reload waits: back in it
  const rejoin = async () => {
    UI.toast(t('duel.rejoining'));
    try { const m = await loadGame(); m.openDuel({ back: true }); } catch (e) { console.error(e); UI.toast(t('duel.noLoad')); }
  };
  // a prize won and not chosen (a reload, a lost connection, a sign-up): the chooser opens again once the home is up
  const pending = d => {
    const open = () => loadGame().then(m => m.openPending(d)).catch(e => { console.error(e); UI.toast(t('duel.noLoad')); });
    if (Profile.online) { open(); return; }
    let done = false;
    Profile.on(p => { if (p && !done) { done = true; open(); } });
  };
  Network.on('onDuel', d => {
    if (d && d.op === 'back') rejoin();
    if (d && d.op === 'pending') pending(d);
    if (d && d.op === 'invite') loadInvite().then(m => m.invited(d)).catch(e => console.error(e)); // a friend asks for a duel now
    if (!d || d.op !== 'yard') return;
    if (d.beasts.length || d.sync) loadHome().then(m => m.yard(d.beasts, !!d.sync)).catch(e => console.error(e));
  });
}
