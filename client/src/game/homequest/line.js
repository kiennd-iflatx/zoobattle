/**
 * The one quest line, under the level and coin chip: what can be claimed, else the thing to do now. A tap claims it or takes
 * her there (./go.js); the end of the pill opens the panel. It shows by itself, nothing else ever does.
 */
import { HudBar } from '../../ui/hud-registry.js';
import { leaveX } from '../../ui/game-hud.js';
import { formatBig } from '../../ui/big-number.js';
import { rewardPop } from '../../ui/sfx-text.js';
import { Sound } from '../../audio/sound.js';
import { UI } from '../../ui/hud.js';
import gameData from '@shared/game-data';
import { app } from '../player.js';
import { t } from '../../i18n.js';
import { Profile } from '../profile-state.js';
import * as Hooks from '../feature-hooks.js';
import { giftText, giftIcon } from './gifts.js';
import { Quest, inZoo } from './state.js';
import { Lobby, clockOf } from './lobby.js';
import { go, pulse } from './go.js';
import { AutoWalk } from '../auto-walk.js';
import { firstDoable } from './pick.js';
import { initPanel, togglePanel, closePanel } from './panel.js';

const HOME_BTN = '[data-ui="hud-btn-home"]'; // (Về nhà, in the HUD row, only in Sở Thú)

export function initLine() {
  /* The line itself is the HUD view's (ui/hud-view.js, fed through HudBar.setQuest); this keeps what the old line did: which row it shows, what a tap does. */
  const mainBtn = () => document.querySelector('[data-ui="hud-quest-tap"]'); // (where a claim's coins fly from)
  let lobbyKey = '', ticker = 0, dropped = false, leaveNode = null;
  initPanel();
  let key = '';

  function closeDrop() { if (dropped) { dropped = false; key = ''; } }

  /**
   * The line's row: the pick; in Sở Thú with only waiting tasks left, the next thing she can do at home ("Về nhà: ..." and the home button
   * pulses), else just the small quest icon that opens the list (where each waiting task says when). Never a waiting task on the line.
   */
  function pick() {
    const row = Quest.now();
    if (row && row.what === 'lobby') return row;
    if (row || !inZoo() || !Quest.zoo().some(r => r.wait)) return row;
    const next = firstDoable(Quest.tasks()) || firstDoable(Quest.smart());
    return { what: 'wait', icon: next ? next.icon : 'star', text: next ? t('homequest.homeLine', { task: next.text }) : '', two: !!next, run: () => pulse(HOME_BTN) };
  }
  function tap() {
    const row = pick();
    if (row && row.what === 'lobby') { // the details of the wait, a compact drop-down under the line (closed until asked)
      Sound.play('click');
      closePanel();
      dropped = !dropped;
      key = '';
      draw();
      return;
    }
    if (!row) { togglePanel(); return; }
    if (row.done) { Sound.play('click'); Quest.claim(row, mainBtn()); return; }
    if (row.what === 'wait') { Sound.play('click'); if (row.text) pulse(HOME_BTN); else togglePanel(); return; }
    if (row.run) { closePanel(); Sound.play('click'); row.run(); return; } // (a plug-in's row of the moment)
    closePanel();
    Sound.play('click');
    go(row);
  }
  const callbacks = {
    onTap: tap,
    onPanel: () => togglePanel(),
    onStart: () => { const sp = Lobby.spec; if (sp && sp.start) sp.start(); },
    onChip: () => { Sound.play('click'); closeDrop(); Lobby.togglePeek(); },
  };
  function draw() {
    const sh = Quest.shown(), row = Quest.state || sh.main ? pick() : null, lobby = !!(row && row.what === 'lobby') || !!sh.chip && sh.chip.what === 'lobby';
    const hidden = (!Quest.state && !(row && row.what === 'lobby')) || (inZoo() && !row); // (in Sở Thú with nothing of its own to do: no line)
    if (hidden) { key = ''; if (ticker) { clearInterval(ticker); ticker = 0; } closePanel(); closeDrop(); HudBar.setQuest(null); return; }
    const spec = Lobby.spec, now = row && row.what === 'lobby';
    if (!lobby) { closeDrop(); leaveNode = null; lobbyKey = ''; }
    else if (spec && lobbyKey !== `${spec.id}|${!!spec.organizer}`) { // a new wait: its ✕ (the details node is the spec's own)
      lobbyKey = `${spec.id}|${!!spec.organizer}`;
      leaveNode = leaveX(spec.leaveAsk, () => spec.leave(), spec.leaveAria);
    }
    if (lobby && !ticker) ticker = setInterval(draw, 500); else if (!lobby && ticker) { clearInterval(ticker); ticker = 0; }
    if (!now) closeDrop();
    const oth = sh.chip; // (the chip: the other row, or the lobby while I peek at the other)
    const chipText = oth ? (oth.what === 'lobby' ? oth.chip : clockOf(oth.text)) : '';
    const tabs = Quest.tabs().length > 0;
    const text = !row ? t('homequest.allDone') : row.done ? (row.box ? t('homequest.openBox') : row.gifts && row.gifts.length ? t('homequest.claimLineGift', { coins: formatBig(row.coins), gift: giftText(row.gifts) }) : t('homequest.claimLine', { coins: formatBig(row.coins) })) : row.need > 1 ? `${row.text}${row.sep || ' '}${row.n}/${row.need}` : row.text;
    const ico = !row ? 'check' : row.done ? 'gift' : row.icon, k = `${ico}|${text}|${!!(row && row.done)}|${tabs}|${Quest.ready().length}|${!!(row && row.two)}|${now}|${now ? Math.round(row.frac * 50) + row.canStart : ''}|${oth ? oth.icon + chipText + oth.what : ''}|${dropped}|${lobbyKey}`;
    if (k === key) return;
    key = k;
    const kind = now ? 'lobby' : !row ? 'done' : row.done ? 'claim' : row.what === 'wait' ? 'wait' : row.what === 'live' ? 'live' : 'task';
    HudBar.setQuest({
      kind, icon: ico, text,
      two: !!(row && row.two && !row.done), // (a locked trick: its name, how it is earned and how far, never cut)
      iconOnly: !!(row && row.what === 'wait' && !row.text), // (only waiting tasks and nothing else to do: just the icon and the chevron)
      chevron: tabs, dot: Quest.ready().length > 0,
      frac: now ? Math.max(0, Math.min(1, row.frac)) : null,
      lobby: now && spec ? { canStart: !!row.canStart, leave: leaveNode, details: spec.details, dropped } : null,
      chip: oth ? { icon: oth.icon, text: chipText, title: oth.what === 'lobby' ? t('homequest.chipLobby') : t('homequest.chipOther') } : null,
      ...callbacks,
    });
  }
  // home ⇄ Sở Thú: the same line, the place's own tasks
  new MutationObserver(() => { const z = inZoo(); if (z !== wasZoo) { wasZoo = z; key = ''; closePanel(); draw(); } }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  let wasZoo = inZoo();
  // what the smart rows read changes without a state of the quests: the pen's look, the purse, the minutes of an egg
  Lobby.on(() => { key = ''; draw(); });
  Hooks.on('pen.cueChanged', () => draw());
  Profile.on(() => draw());
  setInterval(() => { if (!document.hidden && Quest.state) draw(); }, 20000);
  Quest.on((what, d) => {
    if (what === 'state') {
      for (const c of (d && d.changed) || []) UI.toast(c.to ? t('homequest.changed', { from: t(`homequest.task_${c.from}`, { n: c.fromN }), to: t(`homequest.task_${c.to}`, { n: c.toN }) }) : t('homequest.changedNone', { from: t(`homequest.task_${c.from}`, { n: c.fromN }) }), 5200);
      if (d && d.changed && d.changed.length && AutoWalk.walking) AutoWalk.cancel(null); // (she was walking to a row that is gone: stop where she is, the line shows the new one)
      draw(); return;
    }
    if (what !== 'paid' || d.what === 'intro') return; // (the scenario shows its own: game/intro)
    const gifts = d.gifts || [], item = gifts.length ? giftIcon(gifts[0]) : d.item && gameData.items[d.item] ? gameData.items[d.item].icon : '';
    if (app.player) rewardPop(app.player, { coins: d.coins, xp: d.xp, item, reason: d.box ? t('homequest.friendBox') : '', from: Quest.takePressed() || mainBtn() });
    if (gifts.length) UI.toast(t('homequest.giftGot', { gift: giftText(gifts) })); // (any kind: clothes, a look, an egg, a trophy, a Linh Thú)
    if (d.daily && d.daily.milestone) UI.toast(t('homequest.giftMilestone', { gift: [d.daily.milestone.spiritShards ? t('homequest.giftShards', { n: d.daily.milestone.spiritShards }) : '', d.daily.milestone.streakTokens ? t('homequest.giftTokens', { n: d.daily.milestone.streakTokens }) : ''].filter(Boolean).join(' + '), n: d.daily.streak }));
    Sound.play('success');
  });
}
