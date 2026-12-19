/* Dev gallery: one section per shared component, with hard English data. Not in the game bundle. */
import { onScreenChange } from '../ui/screen.js';
import { iconUrl, loadPack } from '../ui-packs/loader.js';
import { node } from './live.js';
import { anchor, ZONES } from './anchor.js';
import { button } from './button.js';
import { card } from './card.js';
import { info, seg, slider, switchCtl } from './controls.js';
import { label, layoutLabels, setLabelPos } from './label.js';
import { list, pillEl, rowEl } from './list.js';
import { empty, hint, lockmark, reward, stars } from './kit.js';
import { dock, panel } from './panel.js';
import { chip, chipEl, tabs } from './tabs.js';
import { tileEl, tileGrid } from './tiles.js';
import { createControlsView } from '../ui/controls-view.js';
import { createSettingsView } from '../ui/settings-view.js';
import './gallery-screens/quests.js';
import './gallery-screens/pen.js';
import './gallery-screens/mybeasts.js';
import { controlsIcon, kindIcon } from '../ui/controls-icons.js';
import { pixelIcon } from '../ui/icons.js';
import { controlsStage } from './gallery-screens/controls.js';
import { bubble, btnGroup, bigCode, chipRow, days, facePin, liveLine, progress, qrSlot, rankBoard } from './parts.js';
import './gallery-screens/bag.js';
import './gallery-screens/stall.js';
import './gallery-screens/wardrobe.js';
import './gallery-screens/friends.js';
import './gallery-screens/invitefriend.js';
import './gallery-screens/chat.js';
import './gallery-screens/kit4.js';
import './gallery-screens/kit7.js';
import './gallery-screens/kit5.js';
import './gallery-screens/hunt.js';
import './gallery-screens/duelhelp.js';
import './gallery-screens/huntmap.js';
import './gallery-screens/startcard.js';
import './gallery-screens/plazamap.js';
import './gallery-screens/flags.js';
import './gallery-screens/racelobby.js';
import './gallery-screens/raceresult.js';
import './gallery-screens/duelend.js';
import './gallery-screens/booth.js';
import './gallery-screens/pixart.js';
import './gallery-screens/social3.js';
import { openScreen, registerScreen } from './gallery-screens/mount.js';
import { avatar, bar, count, dot, iconbtn, noticeStack, price, roundbtn, row, section, timebar } from './widgets.js';

const ICONS = ['bag', 'wardrobe', 'friends', 'settings', 'map', 'hunt', 'interact', 'home', 'exitview', 'games', 'quests', 'throw'];
const NAMES = [
  'Ancient Cloud-Walking Qilin Of The Northern Terrace',
  'Nine-Tailed Ember Fox Of The Western Dunes',
  'Little Moss Turtle',
  'Storm-Backed Whale Of The Silver Current',
  'Paper Lantern Moth',
  'Iron-Hoofed Elk Of The High Bamboo',
  'Sleeping River Otter',
  'Golden-Eyed Crane Of The Palace Roof',
];

function grouped(n) {
  const s = String(n);
  return s.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

function beasts(n) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const locked = i % 11 === 0;
    const price = i % 7 === 0 ? 9999000 : 1500 + i * 125;
    out.push({
      name: NAMES[i % NAMES.length] + (i >= NAMES.length ? ' ' + (i + 1) : ''),
      price: grouped(price),
      swatch: (i % 8) + 1,
      locked,
      lockText: locked ? 'Locked' : '',
      owned: i % 5 === 0 && !locked,
      poor: i % 7 === 0,
    });
  }
  return out;
}

function stack(items) {
  const el = document.createElement('div');
  el.className = 'ui-stack';
  el.append(...items.map(node));
  return el;
}

/* The real controls view in a box (a transformed box holds its fixed children): the joystick and the big Space button */
/** The real Settings view with fake data (also alone and full screen at ?screen=settings). */
function settingsDemo(account = true) {
  const state = { lang: 'en', languages: [{ code: 'vi', name: 'Tiếng Việt' }, { code: 'en', name: 'English' }], quality: 'medium', cutScene: 'short', hideOthersBeasts: false, noChallenges: true, muted: false, master: 0.5, music: 0.4, sfx: 0.7, ambient: 0.6 };
  const words = {
    'settings.systemTitle': 'Settings', 'settings.close': 'Close', 'settings.account': 'Account', 'settings.language': 'Language',
    'settings.langAuto': 'Auto', 'settings.graphics': 'Graphics', 'settings.quality': 'Quality', 'settings.qualityLow': 'Low',
    'settings.qualityMedium': 'Medium', 'settings.qualityHigh': 'High', 'settings.cutScene': 'Skill scene', 'settings.cutFull': 'Full',
    'settings.cutShort': 'Short', 'settings.cutOff': 'Off', 'settings.fpv': 'Third-person view', 'settings.fpvGo': 'Enter',
    'settings.hideOthersBeasts': "Hide others' beasts", 'settings.hideOthersBeastsHint': 'Hides other players\' Spirit Beasts. Helps weak devices run smoother',
    'settings.social': 'Social', 'settings.noChallenges': 'No challenges', 'settings.noChallengesHint': 'Nobody can challenge you to a duel.',
    'settings.audio': 'Sound', 'settings.mute': 'Mute', 'settings.master': 'Master', 'settings.music': 'Music', 'settings.sfx': 'Effects', 'settings.ambient': 'Ambience',
  };
  const icons = { bell: 'speaker', music: 'note', bolt: 'wand', wave: 'ambient', person: 'person' };
  const v = createSettingsView({
    t: (k) => words[k] || k,
    icon: (name) => { const img = document.createElement('img'); img.className = 'pix'; img.alt = ''; img.src = iconUrl(icons[name] || name); return img; },
    onClose() {}, onLanguage() {}, onFpv() {},
    onSetting: (k, val) => { state[k] = val; v.update(state); },
    onVolume: (k, val) => { state[k] = val; },
    onVolumeEnd() {},
    onAccount: account ? () => {} : undefined,
  });
  v.update(state);
  return v.el;
}

function controlsKinds() {
  const box = (title, data0, drag) => {
    const wrap = document.createElement('div');
    wrap.className = 'ui-stack';
    const cap = document.createElement('div');
    cap.textContent = title;
    const stage = document.createElement('div');
    stage.style.cssText = 'position:relative;transform:translateZ(0);width:'+(title.startsWith('Joystick')?'150':'190')+'px;height:'+(title.startsWith('Joystick')?'150':'190')+'px;background:#9bc27a;overflow:hidden;border-radius:6px';
    const v = createControlsView({ t: k => k, icon: controlsIcon });
    const data = { hunt: { visible: false }, ...data0 };
    stage.append(v.el);
    v.update(data);
    if (drag) { v.joy.knob.style.transform = 'translate(22px, -14px)'; }
    wrap.append(cap, stage);
    return wrap;
  };
  const act = (kind, label, extra = {}) => ({ joystick: { visible: false }, hunt: { visible: false }, interact: { state: 'active', label, icon: kindIcon(kind), visible: true, key: 'Space', ...extra } });
  const items = [
    box('Joystick idle', { joystick: { visible: true }, interact: { visible: false } }),
    box('Joystick dragging', { joystick: { visible: true, active: true, knob: { x: 22, y: -14 } }, interact: { visible: false } }, true),
    box('Space: idle (nothing near)', { joystick: { visible: false }, interact: { state: 'idle', label: '', icon: 'hand', visible: true, key: 'Space' } }),
    box('Pet the hen', act('action:pet_animal', 'Pet the hen')),
    box('Feed the companion', act('action:feed_companion', 'Feed')),
    box('Get on the Ancient Cloud-Walking Qilin', act('action:ride_linh', 'Ride the Ancient Cloud-Walking Qilin')),
    box('Enter the house', act('point:building_door', 'Enter')),
    box('Sit on the bench', act('seat', 'Sit down')),
    box('Pick up (no key, touch)', act('action:collect', 'Pick up', { key: '' })),
    box('Unknown kind keeps the hand', act('point:wheat_field', 'Harvest')),
  ];
  const row = document.createElement('div');
  row.style.cssText = 'display:flex;flex-wrap:wrap;gap:12px;align-items:flex-start';
  row.append(controlsStage(0), controlsStage(1), controlsStage(3), ...items);
  return row;
}

function iconSrc(name) { return iconUrl(name); }


function textNode(tag, cls, text) {
  const n = document.createElement(tag);
  n.className = cls;
  n.textContent = text;
  return n;
}

function starIcon() {
  const n = document.createElement('span');
  n.textContent = '★';
  return n;
}

function tabKinds() {
  const word = [
    { id: 'deck', label: 'Deck', selected: true },
    { id: 'owned', label: 'Beasts owned (7/60)', badge: '3' },
    { id: 'sets', label: 'Sets', dot: true },
    { id: 'lock', label: 'Arena', locked: true, reason: 'Unlocks at level 8' },
    { id: 'off', label: 'Off', disabled: true },
  ];
  const regions = [];
  for (let i = 1; i <= 11; i++) {
    regions.push({
      id: 'r' + i,
      label: 'Region ' + i + (i === 7 ? ' Misty Hollow Of The Northern Terrace' : ' Meadow'),
      selected: i === 5,
      locked: i > 6,
      reason: 'Locked',
      meta: { text: i > 6 ? 'Locked' : (i * 3 % 11) + '/10', icon: i > 6 ? null : starIcon() },
    });
  }
  const icons = ['bag', 'wardrobe', 'friends', 'settings', 'map'].map((n, i) => ({
    id: n, label: i === 3 ? 'Settings of the whole game' : n, selected: i === 1,
    icon: Object.assign(document.createElement('img'), { src: iconSrc(n), alt: '' }),
  }));
  const filters = ['All', 'Fire', 'Water', 'Stone', 'Wind', 'Leaf'].map((l, i) => ({ id: l, label: l, pressed: i === 0 }));
  return stack([
    tabs({ items: word, even: false, className: 'ui-tabs-folder', onPick() {} }),
    tabs({ items: word.slice(0, 3), even: true, onPick() {} }),
    tabs({ items: icons, className: 'ui-tabs-icons', onPick() {} }),
    tabs({ items: filters, toggle: true, onPick() {} }),
    tabs({ items: regions, className: 'ui-tabs-region', onPick() {} }),
  ]);
}

function marks() {
  const rowOf = (...items) => { const d = document.createElement('div'); d.className = 'ui-iconrow'; d.append(...items.map(node)); return d; };
  return stack([
    rowOf(stars({ value: 0 }), stars({ value: 1 }), stars({ value: 3, ring: true }), stars({ value: 5, ring: true }), stars({ value: 5, max: 8, size: 'sm' })),
    rowOf(
      reward({ tone: 'coin', icon: starIcon(), text: '+12,500,000 coins' }),
      reward({ tone: 'xp', text: '+340 XP' }),
      reward({ tone: 'ok', text: 'Claimed' }),
      reward({ tone: 'coin', text: 'Short by 9,997,500', short: true }),
    ),
    rowOf(
      chipEl('span', '', 'Pay chip 1,250 coins'),
      pillEl('span', '', 'Open now'),
      pillEl('span', '', 'Waiting for two more riders of the northern court'),
      chip('Filter on', { pressed: true }),
      chip('Filter off'),
      chip('Locked', { locked: true }),
      chip('1,250 coins', { button: false }),
    ),
    rowOf(lockmark({ text: 'Unlocks at level 8' }), lockmark({})),
    hint({ text: 'Tap a house to see its target beast. A long English hint wraps inside a narrow phone without being cut.', icon: starIcon() }),
    hint({ text: 'Short hint' }),
    empty({ title: 'No friends yet', text: 'Invite a friend to see them here.', icon: starIcon() }),
    empty({ text: 'Nothing in this pen yet' }),
    stack([
      timebar({ value: 0.7, text: '0:42', label: 'Time' }),
      timebar({ value: 0.1, text: '0:04', label: 'Almost out' }),
      bar({ value: 0, max: 10, label: 'Empty' }),
      bar({ value: 10, max: 10, label: 'Full' }),
    ]),
  ]);
}

function rowKinds() {
  const act = (t, k) => button(t, { kind: k || 'secondary' });
  const base = { avatar: null };
  const mk = (extra) => row({ ...base, avatar: avatar({ text: 'N', label: 'N' }), title: 'Nana of the northern terrace and her friends', sub: 'Online, two hours ago', actions: [act('Visit'), act('Challenge', 'primary')], ...extra });
  const hand = rowEl('card', 'div', 'demo-own', '');
  hand.textContent = 'A screen row drawn by rowEl (card)';
  const line = rowEl('line', 'div', 'demo-own', 'A screen row drawn by rowEl (line)');
  return stack([
    mk({}),
    mk({ busy: true, sub: 'Busy' }),
    mk({ locked: true, reason: 'Unlocks at level 8', actions: [act('Visit')] }),
    mk({ poor: true, sub: 'Short of coins', actions: [price({ amount: '9,999,000', have: 10, cost: 9999000, short: 'Short by 9,998,990' })] }),
    mk({ avatar: null, sub: '', actions: [] }),
    hand, line,
    list(Array.from({ length: 60 }, (_, i) => ({ id: 'r' + i, title: NAMES[i % NAMES.length], sub: 'Row ' + (i + 1), avatar: avatar({ text: String(i % 9) }), actions: [act('Open')] })), 'Nothing here'),
  ]);
}

function beastTiles() {
  const g = beasts(14).map((b, i) => ({
    ...b, id: 'b' + i,
    tag: 'Lv ' + ((i % 5) + 1),
    elem: i % 2 ? starIcon() : null,
    plus: i % 3 === 0,
    selected: i === 2,
    stars: i % 4 ? stars({ value: (i % 5) + 1, size: 'sm', ring: (i % 5) > 0 }) : null,
  }));
  const own = tileEl('div', 'demo-own', 'Screen tile');
  return stack([tileGrid(g), own, tileGrid(beasts(60))]);
}


function itemTiles() {
  const pic = (i) => { const n = document.createElement('span'); n.textContent = ['🍖', '🥕', '🍎', '🐟', '🌾', '🍯'][i % 6]; return n; };
  const mk = (n, buy) => Array.from({ length: n }, (_, i) => ({
    id: 'i' + i, pic: pic(i), n: i === 0 ? '' : (i % 4 === 0 ? '12,345' : String(i * 3)),
    selected: i === 1, poor: buy && i % 5 === 3,
    name: buy ? (i % 3 === 0 ? 'Roasted Nine-Tailed Ember Fox Treat' : 'Carrot') : '',
    buy: buy ? price({ amount: grouped(1500 * (i + 1)), have: i % 5 === 3 ? 10 : 99999999, cost: 1500 * (i + 1), short: i % 5 === 3 ? 'Short by 1,490' : '', onBuy() {} }) : null,
  }));
  return stack([
    textNode('p', 'ui-hint', 'Small (about 6 a row on a phone): picture + count, 18 items'),
    tileGrid({ size: 'sm', items: mk(18, false) }),
    textNode('p', 'ui-hint', 'Medium (about 4 a row): picture + count + price under it, one short of coins'),
    tileGrid({ size: 'md', items: mk(8, true) }),
    textNode('p', 'ui-hint', 'Empty small grid'),
    tileGrid({ size: 'sm', items: [] }),
  ]);
}

function liveParts() {
  const l = liveLine({ text: 'Tap a food to see what it does', action: button('Use', { kind: 'primary' }) });
  const l2 = liveLine({ text: 'A very long English line that says what the chosen item does for the Ancient Cloud-Walking Qilin', action: button('Use it now', { kind: 'primary' }), tone: 'ok' });
  const l3 = liveLine({ text: 'Nothing picked', tone: 'bad' });
  return stack([l, l2, l3, button('Change the first line', { kind: 'secondary', onClick() { l.update({ text: 'Updated ' + Date.now() % 1000, action: null }); } })]);
}

function progressParts() {
  const coin = (t) => reward({ tone: 'coin', text: t });
  const pic = () => { const n = document.createElement('span'); n.textContent = '⭐'; return n; };
  return stack([
    progress({ icon: pic(), title: 'Walk the Ancient Cloud-Walking Qilin round the northern terrace three times', value: 3, max: 5, text: '3/5', end: coin('+1,250') }),
    progress({ icon: pic(), title: 'Feed a friend', value: 0, max: 5, text: '0/5', end: coin('+500'), note: 'Resets at midnight' }),
    progress({ icon: pic(), title: 'Ready to claim', value: 5, max: 5, text: '5/5', state: 'ready', end: button('Claim', { kind: 'primary' }) }),
    progress({ icon: pic(), title: 'Done', value: 5, max: 5, text: '5/5', state: 'done', end: reward({ tone: 'ok', text: 'Claimed' }) }),
    progress({ title: 'Locked until level 8, no picture', value: 0, max: 3, text: '0/3', state: 'wait' }),
    progress({ title: 'No bar, text only' }),
    days({ items: [1, 2, 3, 4, 5, 6, 7].map((n) => ({ id: n, label: 'Day ' + n, text: n === 7 ? '12,500' : String(n * 100), icon: pixelIcon(n < 3 ? 'check' : (n === 7 ? 'gift' : 'coin')), state: n < 3 ? 'done' : (n === 3 ? 'today' : 'future') })) }),
    days({ items: [] }),
  ]);
}

function rankParts() {
  const face = (t) => { const n = document.createElement('span'); n.textContent = t; return n; };
  const rows = Array.from({ length: 12 }, (_, i) => ({ id: 'r' + i, rank: String(i + 1), avatar: face('🙂'), name: i === 2 ? 'The Honourable Keeper Of The Silver Current Gate' : 'Player ' + (i + 1), score: grouped(9999000 - i * 811000), me: i === 4 }));
  return stack([
    rankBoard({ rows }),
    rankBoard({ rows: rows.slice(0, 3).map((r) => ({ ...r, avatar: null })) }),
    rankBoard({ rows: [], emptyText: 'Nobody on the board yet' }),
  ]);
}

function friendParts() {
  const beast = () => { const n = document.createElement('span'); n.textContent = '🦊'; return n; };
  const marks = document.createElement('div');
  marks.className = 'ui-iconrow';
  marks.append(node(facePin({ text: 'N', label: 'Nana', online: true, badge: beast() })), node(facePin({ text: 'K', label: 'Kim', online: false })), node(facePin({ text: 'Z', label: 'Zed' })), node(facePin({ text: 'B', online: true, badge: beast() })));
  const btns = (n) => btnGroup({ items: Array.from({ length: n }, (_, i) => button(['Visit', 'Gift a beast', 'Chat with the whole northern court', 'Remove'][i], { kind: i === 0 ? 'primary' : 'secondary' })) });
  return stack([marks, btns(4), btns(2)]);
}

function codeParts() {
  const qr = document.createElement('canvas');
  qr.width = 21; qr.height = 21;
  const g = qr.getContext('2d');
  if (g) for (let y = 0; y < 21; y++) for (let x = 0; x < 21; x++) if ((x * 7 + y * 13 + x * y) % 3 === 0) g.fillRect(x, y, 1, 1);
  return stack([
    bigCode({ label: 'Your code', text: 'ZOO-4F9K2' }),
    bigCode({ text: 'A-VERY-LONG-INVITE-CODE-FROM-THE-NORTHERN-COURT-0123456789' }),
    qrSlot({ node: qr, label: 'QR code' }),
    qrSlot({ empty: 'Making the code...' }),
    hint({ tone: 'ok', text: 'Done: 1,250 coins added to both of you.' }),
    hint({ tone: 'bad', text: 'This code is not right. Check it and try again.' }),
  ]);
}

function chatParts() {
  const items = ['Hello', 'Come to my home', 'Thank you very much indeed', 'Good game', 'Wait for me', 'Nice beast', 'See you soon'].map((t) => chip(t, {}));
  return stack([
    bubble({ name: 'Nana', text: 'Hi! Want to ride the clouds with me this evening?', tail: true }),
    bubble({ text: 'Yes!', mine: true, tail: true }),
    bubble({ name: 'Nana', text: 'A very long message with a_very_long_unbroken_word_that_must_wrap_inside_the_bubble_and_never_push_the_panel_wider_than_the_screen' }),
    bubble({ text: 'Short', mine: true }),
    chipRow({ items }),
    chipRow({ items: items.map((c) => chip(c.bag.data.label, {})), scroll: true }),
  ]);
}

function panelKinds() {
  const hold = (p) => { const d = document.createElement('div'); d.className = 'ui-side-hold'; d.append(node(p)); return d; };
  return stack([
    hold(panel({ kind: 'side', edge: 'right', fit: 'content', title: 'Fit content side panel', closeLabel: 'Close', body: [hint({ text: 'As tall as its content, hangs from the top.' }), reward({ tone: 'coin', text: '+50 coins' })], foot: [button('Done', { kind: 'primary' })] })),
    hold(panel({ kind: 'full', fit: 'content', title: 'Fit content full panel', closeLabel: 'Close', body: [empty({ text: 'Nothing to show yet' })] })),
    hold(panel({ kind: 'side', edge: 'right', title: 'Side panel with 0 items', closeLabel: 'Close', body: [list([], 'No friends yet. Invite one with the button below.')], foot: [button('Invite friend', { kind: 'primary' })] })),
  ]);
}

/* Typography: every role of the one type table, in its real size and weight on this screen class (the numbers are read back) */
const TYPE_ROLES = [
  ['title', 'Zoo Shop', 'Cửa hàng thú', 'full panel title'],
  ['title-side', 'Friends', 'Bạn bè', 'side panel title'],
  ['section', 'Today\'s quests', 'Nhiệm vụ hôm nay', 'section title'],
  ['number-big', '12,500', '12.500', 'coins, score'],
  ['row', 'Feed the little hen', 'Cho gà con ăn', 'row label, action'],
  ['button', 'Open the pen', 'Mở chuồng', 'button text'],
  ['num', '3 / 5', '3 / 5', 'number in a row'],
  ['body', 'A friend left a beast at your gate', 'Bạn để một chú thú ở cổng', 'body text'],
  ['label', 'Level 12', 'Cấp 12', 'small label'],
  ['caption', 'Morning, sunny, 12 people', 'Sáng, nắng, 12 người', 'caption'],
  ['hint', 'Tap a beast to see its card', 'Chạm vào thú để xem thẻ', 'hint'],
  ['badge', '9+', '9+', 'count badge'],
  ['display-s', 'Round 2', 'Hiệp 2', 'big word, small'],
  ['display-m', 'Victory', 'Thắng', 'big word, medium'],
  ['display-l', '3', '3', 'big word, large'],
];
const COMPOSITE = {
  'title': 'var(--ty-title)',
  'title-side': 'var(--ty-title-side)',
  'section': 'var(--ty-section)',
  'number-big': 'var(--ty-number-big)',
  'row': 'var(--ty-row)',
  'button': 'var(--ty-button)',
  'num': 'var(--ty-num)',
  'body': 'var(--ty-body)',
  'label': 'var(--ty-label)',
  'caption': 'var(--ty-caption)',
  'hint': 'var(--ty-hint)',
  'badge': 'var(--ty-badge)',
  'display-s': 'var(--ty-display-s)',
  'display-m': 'var(--ty-display-m)',
  'display-l': 'var(--ty-display-l)',
};
function typographyParts() {
  const wrap = document.createElement('div');
  wrap.className = 'ui-stack';
  const rows = [];
  for (const [role, en, vi, use] of TYPE_ROLES) {
    const r = document.createElement('div');
    r.style.cssText = 'display:grid;grid-template-columns:minmax(0,1fr) auto;gap:4px 16px;align-items:baseline;padding:4px 0;border-bottom:1px solid #c9ab85';
    const name = textNode('div', '', role + ' (' + use + ')');
    const meta = textNode('div', '', '');
    name.style.font = meta.style.font = 'var(--ty-caption)';
    meta.style.fontWeight = 'var(--ty-fw-medium)';
    const sample = document.createElement('div');
    sample.style.cssText = 'grid-column:1/-1;display:flex;flex-wrap:wrap;gap:16px;align-items:baseline';
    sample.style.font = COMPOSITE[role];
    sample.append(textNode('span', '', en), textNode('span', '', vi));
    r.append(name, meta, sample);
    rows.push({ sample, meta });
    wrap.append(r);
  }
  const hud = textNode('div', '', 'HUD weights: coins 900, "Lv" 500, level number 800, quest line 600');
  wrap.append(hud);
  const read = () => rows.forEach(({ sample, meta }) => {
    const cs = getComputedStyle(sample);
    meta.textContent = cs.fontSize + ' / ' + cs.fontWeight;
  });
  onScreenChange(read);
  window.addEventListener('resize', read);
  setTimeout(read, 0);
  return wrap;
}

function build() {
  const iconRow = document.createElement('div');
  iconRow.className = 'ui-iconrow';
  ICONS.forEach((name, i) => {
    iconRow.append(node(iconbtn({
      src: iconSrc(name),
      label: name,
      pressed: i === 1,
      disabled: i === 3,
      badge: i === 2 ? dot({ label: 'New' }) : (i === 7 ? count({ text: 'x25' }) : null),
    })));
  });

  const rounds = document.createElement('div');
  rounds.className = 'ui-iconrow ui-cluster';
  rounds.append(
    node(roundbtn({ src: iconSrc('hunt'), label: 'Hunt', size: 'lg' })),
    node(roundbtn({ src: iconSrc('hunt'), label: 'Hunt pressed', size: 'lg', pressed: true })),
    node(roundbtn({ src: iconSrc('hunt'), label: 'Hunt disabled', size: 'lg', disabled: true })),
    node(roundbtn({ src: iconSrc('interact'), label: 'Interact' })),
    node(roundbtn({ src: iconSrc('interact'), label: 'Interact pressed', pressed: true })),
    node(roundbtn({ src: iconSrc('interact'), label: 'Interact disabled', disabled: true })),
    node(roundbtn({ src: iconSrc('throw'), label: 'Throw', badge: count({ text: 'x3' }) })),
    node(roundbtn({ src: iconSrc('throw'), label: 'Throw pressed', pressed: true })),
    node(roundbtn({ src: iconSrc('throw'), label: 'Throw disabled', disabled: true })),
  );

  const controls = stack([
    switchCtl({ checked: true, label: 'Challenges on', onChange() {} }),
    switchCtl({ checked: false, label: 'Challenges off', onChange() {} }),
    switchCtl({ checked: false, disabled: true, label: 'Challenges disabled' }),
    seg({
      label: 'Quality',
      value: 'medium',
      options: [['low', 'Low'], ['medium', 'Medium'], ['high', 'Very high detail']],
      onChange() {},
    }),
    slider({ label: 'Master volume', value: 70, onInput() {}, onChange() {} }),
    slider({ label: 'Muted bus', value: 0, disabled: true }),
    info({ text: 'This help stays hidden until the mark is pressed. It is a long English sentence so the line can wrap inside a narrow phone.', label: 'About quality' }),
  ]);

  const meters = document.createElement('div');
  meters.className = 'ui-stack';
  meters.append(
    node(bar({ value: 640, max: 1000, label: 'Coin chest' })),
    node(timebar({ value: 0.4, label: 'Invite time' })),
    stack([
      count({ text: 'x25' }),
      dot({ label: 'Unread' }),
      chip('Matched strength', { pressed: true }),
      chip('2 to 8 players'),
      chip('1200', { button: false }),
      avatar({ label: 'Nana of the northern terrace', text: 'N' }),
      avatar({ label: 'Bag', src: iconSrc('bag') }),
    ]),
  );

  const narrow = document.createElement('div');
  narrow.className = 'ui-narrow';
  narrow.append(node(row({
    avatar: avatar({ text: 'B', label: 'Bi' }),
    title: 'Ancient Cloud-Walking Qilin Of The Northern Terrace',
    sub: 'Visited two hours ago, still hungry',
    actions: [
      button('Visit home', { kind: 'secondary' }),
      button('Challenge', { kind: 'primary' }),
      button('Message', { kind: 'ghost' }),
    ],
  })));

  const prices = stack([
    price({ amount: 1500, have: 9999000, onBuy() {} }),
    price({ amount: grouped(9999000), have: 1500, cost: 9999000, short: 'Short by 9997500', onBuy() {} }),
  ]);

  const cards = document.createElement('div');
  cards.className = 'ui-dock-row';
  cards.append(
    node(card({
      dock: 'top', time: 0.66,
      title: 'Challenge from the Northern Cloud Court',
      body: 'A countdown sits on the card. Later is the decline, so there is no close mark.',
      action: button('Later', { kind: 'secondary' }),
    })),
    node(card({
      dock: 'bottom',
      title: 'Sprout Of The High Bamboo',
      body: 'This card sits above the joystick and the action cluster.',
      action: button('Wave', { kind: 'primary' }),
    })),
    node(card({
      dock: 'world',
      title: 'Play together',
      body: 'World-anchored above a head, clamped by the caller.',
      action: button('Dance', { kind: 'secondary' }),
    })),
  );

  const anchorDemo = document.createElement('div');
  anchorDemo.className = 'ui-anchor-demo';
  for (const id of ZONES) {
    anchorDemo.append(node(anchor(id, [
      button(id, { kind: 'icon', glyph: id.slice(0, 1).toUpperCase() }),
    ])));
  }

  const band = document.createElement('div');
  band.className = 'ui-label-band';
  band.append(
    node(label('Ancient Cloud-Walking Qilin', 0, 0)),
    node(label('Nine-Tailed Ember Fox Of The Western Dunes', 0, 0)),
    node(label('Storm-Backed Whale', 0, 0)),
  );

  const sideHold = document.createElement('div');
  sideHold.className = 'ui-side-hold';
  sideHold.append(node(panel({
    kind: 'side',
    edge: 'right',
    title: 'Friends of the Northern Cloud Court With A Very Long English Name',
    titleIcon: iconSrc('friends'),
    backLabel: 'Back',
    onBack() {},
    actions: [chip('Invite friend')],
    closeLabel: 'Close',
    body: [list([], 'Nothing in this pen yet'), tileGrid(beasts(60))],
  })));

  const fullDock = dock(panel({
    kind: 'full',
    title: 'Full panel inside its dock',
    closeLabel: 'Close',
    body: [section({ title: 'Docked', body: [document.createTextNode('Centred, near full screen, max width on a desk.')] })],
  }));

  return panel({
    kind: 'full',
    flat: true, // the page itself is the paper: the demo panels below keep their one wood frame
    title: 'Shared components of the Northern Cloud Court',
    titleIcon: iconSrc('settings'),
    closeLabel: 'Close',
    body: [
      section({ title: 'Typography: every role, size / weight on this screen', body: [typographyParts()] }),
      section({ title: 'Icons', body: [iconRow] }),
      section({ title: 'Round buttons', body: [rounds] }),
      section({ title: 'Switch, segments, slider, info', body: [controls] }),
      section({ title: 'Bar, time, count, dot, chip, avatar', body: [meters] }),
      section({ title: 'Rows', body: [
        list([], 'Nothing in this pen yet'),
        row({
          avatar: avatar({ text: 'Q', label: 'Qilin' }),
          title: 'Ancient Cloud-Walking Qilin Of The Northern Terrace',
          sub: 'Level 12, owned, a very long English subtitle that should stay on one line',
          actions: [button('Open', { kind: 'primary' }), button('Feed', { kind: 'secondary' })],
        }),
        narrow,
      ] }),
      section({ title: 'Tabs: word, folder, even, icon, toggle, region (name + stars + number, locked)', body: [tabKinds()] }),
      section({ title: 'Marks: stars, rewards, pills, lock, hint, empty, bars with time', body: [marks()] }),
      section({ title: 'Rows: shared row, states, own rows, 60 rows', body: [rowKinds()] }),
      section({ title: 'Beast cards: tiles with corners, selected, locked, own tile, 60 tiles', body: [beastTiles()] }),
      section({ title: 'Item tiles and grid sizes: picture + count + buy, small and medium grids', body: [itemTiles()] }),
      section({ title: 'Live line: text that changes + action', body: [liveParts()] }),
      section({ title: 'Progress rows and day strip', body: [progressParts()] }),
      section({ title: 'Rank board', body: [rankParts()] }),
      section({ title: 'Face marks and even buttons', body: [friendParts()] }),
      section({ title: 'Big code, QR slot, answer tint', body: [codeParts()] }),
      section({ title: 'Chat bubbles and chip rows', body: [chatParts()] }),
      section({ title: 'Panels: fit content, empty body, footer', body: [panelKinds()] }),
      section({ title: 'Controls: joystick, the big Space button by action', body: [controlsKinds()] }),
      section({ title: 'Screens: Settings (real view, fake data; ?screen=settings = alone, full screen)', body: [(() => { const h = document.createElement('div'); h.style.cssText = 'height:min(86vh,640px);display:flex;flex-direction:column;justify-content:center'; h.append(settingsDemo()); return h; })()] }),
      section({ title: 'Price', body: [prices] }),
      section({ title: 'Notices', body: [noticeStack([
        { icon: '!', text: 'A friend left a beast at your gate this morning' },
        { icon: '*', text: 'The race lobby is open and two riders are waiting' },
        { icon: '+', text: 'This third line is capped and must not show' },
      ])] }),
      section({ title: 'Cards', body: [cards] }),
      section({ title: 'Anchors and world labels', body: [anchorDemo, band] }),
      section({ title: 'Side panel', body: [sideHold] }),
      section({ title: 'Full dock', body: [fullDock] }),
    ],
  });
}

function placeLabels() {
  const band = document.querySelector('.ui-label-band');
  if (!band) return;
  const nodes = [...band.querySelectorAll('.ui-label')];
  const w = band.clientWidth;
  const h = band.clientHeight;
  nodes.forEach((el, i) => {
    setLabelPos(el, ((i + 0.5) / nodes.length) * w, h / 2);
  });
  layoutLabels(band);
}

registerScreen('settings', () => settingsDemo());
const root = document.getElementById('gallery');
loadPack().then(() => {
  const held = openScreen(new URLSearchParams(location.search).get('screen'));
  if (held) root.replaceChildren(held);
  else root.replaceChildren(node(build()));
  const arm = () => {
    placeLabels();
    document.documentElement.dataset.uiGallery = 'ready';
  };
  onScreenChange(arm);
  window.addEventListener('resize', arm);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(arm);
  else arm();
  arm();
});
