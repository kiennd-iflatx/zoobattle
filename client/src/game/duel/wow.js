/**
 * The six first-time wow moments (game-data duel.wow; once per account, the server remembers: server/src/duel/wow.js). A card over the end of the
 * match: a pixel icon, a big word and a line, a burst and a rising run of notes, 2.5 to 4 s, a tap puts it away after `skipAfter` ms.
 * Lazy: index.js imports it the first time one comes.
 */
import gameData from '@shared/game-data';
import { el } from '../../ui/dom.js';
import { pixelIcon, iconEl } from '../../ui/icons.js';
import { JUICE } from './juice.js';
import { MomentHold } from '../../ui/moment-hold.js';
import { Sound } from '../../audio/sound.js';
import { t } from '../../i18n.js';
import './wow.css';

const W = gameData.duel.wow, ICON = { caught: 'paw', star2: 'star', star3: 'star', summon: 'sparkle', boss: 'trophy', legend: 'medal' };
/** Each one's notes (Hz): a short rising run, the last held; a boss and a legend end on a fifth. */
const TUNE = { caught: [523, 659, 784], star2: [587, 784, 988], star3: [659, 880, 1109, 1319], summon: [392, 523, 659, 784, 1047], boss: [330, 392, 494, 659, 784], legend: [523, 659, 784, 1047, 1319, 1568] };
const { tone } = Sound.voice;
Sound.define('duel_wow', (d, { id = 'caught' }) => (TUNE[id] || TUNE.caught).forEach((f, i, a) => tone(d, { freq: f, at: i * 0.11, dur: i === a.length - 1 ? 0.7 : 0.2, vol: 0.08, type: 'triangle' })));

/** @returns a Promise: the card has gone */
export function showWow(show, id) {
  return new Promise(done => {
    const ms = W.ms[id] || W.ms.caught, card = el('div', `dz-wow ${id}`), icons = el('div', 'dz-wow-icons');
    for (let i = 0; i < (id === 'star3' ? 3 : id === 'star2' ? 2 : 1); i++) icons.append(pixelIcon(ICON[id] || 'star'));
    card.append(icons, iconEl('b', '', t(`duel.wow_${id}`)), el('small', '', t(`duel.wow_${id}_sub`)));
    show.hud.root.append(card);
    MomentHold.set('duel-wow', true);
    Sound.play('duel_wow', { id });
    const B = JUICE.wow.burst; // (blocks from the middle of the table, in the card's colours: (x, y, z), not (0, 0))
    show.fx.burst(0, B.y, 0, { colors: JUICE.wow.colors[id] || JUICE.wow.colors.caught, count: B.count, life: B.life, speed: B.speed, up: B.up });
    show.stage.kick(JUICE.wow.kick[id] || JUICE.wow.kick.caught, 0.03);
    let over = false, ready = false;
    const end = () => {
      if (over) return;
      over = true;
      card.classList.add('out'); // (grows a little, then shrinks away: wow.css)
      setTimeout(() => card.remove(), JUICE.wow.outMs);
      MomentHold.set('duel-wow', false);
      done();
    };
    setTimeout(() => { ready = true; }, W.skipAfter);
    card.addEventListener('pointerdown', () => { if (ready) end(); });
    show.clock.wait(ms).then(end);
  });
}
