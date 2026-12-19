/**
 * A trick card just earned (op 'earned'): a golden card flips over the result screen, or over the home when that is closed
 * already. A tap puts it away, so does time; several come one after the other.
 */
import './trick-new.css';
import { el } from '../../ui/dom.js';
import { Sound } from '../../audio/sound.js';
import gameData from '@shared/game-data';
import { t } from '../../i18n.js';
import { uiUrl } from './art.js';
import { pictureOf, nameOf, trickFace } from './pics.js';

const STAY_MS = 8000, FLIP_MS = 650, SURE_MS = 700;

function one(parent, id) {
  const head = t(`duel.trickNew_${(gameData.duel.tricks[id] || {}).kind}`) || t('duel.trickNew'); // ("Lá bẫy mới!" / "Lá phép mới!")
  return new Promise(done => {
    const box = el('div', `tn${parent === document.body ? ' alone' : ''}`), card = el('div', 'tn-card'), back = el('img', 'tn-side tn-back'), front = el('div', 'tn-side tn-front'), pic = el('div', 'tn-pic');
    box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', `${head} ${nameOf(id)}`);
    back.src = uiUrl('card-back'); back.alt = ''; back.draggable = false;
    pic.append(pictureOf({ id, kind: 'trick' }, 'tn-img'));
    front.append(pic, el('b', 'tn-name', nameOf(id)), el('span', 'tn-does', trickFace(id)));
    card.append(back, front);
    box.append(el('b', 'tn-head', head), el('i', 'tn-rays'), card);
    const born = performance.now();
    let over = false;
    const away = () => { if (over) return; over = true; clearTimeout(timer); box.remove(); done(); };
    const timer = setTimeout(away, STAY_MS);
    box.addEventListener('pointerdown', e => e.stopPropagation());
    box.addEventListener('click', e => { e.stopPropagation(); if (performance.now() - born > FLIP_MS + SURE_MS) away(); });
    parent.append(box);
    Sound.play('duel_glow');
    setTimeout(() => { if (!over) { card.classList.add('up'); Sound.play('duel_flip'); } }, SURE_MS / 2);
    setTimeout(() => { if (!over) Sound.play('fanfare'); }, FLIP_MS);
  });
}
/** @param {HTMLElement} parent the screen it covers @param {string[]} ids the trick cards @returns a Promise: the last one is put away */
export async function newTricks(parent, ids) { for (const id of ids) await one(parent, id); }
