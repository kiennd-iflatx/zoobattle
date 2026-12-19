/**
 * Thú Hoang's HUD (./fight.js drives it), at the edges only, the middle of the screen left free:
 *   - top: a thin health bar with its name, the phase mark, the weak element, my place and the clock; under it, only while it gathers
 *     (the tug of war), a bar: the room's pull in gold against the giant's clock in red, and the callouts (SƠ HỞ!, ×2 ×3 combos, STUN!);
 *   - bottom right: the one ĐÁNH button (./pad.js; the joystick is hidden while the teams brawl);
 *   - after: the end SCENE, not a list: one big result line, three chips (rank medal, coins, egg or the caught beast), the portraits of the
 *     final blow and of the top contributor (kept apart: they are often two different people), one line when it escaped; "Xong" closes it.
 */
import './wild.css';
import gameData from '@shared/game-data';
import { el } from '../../ui/dom.js';
import { t } from '../../i18n.js';
import { pictureUrl } from '../duel/art.js';

export function createHud() {
  const top = el('div', 'wb-top'), name = el('b', 'wb-name'), bar = el('div', 'wb-bar'), fill = el('i'), ghost = el('u');
  const meta = el('div', 'wb-meta'), weak = el('span', 'wb-weak'), clock = el('span', 'wb-clock'), rank = el('span', 'wb-rank');
  bar.append(ghost, fill);
  for (const p of gameData.wildBeast.fight.phases.slice(1)) { const m = el('s'); m.style.left = `${p.at * 100}%`; bar.append(m); }
  meta.append(weak, rank, clock);
  name.dataset.open = t('wild.open');
  top.append(name, bar, meta);

  const gather = el('div', 'wb-gather'), gatherFill = el('i'), gatherTime = el('u'), gatherText = el('b');
  gather.append(gatherFill, gatherTime, gatherText);
  const call = el('div', 'wb-call'), comboEl = el('b', 'wb-combo'), queue = [];
  let showing = false, comboTimer = 0;
  comboEl.hidden = true;
  function next() {
    const q = queue.shift();
    if (!q) { showing = false; return; }
    showing = true;
    const b = el('b', q[1], q[0]);
    b.addEventListener('animationend', () => { b.remove(); next(); });
    call.replaceChildren(b);
  }

  const end = el('div', 'wb-end'), endTitle = el('b', 'wb-end-t'), rewardEl = el('div', 'wb-end-r'), catchEl = el('div', 'wb-end-k'), rankEl = el('small', 'wb-end-n'), done = el('button', 'gp-btn wb-end-ok', t('wild.done'));
  done.type = 'button';
  done.addEventListener('click', () => { end.hidden = true; });
  end.append(endTitle, rewardEl, catchEl, rankEl, done);
  end.hidden = true;
  let rew = {};
  function paintReward() {
    rewardEl.textContent = (rew.coins ? t('wild.endGot', { coins: rew.coins }) : '') + (rew.egg ? t('wild.endEgg', { rank: rew.egg }) : '');
    rewardEl.hidden = !rewardEl.textContent;
  }
  let endTimer = 0;
  let mounted = false, last = { hp: -1, max: 0 }, ghostAt = 0, ghostV = 1;
  function mount() {
    if (mounted) return;
    mounted = true;
    document.body.append(top, gather, call, comboEl, end);
  }
  return {
    mount,
    /** The round's head: { title, hp, max, weak, end (ms left), open, rankText, final } */
    set(o) {
      mount();
      top.hidden = false;
      name.textContent = o.title;
      const k = o.max > 0 ? Math.max(0, o.hp / o.max) : 0;
      fill.style.width = `${k * 100}%`;
      if (o.hp !== last.hp) { if (o.hp < last.hp) ghostAt = performance.now() + 400; else ghostV = k; last = { hp: o.hp, max: o.max }; }
      if (performance.now() > ghostAt && ghostV > k) { ghostV = Math.max(k, ghostV - 0.02); }
      ghost.style.width = `${Math.max(k, ghostV) * 100}%`;
      top.classList.toggle('open', !!o.open);
      top.classList.toggle('final', !!o.final);
      const E = gameData.spirits.elements[o.weak];
      weak.textContent = E ? t('wild.weak', { el: E.name }) : '';
      weak.style.setProperty('--el', E ? E.color : '#fff');
      clock.textContent = o.clock;
      rank.textContent = o.rankText || '';
    },
    /** The tug of war's bar: `pull` 0..1 (the room's taps over what it needs), `time` 1..0 (the giant's clock), or null (no tug). */
    tug(pull, time, text) {
      gather.classList.toggle('on', pull !== null);
      if (pull === null) return;
      gatherFill.style.transform = `scaleX(${Math.max(0, Math.min(1, pull)).toFixed(3)})`;
      gatherTime.style.transform = `scaleX(${Math.max(0, Math.min(1, 1 - time)).toFixed(3)})`;
      if (gatherText.textContent !== text) gatherText.textContent = text;
    },
    /** A callout (tone: '' | 'big' | 'save' | 'warn'): one at a time in its own slot, the next waits its turn (at most two wait). */
    callout(text, tone = '') {
      if (!text) return;
      if (queue.some(q => q[0] === text)) return;
      if (queue.length >= 2) queue.shift();
      queue.push([text, tone]);
      if (!showing) next();
    },
    /** The ONE combo counter: it pops and grows with each link, replaced in place; it fades 0.8 s after the chain ends. null hides it now. */
    combo(text, size = 1) {
      clearTimeout(comboTimer);
      if (!text) { comboEl.hidden = true; return; }
      comboEl.hidden = false; comboEl.classList.remove('out');
      if (comboEl.textContent !== text) { comboEl.textContent = text; comboEl.style.setProperty('--sz', String(Math.min(1.5, 1 + 0.12 * (size - 1)))); comboEl.classList.remove('pop'); void comboEl.offsetWidth; comboEl.classList.add('pop'); }
      comboTimer = setTimeout(() => { comboEl.classList.add('out'); comboTimer = setTimeout(() => { comboEl.hidden = true; }, 300); }, 800);
    },
    /** The end card: o { title, win, rank (my place, 0: none), line? }. Then `reward` (coins, egg) and `catchLine` fill its two lines; nothing else is on it. */
    end(o) {
      mount();
      top.hidden = true;
      rew = {}; paintReward();
      endTitle.textContent = o.title;
      rankEl.textContent = o.rank ? t('wild.rank', { n: o.rank }) : '';
      catchEl.replaceChildren(); catchEl.className = 'wb-end-k';
      if (o.line) { rewardEl.textContent = o.line; rewardEl.hidden = false; }
      end.classList.toggle('win', !!o.win);
      end.hidden = false;
      clearTimeout(endTimer);
      endTimer = setTimeout(() => { end.hidden = true; }, 30000);
    },
    /** What I got: { coins } and / or { egg } (the words of its rarity) on the one line "Nhận: +60K xu · 1 trứng Hiếm". */
    reward(o) { Object.assign(rew, o); paintReward(); },
    /** The catch line (the same words as the catch moment) with the beast's picture; tone 'gold' | 'dim'. */
    catchLine(text, species, tone) {
      const pic = el('i', 'wb-pic');
      if (species) pic.style.backgroundImage = `url(${pictureUrl(species)})`;
      catchEl.replaceChildren(pic, el('b', '', text)); catchEl.className = `wb-end-k ${tone || ''}`;
    },
    /** The card shrinks to its title while the catch scene plays (the scene stays in view). */
    compact(on) { end.classList.toggle('compact', !!on); },
    hideTop() { top.hidden = true; gather.classList.remove('on'); },
    unmount() { mounted = false; top.remove(); gather.remove(); call.remove(); comboEl.remove(); end.remove(); end.hidden = true; },
  };
}
