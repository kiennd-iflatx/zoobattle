/**
 * System panel — the ⚙️ button at the end of the system bar opens it. Same frame as the Hub
 * (tab-panel.js): tabs Cài đặt (settings-panel.js) and Hướng dẫn (help-panel.js), which hand
 * their panes over with makePanel({ tab: { host: SystemPanel } }). The footer holds what used
 * to sit in the ⋯ drop-down: Toàn màn hình
 * (touch screens only, wired in game/app.js) and Về menu (#menu: app.js returns to the menu,
 * mp-integration.js leaves the room).
 */
import { el } from './dom.js';
import { setIcon } from './icons.js';
import { HudBar } from './hud-registry.js';
import { makeTabbedPanel } from './tab-panel.js';
import { t } from '../i18n.js';

const head = el('header', 'hub-head');
const title = el('b', 'hub-title', t('settings.systemTitle'));
const closeBtn = el('button', 'gp-close', '✕');
closeBtn.type = 'button';
closeBtn.setAttribute('aria-label', t('settings.close'));
head.append(title, closeBtn);

export const SystemPanel = makeTabbedPanel({ cls: 'sysPanel', label: t('settings.systemTitle'), head });
closeBtn.addEventListener('click', () => SystemPanel.close());

/* ── Footer ──────────────────────────────────────────────────── */
function footButton(id, icon, text, cls) {
  const b = el('button', cls);
  b.type = 'button';
  b.id = id;
  setIcon(b, icon, text);
  return b;
}
const foot = el('footer', 'hub-foot');
// The portal build has no start menu to go back to: no "Về menu" there (the driver is installed before this module loads)
const menuBtn = null; // no start menu in any build (the home-only start): nothing to go back to; the wiring below is dead until a menu returns
// Phones: 🎮 Trò chơi waits here too (a button of its own over the thumb's corner stood alone mid-screen): it presses the bar's own
// button, which ui/games-card.js defines; styles/hud/system-bar.css shows it on phone-sized screens while that button is there
const gamesBtn = footButton('gamesFootBtn', '🎮', t('games.title'), 'gp-btn ghost sp-phone');
gamesBtn.addEventListener('click', () => { const b = HudBar.get('games'); if (b) b.el.click(); SystemPanel.close(); });
foot.append(gamesBtn);
if (menuBtn) foot.append(menuBtn);

// The build's tag (portal builds: scripts/package-crazygames.sh), so an uploaded zip can be matched to what runs
if (import.meta.env.VITE_BUILD_TAG) SystemPanel.root.append(el('small', 'gp-meta sys-build', `build ${import.meta.env.VITE_BUILD_TAG}`));
// "Về menu" leaves the game: the first tap only asks (it sits beside "Toàn màn hình"), a second within 3 s
// goes. A capture listener on the button itself runs before the ones that leave (mp-integration.js, app.js)
if (menuBtn) wireMenuBtn();
function wireMenuBtn() {
  let menuArmed = 0;
  function disarmMenu() { clearTimeout(menuArmed); menuArmed = 0; menuBtn.classList.remove('armed'); setIcon(menuBtn, '🏠', t('settings.menuBack')); }
  menuBtn.addEventListener('click', (e) => {
    if (menuArmed) { disarmMenu(); return; } // the second tap: on to the listeners that leave
    e.stopImmediatePropagation();
    menuBtn.classList.add('armed');
    setIcon(menuBtn, '🏠', t('settings.menuAgain'));
    menuArmed = setTimeout(disarmMenu, 3000);
  }, true);
  // Leaving the game closes it anyway (hud.js showScreen); this also covers a click that does not leave
  menuBtn.addEventListener('click', () => SystemPanel.close());
}

/* ── The ⚙️ button, last in the system bar ───────────────────── */
const sysBtn = HudBar.define({ id: 'system', order: 90, icon: '⚙️', label: t('settings.systemTitle'), onClick: () => SystemPanel.toggle() });
sysBtn.el.id = 'systemBtn';
setIcon(sysBtn.el, '⚙️');
