/* Gallery demos of the kit4 parts (?screen=kit4-stack | kit4-rowtile | kit4-card | kit4-chat, &v= variants). Dev only. */
import { node } from '../live.js';
import { dock, panel } from '../panel.js';
import { button } from '../button.js';
import { field } from '../controls.js';
import { bubble } from '../parts.js';
import { beastCard } from '../beast.js';
import { tabs } from '../tabs.js';
import { list, rowEl } from '../list.js';
import { tileGrid } from '../tiles.js';
import { registerScreen, variant } from './mount.js';

const fake = (cls, css, text) => {
  const n = document.createElement('div');
  n.className = cls;
  if (css) n.style.cssText = css;
  if (text) n.textContent = text;
  return n;
};

/* kit4-stack: a fake HUD top-left stack (player card + quest line, 1 or 2 lines) and a side panel under all of it.
   v=0 two-line quest line, v=1 one line, v=2 two lines + panel under='line'. */
function stackDemo(v = variant()) {
  document.body.classList.remove('ui-gallery'); // real fixed docks, as in the game
  const wrap = fake('kit4-stack', 'position:fixed;inset:0;pointer-events:none');
  const tl = fake('', 'position:fixed;z-index:20;top:calc(var(--ui-margin) + var(--ui-safe-top));left:calc(var(--ui-margin) + var(--ui-safe-left));width:68%;display:flex;flex-direction:column;gap:var(--ui-gap-1)');
  tl.dataset.ui = 'hud-tl';
  tl.append(
    fake('ui-pill', 'height:var(--ui-hud-row-h);box-sizing:border-box;display:flex;align-items:center', 'Lv 18  657M'),
    fake('ui-pill', 'white-space:normal;box-sizing:border-box', v === 1 ? 'Win a hunt!' : 'Wild Beast at the Stage! 2:06 left, come and see it before it runs away'),
  );
  const rows = Array.from({ length: 14 }, (_, i) => ({ id: 'q' + i, title: 'Quest line number ' + (i + 1), sub: 'Take a Spirit Beast for a ride!' }));
  const p = panel({ kind: 'side', edge: 'right', title: 'Quests', closeLabel: 'Close', onClose() {}, body: [list(rows, 'Nothing yet')], under: v === 2 ? 'line' : undefined });
  wrap.append(tl, node(dock(p)));
  return wrap;
}
registerScreen('kit4-stack', stackDemo, 'edge');

/* kit4-rowtile: the horizontal item tile in a side panel (target 15). v=0 four items, v=1 long English names + 12 items. */
function rowTileDemo(v = variant()) {
  document.body.classList.remove('ui-gallery');
  const EMOJI = ['\u{1F41F}', '\u{1F356}', '\u{1F955}', '\u{1F33E}'];
  const NAMES = ['Fish', 'Meat', 'Carrot', 'Seeds'];
  const LONG = ['Roasted Nine-Tailed Ember Fox Treat', 'Honeyed Moonlight Dumpling', 'Carrot', 'Supercalifragilisticexpialidocious'];
  const count = v === 1 ? 12 : 4;
  const items = Array.from({ length: count }, (_, i) => {
    const poor = i % 4 === 3;
    const pic = document.createElement('span');
    pic.textContent = EMOJI[i % 4];
    return {
      id: 'f' + i, layout: 'row', pic,
      name: (v === 1 ? LONG : NAMES)[i % 4],
      sub: (10 + i * 5) + ' xu',
      fav: i === 2, flag: i === 2 ? 'Favourite' : '',
      poor,
      buy: button(poor ? 'Short by 12' : 'Buy', { kind: 'leaf', poor }),
    };
  });
  const p = panel({ kind: 'side', edge: 'left', title: 'Food stall', closeLabel: 'Close', onClose() {}, body: [tileGrid({ items, size: 'row' })] });
  const wrap = fake('', 'position:fixed;inset:0;pointer-events:none');
  wrap.append(node(dock(p)));
  return wrap;
}
registerScreen('kit4-rowtile', rowTileDemo, 'edge');

/* kit4-card: rowEl('card') pads itself, no screen rule. v=0 a plain card row with a title and a line. */
function cardDemo() {
  document.body.classList.remove('ui-gallery');
  const c = rowEl('card', 'div', '');
  c.append(fake('', '', 'A friend card with no own padding rule'), fake('', 'font-size:var(--ty-caption-fs)', 'The kit gives it the inner padding.'));
  const hold = fake('', 'position:fixed;inset:var(--ui-margin);display:flex;flex-direction:column;gap:var(--ui-space-2);justify-content:center');
  hold.append(c);
  return hold;
}
registerScreen('kit4-card', cardDemo, 'edge');

/* kit4-field: a field fills the space beside its button (ui-hrow > ui-field). v=0 one button, v=1 long English button. */
function fieldDemo(v = variant()) {
  document.body.classList.remove('ui-gallery');
  const row = rowEl('wrap', 'div', '');
  row.append(node(field({ placeholder: 'Type a friend code', label: 'Friend code' })), node(button(v === 1 ? 'Send the invitation now' : 'Add', { kind: 'primary' })));
  const hold = fake('', 'position:fixed;inset:var(--ui-margin);display:flex;flex-direction:column;justify-content:center');
  hold.append(row);
  return hold;
}
registerScreen('kit4-field', fieldDemo, 'edge');

/* kit4-chat: bubbles with an icon beside the text (v=0), long English (v=1). */
function chatDemo(v = variant()) {
  document.body.classList.remove('ui-gallery');
  const pic = () => Object.assign(document.createElement('span'), { textContent: '\u{1F381}' });
  const long = 'A very long message from the Northern Cloud Court that has to wrap onto several lines beside its picture';
  const hold = fake('', 'position:fixed;inset:var(--ui-margin);display:flex;flex-direction:column;gap:var(--ui-space-2);justify-content:center');
  hold.append(
    node(bubble({ id: 1, name: 'Bi', text: v === 1 ? long : 'Sent you a gift', icon: pic(), tail: true })),
    node(bubble({ id: 2, mine: true, text: v === 1 ? long : 'Thanks!', icon: pic(), tail: true })),
    node(bubble({ id: 3, name: 'Bi', text: 'A plain message, no icon', tail: true })),
  );
  return hold;
}
registerScreen('kit4-chat', chatDemo, 'edge');

/* kit4-tabs: icon tabs with long English single words (item 7): break only between words, ellipsis for a word that does not fit. */
function tabsDemo() {
  document.body.classList.remove('ui-gallery');
  const pic = (e) => Object.assign(document.createElement('span'), { textContent: e });
  const items = [['Character', '\u{1F9D1}'], ['Accessories', '\u{1F452}'], ['Supercalifragilistic', '\u{1F381}'], ['Hats and Capes', '\u{1F3A9}']]
    .map(([label, e], i) => ({ id: 't' + i, label, icon: pic(e), selected: i === 0, title: label }));
  const hold = fake('', 'position:fixed;inset:var(--ui-margin);display:flex;flex-direction:column;justify-content:center');
  hold.append(node(tabs({ items, even: true, className: 'ui-tabs-icons', onPick() {} })));
  return hold;
}
registerScreen('kit4-tabs', tabsDemo, 'edge');

/* kit4-beast: beastCard at xs / sm / md with rarities, stars, elements and states. v=0 md, v=1 sm, v=2 xs, v=3 long English names,
   v=4 / v=5 md / sm with the name plate under the picture, tag icon, add marks, picked, a tappable empty slot (kit round 5). */
function beastDemo(v = variant()) {
  document.body.classList.remove('ui-gallery');
  const size = ['md', 'sm', 'xs', 'md', 'md', 'sm'][v] || 'md';
  const plate = v >= 4;
  const E = ['\u{1F422}', '\u{1F43B}', '\u{1F98A}', '\u{1F43F}', '\u{1F438}', '\u{1F430}', '\u{1F412}', '\u{1F405}'];
  const R = ['common', 'uncommon', 'rare', 'epic', 'legendary'];
  const EL = ['hoa', 'thuy', 'moc', 'kim', 'tho'];
  const NAMES = ['Mossy Turtle', 'Ember Bear', 'Fire Fox', 'Wind Squirrel', 'Water Frog', 'White Rabbit', 'Stone Monkey', 'Tiger Cub'];
  const LONG = ['Ancient Cloud-Walking Qilin', 'Nine-Tailed Ember Fox', 'Supercalifragilistic', 'Wind Squirrel', 'Storm-Backed Whale', 'White Rabbit', 'Stone Monkey', 'Tiger Cub'];
  const mk = (i, extra) => {
    const pic = document.createElement('span');
    pic.style.fontSize = '2.2em';
    pic.textContent = E[i % 8];
    const badge = document.createElement('span');
    badge.textContent = ['\u{1F525}', '\u{1F4A7}', '\u{1F33F}', '\u2699', '\u26F0'][i % 5];
    return node(beastCard({
      id: 'b' + i, pic, badge, size, name: (v === 3 ? LONG : NAMES)[i % 8], rarity: R[i % 5], element: EL[i % 5],
      stars: [0, 1, 2, 3, 4, 5][i % 6], tag: 'Lv ' + (1 + (i % 5)), hp: String(120 + i * 15), atk: String(30 + i * 4),
      power: i % 4 === 3 ? String(400 + i * 9) : undefined, hpIcon: Object.assign(document.createElement('span'), { textContent: '\u2764' }), atkIcon: Object.assign(document.createElement('span'), { textContent: '\u2694' }),
      plate, tagIcon: plate ? Object.assign(document.createElement('span'), { textContent: '\u{1F95A}' }) : null, plus: plate && !extra, onClick() {}, ...extra,
    }));
  };
  const grid = fake('', 'display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:var(--ui-space-2);width:100%;max-width:380px');
  for (let i = 0; i < 8; i++) grid.append(mk(i));
  grid.append(mk(1, { state: 'selected' }), mk(2, { state: 'picked' }), mk(3, { state: 'locked', lockText: 'Lv 12' }), mk(4, { state: 'empty', emptyText: 'Trick card', plus: plate }));
  const hold = fake('', 'position:fixed;inset:var(--ui-margin);display:flex;flex-direction:column;justify-content:center;overflow:auto;padding:var(--ui-space-2)');
  hold.append(grid);
  return hold;
}
registerScreen('kit4-beast', beastDemo, 'edge');
