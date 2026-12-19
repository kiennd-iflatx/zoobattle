/**
 * Game booth card "Trò chơi" (target 16, contract contracts/16-gamebooth.md). Pure view: no game, sound,
 * storage or network. Two levels in one side panel:
 *  - picker: header (games icon · title · close) and a grid of game tiles (1 column on phones, 2 on tablet and
 *    desktop). Tile = picture · name · tagline (2 lines max) · status chip; tone join shows the green
 *    "Join ▸" label in place of the chip. The whole tile is one tap target. No tile for a locked game.
 *  - screen: header (‹ · game icon · game title · ? · close) and the game's own block (a node from the game).
 * The "How to play" sheet is a modal card over the panel (dim backdrop inside the panel only).
 *
 * createGameBoothView({ t, tn, icon, close, openGame, back, openHow, closeHow })
 *   -> { el, update(data), focusFirst(), destroy() }
 * data: { view: 'picker'|'screen', tiles: [{ id, icon, title, tagline, status: { text, tone } }], hasBooth,
 *         gameNames, screen: { id, icon, title, hasHowTo, body: Node } | null,
 *         how: { title, steps: string[], foot } | null }
 * Callback names follow the contract; onClose / onOpenGame / onBack / onOpenHow / onCloseHow are accepted too.
 */
import { panel } from '../ui2/panel.js';
import { button } from '../ui2/button.js';
import { arm, node, setAttr, setClass, setText } from '../ui2/live.js';
import { loadFeature } from '../ui-packs/loader.js';
import { el } from '../ui2/dom.js';
import { tileEl } from '../ui2/tiles.js';
import { avatarEl } from '../ui2/widgets.js';
import { lockmark } from '../ui2/kit.js';

const TONES = ['mine', 'join', 'live', 'open', 'wait', 'off'];

const str = (v) => (v == null ? '' : String(v));

export function createGameBoothView(opts = {}) {
  const { t, tn, icon } = opts;
  void tn;
  const cb = {
    close: opts.close || opts.onClose,
    openGame: opts.openGame || opts.onOpenGame,
    back: opts.back || opts.onBack,
    openHow: opts.openHow || opts.onOpenHow,
    closeHow: opts.closeHow || opts.onCloseHow,
  };
  const fire = (fn, ...args) => { if (typeof fn === 'function') fn(...args); };
  const say = (key, vars) => (typeof t === 'function' ? t(key, vars) : '');
  /* A picture key (pixel icon name) becomes the game's icon node; a node is used as it is. */
  const pic = (v) => {
    if (v && v.nodeType) return v;
    const key = str(v);
    if (!key) return null;
    const n = typeof icon === 'function' ? node(icon(key)) : null;
    return n && n.nodeType ? n : null;
  };

  /* ---------- picker: tiles keyed by id ---------- */
  const grid = el('div', 'gb-grid');
  grid.setAttribute('role', 'list');
  const empty = el('p', 'gb-empty');
  const own = el('p', 'gb-own');
  const tiles = new Map();

  function makeTile(id) {
    const root = tileEl('button', 'gb-tile');
    root.type = 'button';
    root.setAttribute('role', 'listitem');
    const frame = el('span', 'ui-tile-art gb-pic');
    const picIn = el('span', 'ui-tile-pic gb-picin');
    frame.append(picIn);
    frame.setAttribute('aria-hidden', 'true');
    const text = el('span', 'gb-text');
    const name = el('span', 'gb-name');
    const tag = el('span', 'gb-tag');
    /* The action at the row's right wears the kit's button look (the tile itself is the tap target). */
    const join = el('span', 'ui-btn gb-go');
    const joinIn = el('span', 'ui-btn-in');
    const joinText = el('span', 'ui-btn-label gb-go-text');
    joinIn.append(joinText);
    join.append(joinIn);
    join.setAttribute('aria-hidden', 'true');
    text.append(name);
    root.append(frame, text);
    const tile = { id, el: root, frame, picIn, text, name, tag, join, joinText, key: undefined, tone: '', tagOn: false, mark: null };
    /* Every tile is tappable, tone off included: the game's own block then says why (contract). */
    arm(root, { act: 'game', id, ui: 'gamebooth-tile' }, () => fire(cb.openGame, id));
    return tile;
  }

  function drawTile(tile, it) {
    const status = it.status && typeof it.status === 'object' ? it.status : {};
    const tone = TONES.includes(status.tone) ? status.tone : 'open';
    if (it.icon !== tile.key) {
      tile.key = it.icon;
      const n = pic(it.icon);
      if (n) tile.picIn.replaceChildren(n);
      else tile.picIn.replaceChildren();
    }
    if (tone !== tile.tone) {
      if (tile.tone) setClass(tile.el, 'gb-t-' + tile.tone, false);
      setClass(tile.el, 'gb-t-' + tone, true);
      tile.tone = tone;
    }
    const title = str(it.title);
    const tagline = str(it.tagline);
    const said = str(status.text);
    setText(tile.name, title);
    if (tagline) {
      setText(tile.tag, tagline);
      if (!tile.tagOn) { tile.text.insertBefore(tile.tag, tile.name.nextSibling); tile.tagOn = true; }
    } else if (tile.tagOn) { tile.tag.remove(); tile.tagOn = false; }
    /* Every game's action is the same button at the row's right: "Join ▸" for an open lobby, else the game's own status
       text; a game that cannot open now shows it grey with the padlock. */
    const act = tone === 'join' ? say('play2.joinArrow') : said;
    const off = tone === 'off';
    const mark = act ? tile.join : null;
    if (act) {
      setText(tile.joinText, act);
      setClass(tile.join, 'ui-btn-primary', !off);
      setClass(tile.join, 'is-poor', off);
      const lock = tile.join.querySelector('.ui-lockmark');
      if (off && !lock) tile.join.firstChild.prepend(lockmark({}).el);
      else if (!off && lock) lock.remove();
    }
    if (mark !== tile.mark) {
      if (tile.mark) tile.mark.remove();
      if (mark) tile.el.append(mark);
      tile.mark = mark;
    }
    setAttr(tile.el, 'aria-label', [title, said, tone === 'join' ? say('play2.joinArrow') : ''].filter(Boolean).join(' · '));
    setAttr(tile.el, 'title', tone === 'join' && said ? said : null);
  }

  function drawTiles(list) {
    const seen = new Set();
    const keep = document.activeElement;
    list.forEach((it, i) => {
      const id = it && it.id != null ? String(it.id) : '#' + i;
      seen.add(id);
      let tile = tiles.get(id);
      if (!tile) { tile = makeTile(id); tiles.set(id, tile); }
      drawTile(tile, it || {});
      if (grid.children[i] !== tile.el) grid.insertBefore(tile.el, grid.children[i] || null);
    });
    for (const [id, tile] of tiles) {
      if (!seen.has(id)) { tile.el.remove(); tiles.delete(id); }
    }
    /* A tile that moved keeps the player's focus (the card refreshes 4 times a second while a game is on). */
    if (keep && keep !== document.activeElement && grid.contains(keep) && typeof keep.focus === 'function') {
      keep.focus({ preventScroll: true });
    }
  }

  /* ---------- header parts of a game screen ---------- */
  const howBtn = button({
    kind: 'icon',
    glyph: '?',
    label: say('games.howTo'),
    className: 'gb-q',
    ui: 'gamebooth-how',
    onClick: () => fire(cb.openHow, last.screen && last.screen.id),
  });
  let screenKey;
  let screenIcon = null;

  /* ---------- "How to play" sheet: over the panel, dim backdrop inside it ---------- */
  const sheet = el('div', 'gb-how');
  sheet.hidden = true;
  setAttr(sheet, 'data-ui', 'gamebooth-sheet');
  const dim = el('div', 'gb-how-dim');
  arm(dim, { act: 'how-dim' }, () => fire(cb.closeHow));
  const box = el('div', 'gb-how-card');
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-modal', 'true');
  const howHead = el('div', 'gb-how-head');
  const howTitle = el('h3', 'gb-how-title');
  const howX = button({
    kind: 'icon',
    glyph: '\u2715',
    label: say('games.closeHow'),
    className: 'ui-x gb-how-x',
    act: 'how-close',
    onClick: () => fire(cb.closeHow),
  });
  howHead.append(howTitle, howX.el);
  const howBody = el('div', 'gb-how-body');
  const steps = el('ol', 'gb-how-steps');
  const howFoot = el('p', 'gb-how-foot');
  howBody.append(steps);
  const gotIt = button({
    kind: 'primary',
    label: say('games.gotIt'),
    className: 'gb-how-ok',
    act: 'how-ok',
    onClick: () => fire(cb.closeHow),
  });
  box.append(howHead, howBody, gotIt.el);
  sheet.append(dim, box);
  let footOn = false;

  function drawHow(how) {
    const on = !!(how && typeof how === 'object');
    const was = !sheet.hidden;
    if (on) {
      setText(howTitle, str(how.title));
      setAttr(box, 'aria-label', str(how.title) || null);
      const list = Array.isArray(how.steps) ? how.steps : [];
      list.forEach((s, i) => {
        let li = steps.children[i];
        if (!li) { li = el('li', 'gb-how-step'); steps.append(li); }
        setText(li, str(s));
      });
      while (steps.children.length > list.length) steps.lastChild.remove();
      const foot = str(how.foot);
      if (foot) {
        setText(howFoot, foot);
        if (!footOn) { howBody.append(howFoot); footOn = true; }
      } else if (footOn) { howFoot.remove(); footOn = false; }
    }
    if (sheet.hidden === on) sheet.hidden = !on;
    setClass(frame.el, 'gb-how-up', on);
    if (on && !was && typeof gotIt.el.focus === 'function') gotIt.el.focus({ preventScroll: true });
    /* Closing the sheet gives the focus back to "?" (contract). */
    if (!on && was && sheet.contains(document.activeElement) && typeof howBtn.el.focus === 'function') {
      howBtn.el.focus({ preventScroll: true });
    }
  }

  /* ---------- the shell ---------- */
  const closeLabel = say('games.close');
  const shell = {
    kind: 'side',
    fit: 'content',
    ui: 'gamebooth',
    closeUi: 'gamebooth-close',
    closeLabel,
    onClose: () => fire(cb.close),
  };
  const frame = panel({ ...shell, title: say('games.title'), titleIcon: pic('games'), body: [] });
  frame.el.classList.add('gb-panel');
  frame.el.append(sheet);
  const pickerIcon = pic('games');

  const onKey = (e) => {
    if (e.key === 'Escape' && !sheet.hidden) {
      e.stopPropagation();
      fire(cb.closeHow);
    }
  };
  frame.el.addEventListener('keydown', onKey);

  /* The screen's own CSS, loaded on first open. A failed load is retried by the next call. */
  loadFeature('gamebooth').catch(() => {});

  let last = {};
  let level = '';
  let pickerTop = 0;

  function update(data) {
    const d = data && typeof data === 'object' ? data : {};
    last = d;
    const isScreen = d.view === 'screen' && d.screen && typeof d.screen === 'object';
    const nextLevel = isScreen ? 'screen:' + str(d.screen.id) : 'picker';
    const body = frame.bodyEl;
    if (level === 'picker' && nextLevel !== 'picker') pickerTop = body.scrollTop;

    let shown;
    if (isScreen) {
      const s = d.screen;
      if (s.icon !== screenKey) { screenKey = s.icon; screenIcon = pic(s.icon); }
      howBtn.update({
        kind: 'icon',
        glyph: '?',
        label: say('games.howTo'),
        className: 'gb-q',
        ui: 'gamebooth-how',
        onClick: () => fire(cb.openHow, s.id),
      });
      shown = {
        ...shell,
        title: str(s.title) || say('games.title'),
        titleIcon: screenIcon,
        onBack: () => fire(cb.back),
        backLabel: say('games.back'),
        actions: s.hasHowTo ? [howBtn.el] : [],
        body: s.body && s.body.nodeType ? [s.body] : node(s.body) ? [node(s.body)] : [],
      };
    } else {
      const list = Array.isArray(d.tiles) ? d.tiles : [];
      drawTiles(list);
      const parts = [];
      if (list.length) parts.push(grid);
      else {
        setText(empty, say('games.empty'));
        parts.push(empty);
      }
      if (list.length && d.hasBooth === false) {
        setText(own, str(d.gameNames) ? say('games.openOwn', { names: str(d.gameNames), booth: say('games.noBooth') }) : say('games.noBooth'));
        parts.push(own);
      }
      shown = { ...shell, title: say('games.title'), titleIcon: pickerIcon, actions: [], body: parts };
    }
    frame.update(shown);
    setClass(frame.el, 'gb-on-screen', !!isScreen);

    if (nextLevel !== level) {
      const was = level;
      level = nextLevel;
      /* A new level starts at the top; the picker comes back where the player left it. */
      const top = nextLevel === 'picker' && was ? pickerTop : 0;
      if (body.scrollTop !== top) body.scrollTop = top;
    }
    drawHow(isScreen ? d.how : null);
  }

  /** Keyboard open: focus the first tile (picker) or ‹ (a game screen). */
  function focusFirst() {
    const head = frame.el.firstElementChild;
    const target = level === 'picker' ? grid.firstElementChild : head && head.firstElementChild;
    if (target && typeof target.focus === 'function') target.focus({ preventScroll: true });
  }

  function destroy() {
    frame.el.removeEventListener('keydown', onKey);
    frame.destroy();
    tiles.clear();
  }

  return { el: frame.el, update, focusFirst, destroy };
}
