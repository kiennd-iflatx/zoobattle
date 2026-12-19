/**
 * The start card of the web build (UI v2 glue). The screen is drawn by the pure view (ui/startcard-view.js); this file mounts it
 * on the menu screen (#setup) and gives it what the view cannot know: the game's own title lettering, the Google mark, the
 * pixel icons, and the two input rules the old name box had (an Enter that commits an IME word or repeats is not "Chơi ngay";
 * a refused name shakes the box). The card's STATE (who is signed in, the server, the join) stays in mp-integration.js, which
 * feeds `update(data)` after every change.
 *
 * Built on the first `reveal()` (never on the portal build, which has no card) and kept: it hides with #setup when the game
 * starts and is there again when the player comes back to the menu. The loading strip before it is the page's own
 * (index.html .menu-loading, driven by public/load-bar.js: it must run before this code has arrived).
 *
 * createStartCard({ parent, play, openLogin, openRegister, google, haveCode, logout, inviteRegister, inviteTry, name, dice, joinRoom })
 *   -> { update(data), reveal(): Promise, shake(), isShown(), el(), destroy() }
 */
import { createStartcardView } from './startcard-view.js';
import { dock } from '../ui2/panel.js';
import { viewIcon } from './pack-icon.js';
import { loadFeature } from '../ui-packs/loader.js';
import { t, tn } from '../i18n.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const G_PARTS = [
  ['#4285F4', 'M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z'],
  ['#34A853', 'M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z'],
  ['#FBBC05', 'M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z'],
  ['#EA4335', 'M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z'],
];

/** Google's standard "G" mark (the one the old button drew), a new node each call. */
function googleMark() {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', 'pix');
  svg.setAttribute('aria-hidden', 'true');
  for (const [fill, d] of G_PARTS) {
    const p = document.createElementNS(SVG_NS, 'path');
    p.setAttribute('fill', fill);
    p.setAttribute('d', d);
    svg.append(p);
  }
  return svg;
}

/** The icon(name) of the view: the Google mark, else the pack's or the game's pixel icon. */
function cardIcon(name) {
  return name === 'google' ? googleMark() : viewIcon(name);
}

/** The game's title lettering (styled by features/startcard.css `.sk-logo`): the big name and the language's subtitle, as the old page drew it. */
function buildLogo() {
  const box = document.createElement('div');
  box.className = 'logo game-title';
  [['gt-1', t('game.name')], ['gt-2', t('game.sub')]].forEach(([cls, text]) => {
    const word = document.createElement('span');
    word.className = 'gt ' + cls;
    word.dataset.text = text;
    word.setAttribute('aria-hidden', 'true');
    const fill = document.createElement('span');
    fill.className = 'gf';
    fill.textContent = text;
    word.append(fill);
    box.append(word);
  });
  box.setAttribute('aria-label', t('game.full'));
  return box;
}

export function createStartCard({ parent, play, openLogin, openRegister, google, haveCode, logout, inviteRegister, inviteTry, name, dice, joinRoom }) {
  let data = {};
  let view = null;
  let held = null;
  let logo = null;
  let shakeTimer = 0;

  function mount() {
    logo = buildLogo();
    view = createStartcardView({
      t, tn, icon: cardIcon,
      play, openLogin, openRegister, google, haveCode, logout, inviteRegister, inviteTry, name, dice, joinRoom,
    });
    held = dock(view);
    // An Enter that commits an IME word (or that a held key repeats) is not "Chơi ngay": stopped before the name box sees it
    held.el.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && (e.isComposing || e.repeat) && e.target && e.target.matches && e.target.matches('[data-ui="startcard-name"]')) e.stopPropagation();
    }, true);
    parent.append(held.el);
  }

  function feed() {
    if (view) view.update({ ...data, phase: 'card', logo });
  }

  return {
    /** The whole picture of the card now (words already translated); the view writes only what changed. */
    update(next) {
      data = next || {};
      feed();
    },
    /** The card may show: built on the first call (after its own look is loaded, so it never flashes bare), fed again on later ones. */
    reveal() {
      if (view) { feed(); return Promise.resolve(); }
      mount();
      feed();
      return Promise.resolve(loadFeature('startcard')).catch(() => {});
    },
    /** A refused name: the box shakes once and takes the focus (the words come with the hint). */
    shake() {
      const input = view && view.el.ref ? view.el.ref('startcard-name') : null;
      if (!input) return;
      input.classList.remove('invalid');
      void input.offsetWidth; // (restarts the animation)
      input.classList.add('invalid');
      input.focus({ preventScroll: true });
      clearTimeout(shakeTimer);
      shakeTimer = setTimeout(() => input.classList.remove('invalid'), 400);
    },
    /** Take the focus to Chơi ngay (the invite note's "Chơi thử trước"). */
    focusPlay() {
      const b = view && view.el.ref ? view.el.ref('startcard-play') : null;
      if (b) b.focus({ preventScroll: true });
    },
    isShown: () => !!view,
    el: () => (held ? held.el : null),
    destroy() {
      clearTimeout(shakeTimer);
      if (held) { held.destroy(); held.el.remove(); }
      if (view) view.destroy();
      view = held = null;
    },
  };
}
