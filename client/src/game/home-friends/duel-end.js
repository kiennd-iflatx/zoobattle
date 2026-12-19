/**
 * The end of a duel with a friend, over the match's own ending: the score of the two, and the flag: the winner picks one of
 * three comic lines for the roof of the one who lost (it stands there already: server/src/home-friends/duels.js), the loser
 * sees the one that went up at home.
 */
import './duel-end.css';
import { Network } from '../../network.js';
import { el, btn } from '../../ui/dom.js';
import { Sound } from '../../audio/sound.js';
import { t } from '../../i18n.js';
import { send } from './state.js';
import { myName, score, title } from './pieces.js';

const LATE_MS = 1500;
let versus = null, told = null; // op 'versus' of the match just over; who waits for it
Network.on('onHomeFriends', d => { if (d && d.op === 'versus') { versus = d; if (told) told(d); } });

/** A little cloth with a line on it, `i`: its colour. */
function cloth(text, i, onTap) {
  const e = onTap ? btn('', onTap, `fe-flag c${i}`) : el('div', `fe-flag c${i}`);
  e.append(el('span', '', text));
  return e;
}

/** @param show the match's screen (duel/player.js) @param over op 'over' with `friend` (MSG.DUEL) @param planted the winner chose a flag */
export function friendEnd(show, over, planted) {
  const f = over.friend, box = el('div', 'fe'), head = el('div', 'fe-head'), say = el('p', 'fe-say'), body = el('div', 'fe-flags');
  const fill = d => head.replaceChildren(...[score({ name: f.name, ...d }), title({ name: f.name, ...d }), d.pulled ? el('small', 'fe-pulled', t('friends.pulled', { name: f.name })) : null].filter(Boolean));
  told = d => { if (d.id === over.id) fill(d); };
  head.append(el('b', 'hf-score', `${myName()} – ${f.name}`));
  if (versus) told(versus);
  if (over.won) {
    say.textContent = t('friends.plantAsk', { name: f.name });
    body.append(...f.lines.map((id, i) => cloth(t(`friends.flag_${id}`, { name: myName() }), i, e => {
      send({ op: 'flag', id: over.id, line: id });
      Sound.play('success');
      const mine = e.currentTarget;
      for (const x of [...body.children]) if (x === mine) x.classList.add('up'); else x.remove();
      mine.disabled = true;
      say.textContent = t('friends.planted', { name: f.name });
      planted();
    })));
  } else {
    say.textContent = t('friends.flagUp', { name: f.name });
    body.append(cloth(t(`friends.flag_${f.line}`, { name: f.name }), 0));
  }
  box.append(head, say, body);
  show.hud.root.classList.add('friend');
  show.hud.root.append(box);
  // the scene makes room for it (the two stand over it; on a wide screen beside it)
  show.endRoom = box.offsetHeight;
  show.arrange();
  box.classList.add('late');
  setTimeout(() => box.classList.remove('late'), LATE_MS);
}
