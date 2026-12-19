/**
 * The live view's screen (a chunk: game/live-view/plugin.js loads it only on the live page). body.live-on turns the page
 * into one 16:9 stage (ui-packs/v1/features/live.css): the game on the left, the side column on the right (the chat
 * list, the "<name> is…" activity card, the now-playing line), a LIVE badge over the game; every other part of the page
 * (HUD, buttons, joystick, quest line, notices) is hidden. The game's canvas follows #stage's box (engine.js resize).
 * window.__live, for the brain later: setActivity(text), setMusic(text), pushChat({ name, text }) (newest at the
 * bottom, CHAT_MAX kept), clearChat(). Texts set through it are shown as given (textContent, never HTML).
 */
import { el } from '../../ui2/dom.js';
import { loadFeature } from '../../ui-packs/loader.js';
import { pixelIcon } from '../../ui/icons.js';
import { t, shownName } from '../../i18n.js';
import { app } from '../player.js';
import { addChat } from './rules.js';
import { startCamera } from './camera.js';
import { startBody } from './body.js';

/** Build the stage and start the camera (and the placeholder body unless `body` is false). @returns {{ joined(home), api }} */
export function startLive({ body = true } = {}) {
  loadFeature('live').catch(() => {});
  const shell = el('div', 'lv-shell');
  const badge = el('div', 'lv-badge', t('live.badge'));
  const side = el('aside', 'lv-side');
  side.setAttribute('aria-live', 'polite');

  const doingBox = el('section', 'lv-box lv-doing');
  const doingTitle = el('h3', 'lv-title');
  const doingText = el('p', 'lv-doing-text', t('live.idle'));
  doingBox.append(doingTitle, doingText);

  const chatBox = el('section', 'lv-box lv-chatbox');
  const chatList = el('ol', 'lv-chat');
  const chatEmpty = el('p', 'lv-chat-empty', t('live.chatEmpty'));
  chatBox.append(el('h3', 'lv-title', t('live.chat')), chatEmpty, chatList);

  const music = el('p', 'lv-music');
  const note = pixelIcon('music');
  const musicText = el('span', 'lv-music-text', t('live.musicNone'));
  if (note) { note.classList.add('lv-music-note'); music.append(note); }
  music.append(musicText);

  side.append(doingBox, chatBox, music);
  shell.append(badge, side);
  document.body.append(shell);
  document.body.classList.add('live-on');
  // The side column and the badge are laid out for a 1920 px stage and scaled to the real one (one picture on any screen)
  const fit = () => document.body.style.setProperty('--lv-k', String(Math.max(0.1, Math.min(window.innerWidth, window.innerHeight * 16 / 9) / 1920)));
  window.addEventListener('resize', fit);
  fit();
  const resized = () => window.dispatchEvent(new Event('resize')); // (#stage changed its box: the renderer and the camera follow)
  resized();
  setTimeout(resized, 300); // (the feature sheet may land a moment later)

  const nameNow = () => shownName(app.playerName || '') || 'Nana';
  let shownTitle = '';
  const title = () => { const s = t('live.doing', { name: nameNow() }); if (s !== shownTitle) { shownTitle = s; doingTitle.textContent = s; } };
  title();

  let chat = [];
  const rows = new Map();
  function drawChat() {
    const seen = new Set();
    for (const c of chat) {
      seen.add(c.id);
      if (rows.has(c.id)) continue;
      const li = el('li');
      if (c.name) li.append(el('b', null, c.name));
      li.append(document.createTextNode(c.text));
      rows.set(c.id, li);
      chatList.append(li);
    }
    for (const [id, li] of rows) if (!seen.has(id)) { li.remove(); rows.delete(id); }
    chatEmpty.hidden = chat.length > 0;
  }

  const api = {
    setActivity(text) { title(); doingText.textContent = String(text == null ? '' : text).slice(0, 200) || t('live.idle'); },
    setMusic(text) { const s = String(text == null ? '' : text).trim().slice(0, 120); musicText.textContent = s ? t('live.music', { song: s }) : t('live.musicNone'); },
    pushChat(line) { const next = addChat(chat, line); if (next === chat) return false; chat = next; drawChat(); return true; },
    clearChat() { chat = []; drawChat(); },
  };
  window.__live = api;

  startCamera();
  let home = false;
  if (body) startBody({ say: api.setActivity, home: () => home });
  return { api, joined(own) { home = !!own; title(); } };
}
