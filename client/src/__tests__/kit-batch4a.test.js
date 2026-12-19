/**
 * Batch 4a shared-kit guards (the owner's bug list 13/23, 2/33, 10/28/30, 29, 24, 32, 35). The root causes, each pinned to the rule that was wrong:
 *  - 13/23 the scroll cue was a sticky strip measured from the scroller's padding edge, so it lay ~13 px ABOVE the box's bottom edge, across the last row
 *  - 2/33  one join colour for the chosen folder tab (the heading mode used a lighter paper than the panel under it)
 *  - 10/28 the kit's bare-button reset (a higher layer) stripped the face of every hand-built old-screen .gp-btn inside a panel
 *  - 32    `.ui-avatar { padding: 5% }`: a percent padding resolves against the PARENT's width, so a 42 px frame in a wide chip lost 32 px and its picture was 5 px
 *  - 29    a small-pic tile's price pill hung over the small picture
 *  - 24    a content-fit side panel on a phone stopped at 45 % of the screen
 */
const fs = require('fs');
const path = require('path');
const SRC = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(SRC, f), 'utf8');
const LOOK = read('ui-packs/v1/look.css');

test('13/23: the scroll cue lies on the box\'s real bottom edge (sticky bottom is pulled down by the body\'s bottom padding)', () => {
  const panel = read('ui2/panel.css');
  expect(panel).toMatch(/\.ui-panel-body \{\s*--ui-cue-b: var\(--ui-pad-y\);/);
  expect(panel).toMatch(/\.ui-scrollcue \{[^}]*bottom: calc\(-1 \* var\(--ui-cue-b, 0px\)\)/);
  expect(panel).toMatch(/padding:[^;]*var\(--ui-pad-y\);\s*overflow: auto;/); // the padding the cue offsets is this var
});

test('2/33: the chosen folder tab and the box share ONE join colour; a heading uses the panel paper', () => {
  expect(LOOK).toMatch(/\.ui-tabs-folder \{ --ui-join: var\(--ui-join-box\)/);
  expect(LOOK).toMatch(/\.ui-tabs-body \{ background: var\(--ui-join-box\)/);
  expect(LOOK).toMatch(/\.ui-panel-heading > \.ui-tabs-folder \{ --ui-join: var\(--ui-paper\)/);
  const chosen = LOOK.match(/\.ui-tabs-folder \.ui-tab\[aria-selected="true"\],\s*\.ui-tabs-folder \.ui-tab\[aria-pressed="true"\] \{([^}]*)\}/);
  expect(chosen[1]).toMatch(/background: var\(--ui-join\)/);
  expect(chosen[1]).not.toMatch(/paper-lit/);
});

test('10/28/30: the bare-button reset skips a hand-built .gp-btn / .gp-close; no view builds a gp-btn for the album, the race give-up or the leave mark', () => {
  expect(LOOK).toMatch(/:where\(button:not\(\.gp-btn, \.gp-close\), input, select, textarea\)/);
  for (const f of ['game/album/panel.js', 'game/lane-race/panel.js']) expect(read(f)).not.toMatch(/'gp-btn[^']*(lr-quit|al-del)|btn\([^)]*'gp-btn small/);
  expect(read('ui/game-hud.js')).toMatch(/kitButton\(\{ kind: 'icon', glyph: '\\u2715'/);
  expect(read('game/album/panel.js')).not.toMatch(/album\.back/);
});

test('32: an avatar sizes its picture whatever extra classes it has, and has no percent padding', () => {
  const w = read('ui2/widgets.css');
  expect(w).toMatch(/\.ui-avatar \{ overflow: hidden; box-sizing: border-box; padding: 0; \}/);
  expect(w).toMatch(/\.ui-avatar > img \{ width: 100%; height: 100%; \}/);
  expect(w).not.toMatch(/padding: 5%/);
});

test('29: a small-pic tile keeps the price pill in normal flow under the picture', () => {
  const t = read('ui2/tiles.css');
  const rule = t.match(/\.ui-tile\.is-smallpic \.ui-tile-price \{([^}]*)\}/);
  expect(rule[1]).toMatch(/position: static/);
  expect(rule[1]).toMatch(/transform: none/);
});

test('24: a content-fit side panel on a phone grows down to the controls row, not 45 % of the screen', () => {
  const p = read('ui2/panel.css');
  expect(p).toMatch(/\.scr-phone \{ --ui-panel-content-h: 100%; \}/);
  expect(p).toMatch(/\.scr-phone \.ui-dock:has\(> \.ui-panel\[data-kind='side'\]\[data-fit='content'\]\) \{\s*bottom: calc\([\s\S]*?--ui-controls-h/);
});

test('24: the item count of a tile is the kit count badge on the picture\'s corner', () => {
  expect(read('ui2/tiles.js')).toMatch(/own\.classList\.add\('ui-count'\)/);
  expect(read('ui2/tiles.css')).toMatch(/\.ui-tile-n \{\s*position: absolute;[^}]*right: 6%;[^}]*bottom: 14%/);
});
