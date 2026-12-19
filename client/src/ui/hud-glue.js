/**
 * The main HUD's glue (UI v2, contract 01): builds the pure view (ui/hud-view.js) once and feeds it from the same game state
 * the old chip / button bar / quest line used:
 *   - the player card: the profile (level, XP, coins) + the face the player wears + the coin counter (ui/coin-counter.js rolls
 *     the number into the node this file gives the view);
 *   - the button row: the registry (ui/hud-registry.js HudBar.define) and the place buttons (HudBar.setPlace);
 *   - the quest line: what game/homequest/line.js hands to HudBar.setQuest.
 * Every change only marks the HUD dirty; it is drawn at most once per animation frame, and the view writes only what changed.
 * Where the HUD shows at all (in the game, not through the telescope, not under a race screen…) is decided here from the
 * body classes the old CSS used.
 */
import gameData from '@shared/game-data';
import { tierOf } from '@shared/level-rules';
import { createHudView } from './hud-view.js';
import { HudBar } from './hud-registry.js';
import { Profile } from '../game/profile-state.js';
import { Registry } from '../engine/registry.js';
import { app } from '../game/player.js';
import { drawAvatar } from './avatar.js';
import { dressLook, outfitOf } from '../game/wear.js';
import { formatFull } from './big-number.js';
import { CoinCounter } from './coin-counter.js';
import { packIcon, viewIcon } from './pack-icon.js';
import { t, tn } from '../i18n.js';
import { LOW, PHONE } from './screen.js';

const PORTRAIT = typeof matchMedia === 'function' ? matchMedia('(orientation: portrait)') : { matches: false, addEventListener() {}, removeEventListener() {} };

/** The four fixed buttons and the place's own map button go in the row; the pack draws these pictures. */
const ROW = new Set(['bag', 'mybeasts', 'friends', 'system', 'zoomap']);
/** Buttons the home never shows (the old html.home-only rule): the view keeps them out of the row too. */
const NOT_AT_HOME = new Set(['notify', 'games', 'fpv']);
const PACK = { bag: 'bag', mybeasts: 'cardfan', friends: 'friends', system: 'settings', zoomap: 'map', games: 'games', fpv: 'exitview', home: 'home', visitHome: 'home' };
const PACK_NAMES = new Set(Object.values(PACK));

/** `icon(name)` of the view: a pack picture for the HUD names, an emoji for a button no picture is drawn for, else the pixel icon. */
function hudIcon(name) {
  if (PACK_NAMES.has(name)) return packIcon(name);
  if (typeof name === 'string' && name.startsWith('emoji:')) {
    const s = document.createElement('span');
    s.textContent = name.slice(6);
    return s;
  }
  return viewIcon(name) || viewIcon('star');
}

const body = () => document.body;
const has = (c) => body().classList.contains(c);

/** Where the HUD shows: the old CSS hid pieces by these body classes. */
function placeState() {
  const small = typeof window !== 'undefined' && window.innerWidth <= 900;
  return {
    on: has('ingame') && !has('scope-on') && !has('editor'),
    row: !(has('lane-racing') && small),
    line: !(has('care-on') || has('animal-racing') || has('wb-fight') || has('lane-racing')),
    card: !has('lane-racing'),
    places: !has('lane-racing'),
  };
}

function createHud({ mount = true } = {}) {
  /* ---- the card's face and the coin node ---- */
  const avatar = document.createElement('canvas');
  avatar.className = 'pc-avatar';
  const coinsNode = document.createElement('span');
  coinsNode.className = 'hd-coins';
  CoinCounter.bindText(coinsNode);
  let drawnFace = null;
  function redrawAvatar(p) {
    const c = Registry.characters.get(app.character);
    if (!c) return false;
    const worn = outfitOf(p && p.equipped), hair = p && p.hair && p.hair.worn;
    const key = c.id + JSON.stringify(worn) + JSON.stringify(hair || null);
    if (drawnFace === key) return true;
    drawnFace = key;
    drawAvatar(avatar, dressLook(c.look, worn, hair), 2);
    return true;
  }

  const view = createHudView({
    t, tn, icon: hudIcon,
    /* The line = go to the quest's place (a lobby wait opens its drop-down); the arrow beside it opens the quest panel (questPanel), on every input. */
    questTap: () => {
      const q = HudBar.quest();
      if (q && q.onTap) q.onTap();
    },
    cardTap: () => { const f = HudBar.cardTap(); if (f) f(); },
    questPanel: () => { const q = HudBar.quest(); if (q && q.onPanel) q.onPanel(); },
    lobbyStart: () => { const q = HudBar.quest(); if (q && q.onStart) q.onStart(); },
    lobbyChip: () => { const q = HudBar.quest(); if (q && q.onChip) q.onChip(); },
    button: (id) => { const b = HudBar.list().find((x) => x.id === id); if (b) b.press(); },
    placeButton: (id) => { const p = HudBar.places().find((x) => x.id === id); if (p && p.onClick) p.onClick(); },
  });
  if (mount) document.body.append(view.el);

  function cardData(p) {
    if (!p) return null;
    const span = Math.max(1, p.xpNextLevel - p.xpLevelStart);
    const hasFace = redrawAvatar(p);
    return {
      level: p.level,
      levelText: t('hud.levelShort', { level: p.level }),
      tier: tierOf(p.level, gameData.levelTail.badgeAt),
      xpFrac: p.xpNextLevel === null ? 1 : Math.max(0, Math.min(1, (p.xp - p.xpLevelStart) / span)),
      xpTitle: p.xpNextLevel === null ? t('hud.pcXpMax', { xp: p.xp }) : t('hud.pcXp', { xp: p.xp, next: p.xpNextLevel, level: p.level + 1 }),
      coinsText: '',
      coinsTitle: t('hud.pcCoins', { coins: formatFull(p.coins) }),
      coinsNode,
      avatar: hasFace ? avatar : null,
      name: '',
    };
  }

  function data() {
    const st = placeState();
    const list = HudBar.list();
    const online = !!Profile.state;
    const buttons = list.filter((b) => ROW.has(b.id)).map((b) => ({ id: b.id, icon: PACK[b.id] || 'emoji:' + b.icon, label: b.label, visible: b.visible && st.row, badge: b.badge, on: b.on }));
    const extras = list.filter((b) => !ROW.has(b.id) && !NOT_AT_HOME.has(b.id)).map((b) => ({ id: b.id, icon: PACK[b.id] || 'emoji:' + b.icon, label: b.label, visible: b.visible && st.row, badge: b.badge, on: b.on }));
    const q = HudBar.quest();
    let quest = null;
    if (q && st.line) {
      const { onTap, onPanel, onStart, onChip, ...rest } = q;
      void onTap; void onPanel; void onStart; void onChip;
      quest = rest;
    }
    return {
      card: st.card && online ? { ...cardData(Profile.state), tap: !!HudBar.cardTap() } : null,
      quest,
      buttons,
      placeButtons: st.places ? HudBar.places().map((p) => ({ id: p.id, icon: PACK[p.id] || 'home', label: p.label })) : [],
      extras,
    };
  }

  /* ---- drawing: once a frame at most ---- */
  let queued = false;
  const later = typeof requestAnimationFrame === 'function' ? requestAnimationFrame : (f) => setTimeout(f, 16);
  function flush() {
    queued = false;
    try {
      const on = placeState().on;
      if (view.el.hidden !== !on) view.el.hidden = !on;
      /* the small player card (two rows): a phone, a short screen, or any screen held upright (hud.css is-compact) */
      const compact = LOW.matches || PHONE.matches || PORTRAIT.matches;
      if (view.el.classList.contains('is-compact') !== compact) view.el.classList.toggle('is-compact', compact);
      view.update(data());
      // the ⚙️ panel's footer carries the Games button where the row has none (system-bar.css): it needs to know the game card is there
      const g = HudBar.list().find((b) => b.id === 'games');
      const gamesOn = !!(g && g.visible);
      if (has('games-btn') !== gamesOn) document.body.classList.toggle('games-btn', gamesOn);
    } catch (e) { console.error('[hud]', e); }
  }
  function schedule() {
    if (queued) return;
    queued = true;
    later(flush);
  }

  const stops = [HudBar.subscribe(schedule)];
  for (const q of [LOW, PHONE, PORTRAIT]) { q.addEventListener('change', schedule); stops.push(() => q.removeEventListener('change', schedule)); }
  Profile.on(() => schedule());
  const onId = () => { drawnFace = null; schedule(); };
  window.addEventListener('zoo:identity', onId);
  let mo = null;
  if (typeof MutationObserver !== 'undefined') {
    mo = new MutationObserver(schedule);
    mo.observe(document.body, { attributes: true, attributeFilter: ['class'] });
  }
  schedule();

  return {
    view, flush, schedule,
    destroy() {
      for (const s of stops) s();
      window.removeEventListener('zoo:identity', onId);
      if (mo) mo.disconnect();
      view.destroy();
      view.el.remove();
    },
  };
}

export const Hud = createHud();
