/**
 * Settings tab of the system panel (system-panel.js): graphics, chase view, volumes,
 * who may challenge, language. Every control writes straight to Settings.
 * The screen itself is the pure view in settings-view.js; this file is the glue: it feeds the view
 * the current settings, turns its callbacks into Settings writes, and fits it into the system panel.
 */
import { Settings } from '../game/settings.js';
import { Sound } from '../audio/sound.js';
import { makePanel } from './panel-shell.js';
import { SystemPanel } from './system-panel.js';
import { confirmDialog } from './dom.js';
import { app } from '../game/player.js';
import { t, languages } from '../i18n.js';
import { Portal } from '../portal/index.js';
import { iconUrl } from '../ui-packs/loader.js';
import { createSettingsView } from './settings-view.js';
import { nextFrame } from '../game/frame-hooks.js';

const host = makePanel(t('settings.tab'), {
  cls: 'settingsPanel', render() {},
  tab: { id: 'settings', icon: '⚙️', order: 10, host: SystemPanel },
  onOpen() { nextFrame(fitOpen, 'sync'); },
});

const offs = [];
function watch(fn) { offs.push(Settings.on(fn)); }

// the designed volume icons (pack v1) by the slot names the view asks for
const VOLUME_ICON = { bell: 'speaker', music: 'note', bolt: 'wand', wave: 'ambient' };
function packIcon(name) {
  const img = document.createElement('img');
  img.className = 'pix';
  img.alt = '';
  img.src = iconUrl(VOLUME_ICON[name] || name);
  return img;
}

function data() {
  return {
    lang: Settings.get('lang'),
    languages: languages(),
    quality: Settings.get('quality'),
    cutScene: Settings.get('cutScene'),
    hideOthersBeasts: !!Settings.get('hideOthersBeasts'),
    noChallenges: !!Settings.get('noChallenges'),
    muted: !!Settings.get('muted'),
    master: Settings.get('master'),
    music: Settings.get('music'),
    sfx: Settings.get('sfx'),
    ambient: Settings.get('ambient'),
  };
}

function askLanguage(value) {
  const picked = languages().find((l) => l.code === value);
  const name = value === 'auto' ? t('settings.langAuto') : (picked ? picked.name : value);
  confirmDialog({
    title: t('settings.language'),
    message: t('settings.langAsk', { name }),
    okText: t('settings.langYes'),
    cancelText: t('settings.langNo'),
    onConfirm: () => { Settings.set('lang', value); location.reload(); },
  });
}

let view = createSettingsView({
  t,
  icon: packIcon,
  onClose: () => SystemPanel.close(),
  onSetting: (key, value) => Settings.set(key, value),
  onVolume: (key, value) => Settings.set(key, value),
  onVolumeEnd: (key) => Sound.play(key === 'music' ? 'notify' : 'pop'),
  onLanguage: askLanguage,
  onFpv: () => { SystemPanel.close(); if (app.setFpv) app.setFpv(true); },
  // the web build: a way to the start card (sign up, log in, log out); the portal build has no accounts of its own
  onAccount: Portal.active() ? undefined : () => location.assign('/?menu'),
});
view.update(data());
watch(() => { if (view) view.update(data()); });

/** The old system shell is unlayered, so the slot that holds this panel is set inline. */
function fitShell() {
  const root = SystemPanel.root;
  root.style.boxSizing = 'border-box';
  root.style.position = 'fixed';
  root.style.width = 'auto';
  root.style.height = 'auto';
  root.style.maxWidth = 'none';
  root.style.maxHeight = 'none';
  root.style.transform = 'none';
  root.style.margin = '0';
  root.style.border = '0';
  root.style.boxShadow = 'none';
  root.style.background = 'transparent';
  root.style.overflow = 'visible';
  root.style.display = 'block';
  root.style.padding = '0';
  root.style.top = 'calc(var(--ui-margin) + var(--ui-safe-top))';
  root.style.right = 'calc(var(--ui-margin) + var(--ui-safe-right))';
  root.style.bottom = 'calc(var(--ui-margin) + var(--ui-safe-bottom))';
  root.style.left = 'calc(var(--ui-margin) + var(--ui-safe-left))';
  root.style.pointerEvents = 'none';
  const shell = SystemPanel.root;
  const hubBody = shell.querySelector(':scope > .hub-body');
  for (const n of [hubBody, host.root, host.body]) {
    if (!n) continue;
    n.style.boxSizing = 'border-box';
    n.style.height = '100%';
    n.style.minHeight = '0';
    n.style.margin = '0';
    n.style.padding = '0';
    n.style.border = '0';
    n.style.background = 'transparent';
    n.style.boxShadow = 'none';
    n.style.overflow = 'visible';
    n.style.pointerEvents = 'none';
    n.style.display = 'block';
  }
  // a full panel with a height cap (landscape, big screens) sits in the middle of the slot
  host.body.style.display = 'flex';
  host.body.style.flexDirection = 'column';
  host.body.style.justifyContent = 'center';
  for (const sel of [':scope > .hub-head', ':scope > .hub-tabs', ':scope > .hub-fold', ':scope > .hub-subtabs', ':scope > .hub-foot']) {
    const n = shell.querySelector(sel);
    if (n) n.hidden = true;
  }
}

function fitOpen() {
  if (!SystemPanel.isOpen || !view) return;
  fitShell();
}

host.body.append(view.el);
fitShell();

function applyBodyClasses() {
  document.body.classList.toggle('colorblind', !!Settings.get('colorblind'));
  document.body.classList.toggle('reduce-motion', !!Settings.get('reduceMotion'));
}
applyBodyClasses();
watch((k) => { if (k === 'colorblind' || k === 'reduceMotion') applyBodyClasses(); });

function onResize() { if (SystemPanel.isOpen) fitOpen(); }
window.addEventListener('resize', onResize);

function release() {
  while (offs.length) {
    const off = offs.pop();
    if (off) off();
  }
  window.removeEventListener('resize', onResize);
  if (view && view.destroy) view.destroy();
  view = null;
}
host.release = release;
