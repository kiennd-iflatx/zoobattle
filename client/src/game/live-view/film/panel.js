/**
 * The film look's controls (dev only: the labs film-lab and director-lab; never on a player's screen, so the words are
 * the labs' inline Vietnamese): each effect on/off, the bars' shape, an hour slider (or the game clock), the shot type,
 * and a line with the last frame's cost. `mountFilmPanel(container, film, { measure })` builds it into any element and
 * returns { update(), dispose() }; it refreshes itself twice a second through a frame hook (a page that runs
 * runFrameHooks; others call update()). `measure()` (optional) gives { ms, calls } of the page's frame to print;
 * `onHour(h | null)` (optional) hears the hour slider (a lab pins the game's own light to it: ambience holdLook).
 */
import { onFrame } from '../../frame-hooks.js';
import { EFFECTS, ASPECTS, SHOTS } from './rules.js';

const NAMES = { bars: 'Dải đen', grade: 'Màu theo giờ', vignette: 'Tối góc', haze: 'Sương', glow: 'Đèn toả sáng', grain: 'Hạt phim', blur: 'Nhoè hậu cảnh' };
const CSS = `
.film-panel { font: 800 12px/1.35 Nunito, system-ui, sans-serif; }
.film-panel h4 { margin: 8px 0 4px; font-size: 12px; font-weight: 900; }
.film-panel .fp-row { display: flex; flex-wrap: wrap; gap: 4px; align-items: center; }
.film-panel button { font: 800 12px/1 Nunito, system-ui, sans-serif; color: #33261a; background: #f3e8cc; border: 2px solid #4a3320;
  border-radius: 7px; padding: 5px 7px; cursor: pointer; min-height: 28px; }
.film-panel button.on { background: #ffd23f; }
.film-panel input[type=range] { flex: 1; min-width: 120px; }
.film-panel .fp-stat { margin-top: 6px; font-size: 11px; white-space: pre-line; }
`;
let styled = false;

const hh = h => { const m = Math.round((((h % 24) + 24) % 24) * 60); return `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };

export function mountFilmPanel(container, film, { measure = null, onHour = null } = {}) {
  if (!styled && typeof document !== 'undefined') { styled = true; const s = document.createElement('style'); s.textContent = CSS; document.head.append(s); }
  const root = document.createElement('div');
  root.className = 'film-panel';
  const btn = (text, data) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = text; Object.assign(b.dataset, data); return b; };
  const row = (title, items) => {
    const h = document.createElement('h4'); h.textContent = title;
    const r = document.createElement('div'); r.className = 'fp-row'; r.append(...items);
    root.append(h, r);
    return r;
  };
  row('Chất phim', [btn('Bật cả', { all: '1' }), btn('Tắt cả', { all: '0' }), ...EFFECTS.map(e => btn(NAMES[e] || e, { fx: e }))]);
  row('Tỉ lệ khung', ASPECTS.map(a => btn(a ? `${a}:1` : 'không dải', { aspect: String(a) })));
  const slider = document.createElement('input');
  Object.assign(slider, { type: 'range', min: '0', max: '24', step: '0.25' });
  const hourText = document.createElement('span');
  row('Giờ trong game', [slider, hourText, btn('Theo đồng hồ game', { clock: '1' })]);
  row('Cỡ cảnh (đạo diễn)', SHOTS.map(s => btn(s, { shot: s })));
  const stat = document.createElement('div'); stat.className = 'fp-stat';
  root.append(stat);
  container.append(root);

  function update() {
    root.querySelectorAll('[data-fx]').forEach(b => b.classList.toggle('on', film.enabled && film.get(b.dataset.fx)));
    root.querySelectorAll('[data-aspect]').forEach(b => b.classList.toggle('on', +b.dataset.aspect === film.get('aspect')));
    root.querySelectorAll('[data-shot]').forEach(b => b.classList.toggle('on', b.dataset.shot === film.shot));
    root.querySelector('[data-clock]').classList.toggle('on', film.following);
    root.querySelector('[data-all="0"]').classList.toggle('on', !film.enabled);
    const h = film.hour;
    if (document.activeElement !== slider) slider.value = String(h);
    hourText.textContent = hh(h);
    const s = film.stats(), m = measure ? measure() : null;
    stat.textContent = `${s.backend} · ${s.mode} · ${s.passes} lượt hậu kỳ · ${s.postMs.toFixed(2)} ms CPU hậu kỳ`
      + `\nvùng vẽ ${s.band ? `${s.band.w}×${s.band.h}` : '–'} · đèn ${s.glow.toFixed(2)} · nhoè ${s.blur}`
      + (m ? `\nkhung: ${m.ms.toFixed(2)} ms · ${m.calls} lệnh vẽ` : '');
  }
  root.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    const d = b.dataset;
    if (d.all) { film.setEnabled(d.all === '1'); if (d.all === '1') for (const fx of EFFECTS) film.set(fx, true); }
    else if (d.fx) { film.setEnabled(true); film.set(d.fx, !film.get(d.fx)); }
    else if (d.aspect) film.set('aspect', +d.aspect);
    else if (d.shot) film.setShot(d.shot);
    else if (d.clock) { film.setHour(null); if (onHour) onHour(null); }
    update();
  });
  slider.addEventListener('input', () => { film.setHour(+slider.value); if (onHour) onHour(+slider.value); update(); });
  let acc = 0;
  const stop = onFrame('live.film.panel', dt => { acc += dt; if (acc >= 0.5) { acc = 0; update(); } });
  update();
  return { root, update, dispose() { stop(); root.remove(); } };
}
