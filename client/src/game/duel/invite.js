/**
 * A friend asks for a duel now (server/src/duel/live.js op 'invite'): a small card in the top stack (zone 5, where
 * invitations go), the friend's face, "Đấu" and "Để sau", a line running out with the time to answer. Yes: the match
 * opens (./index.js openDuel accept); no answer: the friend plays my deck against the machine, as when I am away.
 * The same card asks for a rematch (`revenge`) after a match with a person; over the duel's screen it hangs at its right edge.
 * The card is the pure view ui/challenge-view.js (target 21); this file feeds it and keeps the rules around it.
 */
import './invite.css';
import { MSG } from '@shared/protocol';
import { Network } from '../../network.js';
import { Layers } from '../../ui/layers.js';
import { Registry } from '../../engine/registry.js';
import { drawAvatar } from '../../ui/avatar.js';
import { el } from '../../ui/dom.js';
import { UI } from '../../ui/hud.js';
import { createChallengeView } from '../../ui/challenge-view.js';
import { viewIcon } from '../../ui/pack-icon.js';
import { Sound } from '../../audio/sound.js';
import { t, tn } from '../../i18n.js';
import { loadGame } from './parts.js';

let cur = null, timer = 0, view = null, host = null;

/** The view and the box that places it: built at the first invitation, kept (hidden) after. */
function built() {
  if (view) return view;
  host = el('div', 'duel-invite-host');
  view = createChallengeView({
    t, tn, icon: viewIcon,
    accept: () => {
      const id = cur && cur.id;
      if (!id) return;
      Sound.play('click'); shut();
      loadGame().then(g => g.openDuel({ accept: id })).catch(e => { console.error(e); UI.toast(t('duel.noLoad')); });
    },
    decline: () => {
      const id = cur && cur.id;
      if (!id) return;
      Sound.play('click'); Network.send(MSG.DUEL, { op: 'answer', id, yes: false }); shut();
    },
  });
  host.append(view.el);
  return view;
}

function shut() {
  clearTimeout(timer);
  cur = null;
  if (!view) return;
  view.update(null);
  const duel = host.parentElement;
  host.remove();
  host.classList.remove('in-duel');
  if (duel && duel.classList.contains('duel')) duel.classList.remove('asked');
}

/** op 'invite': { id, from: { name, character }, ms } shows; { id, gone } takes it away. */
export function invited(d) {
  if (d.gone) { if (cur && cur.id === d.id) shut(); return; }
  shut();
  const v = built();
  const who = Registry.characters.get(d.from.character) || [...Registry.characters.values()][0];
  const face = document.createElement('canvas');
  try { drawAvatar(face, who.look, 3); } catch (e) { console.error(e); }
  const duel = document.body.classList.contains('duel-on') && document.querySelector('section.duel');
  cur = { id: d.id };
  v.update({ id: d.id, fromName: d.from.name, face, revenge: !!d.revenge, ms: d.ms, msLeft: d.ms, inDuel: !!duel });
  if (duel) { host.classList.add('in-duel'); host.classList.remove('layer'); duel.classList.add('asked'); duel.append(host); } else Layers.top.add(host, { priority: 21 }); // (a phone held upright: it takes the big word's place while it is there)
  Sound.play('pop');
  timer = setTimeout(shut, d.ms);
}
