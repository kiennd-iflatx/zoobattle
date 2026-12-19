/**
 * Chuồng Linh Thú (FEATURES.linhPen), the client's side of the plug-in: the pen on the home's plot (./pen-world.js), its panel
 * (./pen-panel.js), the hatch (game/raid/egg-hatch.js with the Linh Thú's look), feeding a Linh Thú (./linh-feed.js). No HUD
 * button: the pen is a place, opened by its hand button beside it or a tap on it. Server: server/src/linh-pen (MSG.HOME_PEN). Hooks it answers: pen.spot (the home
 * quests' way there), pen.cue (what the quest line says of the jar and the eggs). Remove it: this folder and its line in main.ts (server/src/linh-pen/plugin.js lists the rest).
 */
import gameData from '@shared/game-data';
import { Network } from '../../network.js';
import { Registry } from '../../engine/registry.js';
import * as Hooks from '../feature-hooks.js';
import { onGroundTap, onScreenTap } from '../ground-tap.js';
import { onFrame } from '../frame-hooks.js';
import { UI } from '../../ui/hud.js';
import { Sound } from '../../audio/sound.js';
import { t } from '../../i18n.js';
import { showPen, penAddEgg, penCanUp, penMine, penSpot, onPen, jiggle, altarAt, leftRoom, takeEgg, penBeast, beastAt, beastAtScreen, releaseBeast, beastOf, spawnCopy, dropCopy } from './pen-world.js';
import { starProgress } from '@shared/duel/homes';
import { app } from '../player.js';
import { feedMenu, fedHeard, setFed, canFeed } from './linh-feed.js';
import { PenPanel, GomXu, eggLook, warmPenPanel } from './panel-door.js';
import { PenCue } from './pen-cue.js';
import { initEggBearer } from './egg-bearer.js';

{
  const may = () => penMine() && !document.body.classList.contains('intro-on');
  Registry.defineInteraction({ id: 'linh_pen', act: null, npc: false, mounted: true, range: 2.4, duration: 0.05, canUse: () => may(), label: () => penCanUp() ? t('pen.openUp') : t('pen.open'), onDone: () => PenPanel.open() });
  // a tap ON the body of a Linh Thú of mine (found on the screen, before the ground point is worked out) opens its sheet; a tap that finds none goes on
  onScreenTap((px, py) => {
    if (!may()) return false;
    const beast = beastAtScreen(px, py);
    if (!beast) return false;
    Sound.play('click'); PenPanel.openSheet(beast); return true;
  });
  // a tap on a Linh Thú of mine (in the pen or loose in the yard) opens its sheet (Thả rông / Vào chuồng, Cho ăn…); elsewhere on the pen, the panel
  onGroundTap((x, z) => {
    if (!may()) return false;
    const beast = beastAt(x, z);
    if (!beast && !onPen(x, z)) return false;
    Sound.play('click'); if (beast) PenPanel.openSheet(beast); else PenPanel.open(); return true;
  });
  // a quest that leads to the pen opens the panel at once (jar, nest, cards are all in it). False: not at my own pen (the caller walks to its gate)
  Hooks.define('pen.go', () => {
    if (!may()) return false;
    PenPanel.open();
    return true;
  });
  Hooks.define('pen.spot', () => penSpot());
  Hooks.define('pen.cue', () => PenCue.get()); // (the home quest line: jar, egg, price of the next level)
  let lastPaid = null; // the jar's total as last heard (a rise with no show pending jiggles the jar)
  initEggBearer();
  warmPenPanel();
  Hooks.define('linh.feed', an => feedMenu(an)); // (the Action button by a Linh Thú: Cho ăn, homequest/beast.js)
  Hooks.define('linh.canFeed', an => canFeed(an));

  let hatching = null; // the old hatch playing (raid/egg-hatch.js, loaded with it): only when the egg is not on a nest we can see
  async function hatched(d) {
    // a species already owned (the server counted copies past what this hatch gave): the new copy hops to the old one and joins it (spirit-fx/merge-show.js)
    const gave = Math.max(1, d.gave | 0), before = d.copies - gave >= 1 ? starProgress(gameData.duel, d.copies - gave) : null, merging = !!before && d.copies > 1 && !!beastOf(d.beast);
    const took = takeEgg(d.egg, d.where === 'in' && !merging ? d.beast : null); // (before anything is awaited: the pen's look that follows drops the egg)
    const sp = gameData.spirits.species[d.beast] || {};
    const info = {
      species: d.beast, stars: d.stars, name: sp.name || d.beast, look: eggLook(d.rarity),
      label: t('pen.hatched', { rarity: t(`duel.rank_${d.rarity}`) }).toUpperCase(),
      sub: [d.star ? t('pen.hatchedStar') : d.dup ? t('pen.hatchedDup') : d.fresh ? t('pen.hatchedNewSub') : d.stars > 1 ? t('pen.hatchedCopy', { stars: d.stars }) : t('pen.hatchedSame'), d.where === 'in' ? t('pen.hatchedIn') : d.where === 'yard' ? t('pen.hatchedYard') : ''].filter(Boolean).join(' · '),
      ...(d.fresh ? { burst: t('pen.hatchedNew') } : {}), // (a Linh Thú not had before: "MỚI!")
    };
    const mod = await import('../raid/egg-hatch.js');
    if (took) { // the egg hatches where it lies, in the pen, and the Linh Thú steps out from there
      const { playHatch } = await import('../spirit-fx/hatch-show.js');
      if (app.setFpv) app.setFpv(false);
      const element = (gameData.spirits.species[d.beast] || {}).element, copy = merging ? spawnCopy(d.beast, took.at.x, took.at.z) : null; // (the copy: a second model, gone when the show ends)
      const focus = { x: took.at.x + (took.out.x - took.at.x) * 0.45, y: 0.6, z: took.at.z + (took.out.z - took.at.z) * 0.45, closer: 2.4, fit: { r: 2.5, below: 0, above: 1.8 } };
      playHatch(took.egg, {
        at: took.at, size: took.size, out: took.out, element, noBeast: copy ? false : d.where !== 'in',
        beast: copy ? () => copy : () => penBeast(d.beast), focus, tapSkip: true,
        ...(copy ? {} : { card: () => mod.hatchCard(info) }),
        onEnd: () => {
          if (!copy) { releaseBeast(d.beast); return; }
          Promise.all([import('../spirit-fx/merge-show.js'), import('../duel/carry-notes.js')]).then(([m, notes]) => {
            const after = starProgress(gameData.duel, d.copies);
            m.playMerge({ copy, target: () => beastOf(d.beast), drop: dropCopy, element, species: d.beast, before, after, spare: after.max && after.stars === before.stars ? notes.takeSpare(d.beast) : null, focus: true, tapSkip: true });
          }).catch(e => { console.error(e); dropCopy(copy); });
        },
      });
      return;
    }
    const at = altarAt();
    if (!hatching) hatching = onFrame('linhPenHatch', dt => { mod.EggHatch.update(dt); if (!mod.EggHatch.busy()) { hatching(); hatching = null; } });
    mod.EggHatch.play({ ...info, at: at || undefined });
  }

  Network.on('onHomePen', d => {
    if (!d) return;
    if (d.op === 'look') { setFed(d.fed); PenCue.set(d); Hooks.emit('pen.cueChanged'); showPen(d); }
    else if (d.op === 'pen') { const was = lastPaid; PenPanel.heard(d); if (GomXu.pending()) GomXu.settle(was != null ? d.paid - was : 0); else if (was != null && d.paid > was) jiggle(); lastPaid = d.paid; }
    else if (d.op === 'hatched') { PenPanel.close(); hatched(d).catch(e => console.error(e)); }
    else if (d.op === 'fed') fedHeard(d);
    else if (d.op === 'made') UI.toast(t('pen.made', { food: gameData.items[d.item].name }), 3200);
    else if (d.op === 'egg') { if (d.egg) { PenPanel.addEgg(d.egg); penAddEgg(d.egg); } UI.toast(t('pen.gotEgg', { rarity: t(`duel.rank_${d.rarity}`) }), 4200); }
    else if (d.op === 'no' && d.reason) { GomXu.release(); UI.toast(d.reason, 3200); }
  });
  // into another room: the panel closes (the pen itself goes with its home: pen-world.js watches the homestead)
  Network.on('onJoined', () => { PenPanel.close(); leftRoom(); PenCue.set(null); GomXu.cancel(); });
}
