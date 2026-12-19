/**
 * The battle's screen (DOM over the canvas): the paint % big with its bar and two stars and the clock, top middle; the
 * three waves at the bottom (one beast's picture + how many are left, the wave being dropped lit up); a one-line hint;
 * the middle of the screen stays clear. The ending: THẮNG! (or HẾT GIỜ) with the stars, and a button to play again.
 */
import './battle.css';
import { assetUrl } from '../ui/asset-url.js';
import { MATCH } from './config.js';

export function createHud(el, { waves, onAgain }) {
  el.innerHTML = `
    <div class="bt-top">
      <div class="bt-paint">
        <div class="bt-pct"><span class="bt-pct-n">0</span><small>%</small></div>
        <div class="bt-bar"><i></i>${MATCH.stars.map(s => `<b class="bt-star" style="left:${s}%"><span>★</span></b>`).join('')}</div>
      </div>
      <div class="bt-clock">1:30</div>
    </div>
    <div class="bt-hint">Chạm, giữ hoặc kéo ngoài vòng gác để thả quân</div>
    <div class="bt-waves">${waves.map((w, i) => `
      <div class="bt-wave" data-i="${i}">
        <div class="bt-pic" style="background-image:url('${assetUrl(`duel/${w.pic}.webp`)}')"></div>
        <div class="bt-left">×<span>${w.count}</span></div>
        <div class="bt-label">Đợt ${i + 1}</div>
      </div>`).join('')}
    </div>
    <div class="bt-banner" hidden><div class="bt-big"></div><div class="bt-stars"></div><div class="bt-sub"></div><button type="button" class="bt-again">Đánh lại</button></div>
    <div class="bt-flash"></div>`;
  const $ = s => el.querySelector(s);
  const pctN = $('.bt-pct-n'), bar = $('.bt-bar i'), clock = $('.bt-clock'), hint = $('.bt-hint');
  const waveEls = [...el.querySelectorAll('.bt-wave')];
  const stars = [...el.querySelectorAll('.bt-star')];
  $('.bt-again').addEventListener('click', () => onAgain());
  let shown = -1, lastSec = -1;
  return {
    paint(p) {
      const v = p >= 0.999 ? 100 : Math.floor(p * 100);
      if (v !== shown) {
        if (v > shown && shown >= 0) { pctN.parentElement.classList.remove('bump'); void pctN.offsetWidth; pctN.parentElement.classList.add('bump'); }
        shown = v; pctN.textContent = v; bar.style.width = `${v}%`;
      }
    },
    star(i) { stars[i] && stars[i].classList.add('on'); },
    clock(sec) {
      const s = Math.max(0, Math.ceil(sec));
      if (s === lastSec) return;
      lastSec = s;
      clock.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
      clock.classList.toggle('hurry', s <= 15);
    },
    waves(list, active) {
      list.forEach((w, i) => {
        const e = waveEls[i];
        e.querySelector('.bt-left span').textContent = w.left;
        e.classList.toggle('on', i === active);
        e.classList.toggle('done', w.left === 0);
      });
    },
    hint(on, text) { if (text) hint.textContent = text; hint.classList.toggle('off', !on); },
    flash() { const f = $('.bt-flash'); f.classList.remove('go'); void f.offsetWidth; f.classList.add('go'); },
    end(win, nStars, sub) {
      const b = $('.bt-banner');
      b.hidden = false; b.classList.toggle('win', win);
      $('.bt-big').textContent = win ? 'THẮNG!' : 'HẾT GIỜ';
      $('.bt-stars').innerHTML = MATCH.stars.map((_, i) => `<span class="${i < nStars ? 'on' : ''}" style="animation-delay:${0.35 + i * 0.25}s">★</span>`).join('');
      $('.bt-sub').textContent = sub;
    },
    reset() { $('.bt-banner').hidden = true; stars.forEach(s => s.classList.remove('on')); shown = -1; lastSec = -1; this.paint(0); this.hint(true, 'Chạm, giữ hoặc kéo ngoài vòng gác để thả quân'); },
  };
}
