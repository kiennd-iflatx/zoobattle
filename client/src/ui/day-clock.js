/**
 * Day clock — a small round dial at the head of the place card (zone 1, top left): the game day as four
 * coloured sectors (sized by how long each phase lasts, from the top, clockwise), a pixel icon in each,
 * and a hand at the current time. The phase and the weather are said in words on the card's small line
 * ("Chiều · Nắng · 12 người", ui/place-bar.js through onSky). Tapping the dial shows the time left to
 * the next phase in its bubble (also its tooltip and label).
 */
import { PHASES } from '@shared/world-clock';
import { pixelIcon } from './icons.js';
import './screen.js';
import { t } from '../i18n.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const SECTOR = { morning: '#fff1b8', afternoon: '#ffd57e', evening: '#ffad7a', night: '#46548f' };
const PHASE_ICON = { morning: 'dawn', afternoon: 'sun', evening: 'dusk', night: 'moon' };
const weatherName = w => t('hud.dcWeather_' + w);
// The card's small line: short words, so "Chạng vạng · Tuyết · 100 người" still fits a phone
const PHASE_IDS = ['morning', 'afternoon', 'evening', 'night'];
const phaseShort = id => (PHASE_IDS.includes(id) ? t('hud.dcPhase_' + id) : '');
const weatherShort = w => (w === 'rain' || w === 'snow' ? t('hud.dcWeatherShort_' + w) : '');
const skyListeners = [];
let sky = '';
const R = 42;      // sectors
const ICON_R = 26; // where the icons sit
const ICON = 17;   // icon size, in dial units (the dial is 100)

const svgEl = (tag, attrs) => {
  const e = document.createElementNS(SVG_NS, tag);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  return e;
};
const pointAt = (f, r) => { const a = f * 2 * Math.PI; return [r * Math.sin(a), -r * Math.cos(a)]; };

let ui = null;
function build() {
  const root = document.getElementById('dayClock');
  if (!root) return null;
  const svg = svgEl('svg', { viewBox: '-50 -50 100 100', 'aria-hidden': 'true' });
  svg.append(svgEl('circle', { r: 48, fill: '#fff8e7' }));
  for (const p of PHASES) {
    const [x1, y1] = pointAt(p.start, R), [x2, y2] = pointAt(p.end, R);
    const big = p.end - p.start > 0.5 ? 1 : 0;
    svg.append(svgEl('path', { d: `M0 0 L${x1.toFixed(2)} ${y1.toFixed(2)} A${R} ${R} 0 ${big} 1 ${x2.toFixed(2)} ${y2.toFixed(2)} Z`, fill: SECTOR[p.id], class: 'dc-sector', 'data-phase': p.id }));
  }
  for (const p of PHASES) { // dividers between phases
    const [x, y] = pointAt(p.start, R);
    svg.append(svgEl('line', { x1: 0, y1: 0, x2: x.toFixed(2), y2: y.toFixed(2), stroke: '#4a3320', 'stroke-width': 1.6 }));
  }
  svg.append(svgEl('circle', { r: R, fill: 'none', stroke: '#4a3320', 'stroke-width': 2 }));
  for (const p of PHASES) {
    const icon = pixelIcon(PHASE_ICON[p.id]);
    if (!icon) continue;
    const [x, y] = pointAt((p.start + p.end) / 2, ICON_R);
    icon.removeAttribute('class');
    for (const [k, v] of Object.entries({ x: (x - ICON / 2).toFixed(2), y: (y - ICON / 2).toFixed(2), width: ICON, height: ICON })) icon.setAttribute(k, v);
    svg.append(icon);
  }
  const hand = svgEl('g', { class: 'dc-hand' });
  hand.append(svgEl('path', { d: 'M-4.2 5 L-3.4 -28 L0 -37 L3.4 -28 L4.2 5 Z', fill: '#d8483c', stroke: '#4a3320', 'stroke-width': 2, 'stroke-linejoin': 'round' }));
  svg.append(hand, svgEl('circle', { r: 5.5, fill: '#ffd23f', stroke: '#4a3320', 'stroke-width': 2 }));

  const name = document.createElement('span');
  name.className = 'dc-name';
  const wx = document.createElement('span');
  wx.className = 'dc-wx';
  wx.hidden = true;
  const tip = document.createElement('span');
  tip.className = 'dc-tip';
  tip.setAttribute('role', 'status');
  root.replaceChildren(svg, name, wx, tip);

  let tipTimer = 0;
  root.addEventListener('click', () => {
    root.classList.add('tip');
    clearTimeout(tipTimer);
    tipTimer = setTimeout(() => root.classList.remove('tip'), 3500);
  });
  return { root, hand, name, wx, tip, phase: -1, weather: null, at: -1, text: '' };
}

/**
 * Per frame, in the game only.
 * @param {{ t: number, phaseIndex: number, msToNextPhase: number }} tod timeOfDay()
 * @param {'clear'|'rain'|'snow'} weather
 */
export function renderDayClock(tod, weather) {
  if (!ui && !(ui = build())) return;
  const ph = PHASES[tod.phaseIndex], next = PHASES[(tod.phaseIndex + 1) % PHASES.length];
  if (ui.phase !== tod.phaseIndex) {
    ui.phase = tod.phaseIndex;
    ui.name.textContent = ph.name;
    ui.root.dataset.phase = ph.id;
  }
  // Clear weather is "Nắng" by day and says nothing after dusk (the line stays short: "Đêm · 12 người")
  const wxWord = weatherShort(weather) || (ph.id === 'evening' || ph.id === 'night' ? '' : t('hud.dcSunny'));
  const skyNow = [phaseShort(ph.id) || ph.name, wxWord].filter(Boolean).join(' · ');
  if (skyNow !== sky) { sky = skyNow; for (const f of skyListeners) f(sky); }
  if (ui.weather !== weather) {
    ui.weather = weather;
    const icon = weather !== 'clear' && pixelIcon(weather);
    ui.wx.replaceChildren(...(icon ? [icon] : []));
    ui.wx.hidden = !icon;
  }
  const at = Math.round(tod.t * 720) / 720; // turn the hand in half-degree steps, not every frame
  if (at !== ui.at) {
    ui.at = at;
    ui.hand.setAttribute('transform', `rotate(${(at * 360).toFixed(1)})`);
  }
  const min = Math.ceil(tod.msToNextPhase / 60000);
  const text = `${ph.name}${weather !== 'clear' ? ' · ' + weatherName(weather) : ''} · ${t('hud.dcNext', { min, next: next.name.toLowerCase() })}`;
  if (text !== ui.text) {
    ui.text = text;
    if (!ui.saying) ui.tip.textContent = text;
    ui.root.title = `${text}\n${t('hud.dcDay')}`;
    ui.root.setAttribute('aria-label', t('hud.dcAria', { text }));
  }
}
