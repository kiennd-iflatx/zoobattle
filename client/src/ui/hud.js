/**
 * Section 16 — GAME UI
 * HUD, toast, character selection, name tags, chat, joystick, action dock/panel.
 */
import * as THREE from 'three';
import { PLAYER_NAME_MAX, CHAT_MAX, NAME_POOLS } from '../game/config.js';
import { pick, clamp, $ } from '../game/util.js';
import { Registry } from '../engine/registry.js';
import { app, input } from '../game/player.js';
import { pixelIcon } from './icons.js';
import { Controls } from './controls-glue.js';
import { createNoticesView } from './notices-view.js';
import { createToasts } from './toasts.js';
import { Settings } from '../game/settings.js';
import gameData from '@shared/game-data';
 // (loaded only when a feature is switched on)
import { drawAvatar } from './avatar.js';
import { snackMult } from '../game/buffs.js';
import { PHONE, LOW } from './screen.js';
import { toastLimits } from './notice-rules.js';
import { t as _t, tn as _tn, shownName, lang as _lang } from '../i18n.js';
import { homeHud } from './hud-home.js';

document.documentElement.classList.toggle('home-only', true); // (static in index.html: styles/features/home-only.css)

/* Late-bound multiplayer ref (set from main.ts to avoid circular dep) */
let _Multiplayer = null;
export function setMultiplayer(mp) { _Multiplayer = mp; }


const UI = (() => {
  const el = {
    setup: $('setup'), hud: document.querySelector('.hud'),
    tags: $('nameTags'), greeting: document.querySelector('.hud p')
  };
  // The notice lines (ui/notices-view.js, a pure view): small cream pills under the quest line, top left, oldest on top. UI.toast keeps the
  // state of the lines (ui/toasts.js: text, count, timers, queue) and feeds the view after every change. Only answers to the player's own actions come
  // here (news has no column any more); the view never takes a tap.
  const noticeView = createNoticesView({ t: _t, tn: _tn, icon: pixelIcon });
  document.body.append(noticeView.el);
  // The notice policy (ui/notice-rules.js toastLimits): at most two lines on every screen class; a phone's lines are shorter lived
  const { toast, toastOff } = createToasts({ view: noticeView, limits: () => toastLimits({ small: PHONE.matches || LOW.matches }) });
  function flash() { if (Settings.get('reduceMotion')) return; const f = $('flash'); f.classList.add('on'); requestAnimationFrame(() => requestAnimationFrame(() => f.classList.remove('on'))); }
  /** Make a character the chosen one (an account's fixed character). Unknown ids change nothing. */
  function pickCharacter(id) {
    if (Registry.characters.get(id)) app.character = id;
  }

  /* JOYSTICK NỔI (the three nodes are the controls view's, ui/controls-glue.js): chạm trong vùng cần (ô nhỏ quanh đế cần ở góc dưới trái) ⇒ đế cần dời tới ngón tay, kéo để đi
     (tốc độ tỉ lệ độ đẩy, không có chạy). Thả ⇒ về chỗ mặc định. Đa chạm: chỉ theo đúng pointerId đã bắt đầu. */
  const { base: joy, knob, zone } = Controls.joy;
  let jid = null, cx = 0, cy = 0, R = 1;
  function moveJoy(e) {
    let dx = e.clientX - cx, dy = e.clientY - cy;
    const d = Math.hypot(dx, dy);
    if (d > R) { dx *= R / d; dy *= R / d; }
    input.jx = dx / R; input.jy = dy / R;
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
  }
  function startJoy(e) {
    // a first finger on the screen: the one that held the stick is gone (iPad: a system gesture took it, no pointerup)
    if (jid !== null && e.pointerType === 'touch' && e.isPrimary) releaseJoy();
    if (jid !== null || app.screen !== 'game') return;
    e.preventDefault();
    jid = e.pointerId; try { zone.setPointerCapture(jid); } catch (_) { /* bỏ qua */ }
    const r = joy.getBoundingClientRect(), half = r.width / 2, M = 8;
    const inBase = Math.hypot(e.clientX - (r.left + half), e.clientY - (r.top + half)) <= half;
    if (!inBase) { // dời đế cần tới chỗ chạm (giữ trong màn hình)
      const x = clamp(e.clientX, half + M, window.innerWidth - half - M), y = clamp(e.clientY, half + M, window.innerHeight - half - M);
      joy.style.left = (x - half) + 'px'; joy.style.top = (y - half) + 'px'; joy.style.bottom = 'auto';
    }
    const r2 = joy.getBoundingClientRect(); cx = r2.left + r2.width / 2; cy = r2.top + r2.height / 2;
    R = joy.offsetWidth / 2 - 20; // (the stick's reach, measured once per touch)
    Controls.setJoyActive(true); moveJoy(e);
  }
  function releaseJoy() {
    jid = null; input.jx = input.jy = 0; knob.style.transform = '';
    Controls.setJoyActive(false); joy.style.left = joy.style.top = joy.style.bottom = '';
  }
  const endJoy = e => { if (e.pointerId === jid) releaseJoy(); };
  zone.addEventListener('pointerdown', startJoy);
  zone.addEventListener('pointermove', e => { if (e.pointerId === jid) moveJoy(e); });
  zone.addEventListener('pointerup', endJoy);
  zone.addEventListener('pointercancel', endJoy);
  zone.addEventListener('lostpointercapture', endJoy);
  window.addEventListener('blur', releaseJoy);
  // A first finger anywhere (the canvas, a button, the map) means no finger holds the stick any more:
  // iPadOS system gestures swallow the stick finger's pointerup, and the player walked on by itself
  window.addEventListener('pointerdown', e => {
    if (jid !== null && e.pointerType === 'touch' && e.isPrimary && e.pointerId !== jid) releaseJoy();
  }, true);
  document.addEventListener('visibilitychange', () => { if (document.hidden && jid !== null) releaseJoy(); });

   // (the bare home has no character cards)
  /* --- tên người chơi --- */
  /** A name from the pools: the dice button, and a guest's first visit. */
  // Vietnamese pools in Vietnamese; else a name of the page's language (or English) from the same international pool
  // the bots draw from (game-data bots.intlNames): a given name, or a handle like PixelPanda
  const randomName = () => {
    const N = gameData.bots && gameData.bots.intlNames, code = _lang();
    if (code === 'vi' || !N || !N.pools) return pick(NAME_POOLS.female.concat(NAME_POOLS.male, NAME_POOLS.kid));
    const pool = N.pools[code] || N.pools.en;
    const tries = [() => pick(pool.givens[Math.random() < 0.5 ? 'girl' : 'boy']), () => pick(pool.handles), () => pick(N.adjectives) + pick(N.nouns)];
    for (let i = 0; i < 6; i++) { const n = pick(tries)(); if (n && [...n].length <= PLAYER_NAME_MAX) return n; }
    return pick(pool.givens.girl);
  };
  const setGreeting = n => { if (el.greeting) el.greeting.textContent = _t('hud.greeting', { name: shownName(n) }); };

 // metres: past the name tag range only a small dot in the role colour shows, up to here
  new THREE.Vector3();
  const nowSec = () => performance.now() / 1000;
  /** The best treat a snack eaten hungry gives (the hot dog's ×2): what the hungry belly promises. */
  Math.max(1, ...Object.keys(gameData.snacks.items).map(snackMult));
  /** Cho một nhân vật nói: hiện bubble trên đầu trong `secs` giây (mặc định theo độ dài). */
  function say(a, text, secs) {
    const t = String(text || '').replace(/\s+/g, ' ').trim().slice(0, CHAT_MAX);
    if (!a || !t) return;
    a.chat = { text: t, until: nowSec() + (secs || clamp(3.5 + t.length * 0.06, 3.5, 9)) };
  }
  /** A tip over the local player (game/tips.js): the same local bubble as UI.say, marked so tips.js knows it; never sent. */
  function think(a, text, secs) {
    const t = String(text || '').replace(/\s+/g, ' ').trim().slice(0, CHAT_MAX);
    if (!a || !t) return;
    a.chat = { text: t, thought: true, until: nowSec() + (secs || 4.5) };
  }

  const hud = { el, toast, toastOff, flash, pickCharacter, randomName, setGreeting, say, think };
  return Object.assign(hud, homeHud({ el, releaseJoy }));
})();

export { UI, drawAvatar };

