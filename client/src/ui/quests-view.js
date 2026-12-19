/**
 * Quests panel (target 05, contract contracts/05-quests.md). Pure view: no game, network, sound or storage.
 * A side panel that hangs under the HUD quest line on the LEFT, with the kit header (title + ✕; the quest line's
 * chevron, an outside press and Esc close it too: the game's job). Tabs (Hôm nay / Tuần /
 * Hạng, or the one Sở Thú tab, then hidden) stay on top; one body at a time scrolls under them.
 * Every word and number arrives translated and formatted in update(data); t() only gives the panel's
 * aria-label and the claim buttons' aria-label.
 *
 * createQuestsView({ t, tn, icon, onTab, onClaim, onRow, onClose }) -> { el, update(data), destroy() }
 *   onTab(tabId)                 a tab is tapped
 *   onClaim(rowId | 'gift', el)  the claim button of a ready row / of the gift is tapped (then dimmed until the next update)
 *   onRow(rowId)                 a todo row with tappable = true is tapped
 *   onClose()                    the ✕ is tapped
 */
import { panel } from '../ui2/panel.js';
import { button } from '../ui2/button.js';
import { tabs as tabStrip } from '../ui2/tabs.js';
import { reward, hint } from '../ui2/kit.js';
import { progress, days, rankBoard } from '../ui2/parts.js';
import { arm, setAttr } from '../ui2/live.js';
import { loadFeature } from '../ui-packs/loader.js';
import { el } from '../ui2/dom.js';

const VIEWS = ['today', 'week', 'rank', 'zoo'];

/** Put kids into parent in this order, moving only what is out of place, removing the rest. */
function order(parent, kids) {
  kids.forEach((k, i) => {
    if (parent.children[i] !== k) parent.insertBefore(k, parent.children[i] || null);
  });
  while (parent.children.length > kids.length) parent.lastElementChild.remove();
}

const str = (v) => (v == null ? '' : String(v));
const int = (v) => (Number.isFinite(Number(v)) ? Math.max(0, Math.round(Number(v))) : 0);

export function createQuestsView({ t, tn, icon, onTab, onClaim, onRow, onClose }) {
  void tn;
  const fire = (fn, ...args) => { if (typeof fn === 'function') fn(...args); };
  const pic = (name) => (typeof icon === 'function' ? icon(name) : null);
  let shown = '';
  const pending = new Set();

  const icons = new Map();
  /* One picture node per name, so a redraw never swaps it. */
  const iconNode = (name, owner) => {
    if (!name) return null;
    const key = owner + ':' + name;
    if (!icons.has(key)) icons.set(key, pic(name));
    return icons.get(key);
  };

  /* ---------- Tabs: one strip, hidden when there is only one tab ---------- */
  const strip = tabStrip({ items: [], even: true, className: 'ui-tabs-folder', ui: 'quests-tabs', onPick: (id) => fire(onTab, id) });
  const top = el('div', 'qs-top');
  top.append(strip.el);

  /* ---------- Claim button (gold), shared by the gift and the ready rows ---------- */
  function claimButton(id) {
    const coin = pic('coin');
    const box = pic('treasure');
    const b = button({ kind: 'gold', label: ' ' });
    let lastData = null;
    const api = {
      el: b.el,
      set({ label, isBox, title, aria }) {
        lastData = { label, isBox, title, aria };
        b.update({
          kind: 'gold',
          label: label || ' ',
          icon: isBox ? box : coin,
          title: title || null,
          ariaLabel: aria,
          ui: 'quests-claim',
          act: 'claim',
          id,
          pending: pending.has(id),
          onClick: () => {
            if (pending.has(id)) return;
            pending.add(id);
            if (lastData) api.set(lastData);
            fire(onClaim, id, b.el);
          },
        });
      },
    };
    return api;
  }

  /* ---------- Gift of the day + the 7-day calendar ---------- */
  const gift = {
    box: el('div', 'ui-list'),
    row: progress({ icon: iconNode('gift', 'gift') }),
    claim: claimButton('gift'),
    days: days({ items: [] }),
  };
  gift.row.el.classList.add('ui-rowline', 'is-airy');
  gift.box.classList.add('is-airy');
  gift.box.append(gift.row.el, gift.days.el);

  function drawGift(g) {
    if (!g) return;
    const ready = g.state === 'ready';
    if (ready) {
      gift.claim.set({
        label: str(g.claimText),
        isBox: false,
        title: str(g.tooltip),
        aria: t('homequest.claim') + ': ' + str(g.text),
      });
    }
    gift.row.update({
      icon: iconNode('gift', 'gift'),
      title: str(g.text),
      note: str(g.note),
      state: ready ? 'ready' : (g.state === 'claimed' ? 'done' : ''),
      end: ready ? gift.claim.el : (g.state === 'claimed' ? tickNode() : null),
    });
    const list = Array.isArray(g.days) ? g.days : [];
    gift.days.update({
      items: list.map((d, i) => ({
        id: i,
        label: str(d.number),
        text: str(d.coins),
        icon: iconNode(d.past ? 'check' : (i === list.length - 1 ? 'gift' : 'coin'), 'day' + i),
        state: d.now ? 'today' : (d.past ? 'done' : 'future'),
      })),
    });
  }
  let tickEl = null;
  function tickNode() {
    if (!tickEl) { tickEl = el('span', 'ui-hint-ico'); const c = pic('check'); if (c) tickEl.append(c); }
    return tickEl;
  }

  /* ---------- Task rows (today, week, zoo), keyed by id ---------- */
  const rowsBox = el('div', 'ui-list is-airy');
  rowsBox.setAttribute('role', 'list');
  const rows = new Map();

  function makeRow(id) {
    const p = progress({});
    p.el.classList.add('ui-rowline', 'is-airy');
    return {
      id,
      p,
      reward: reward({ tone: 'coin' }),
      tick: el('span', 'ui-hint-ico'),
      claim: claimButton(id),
    };
  }

  function drawRow(r, d) {
    const bonus = r.id === 'bonus';
    const state = ['todo', 'ready', 'claimed', 'wait'].includes(d.state) ? d.state : 'todo';
    /* the bonus is paid with the last claim: it never has a button of its own */
    const shownState = bonus && state === 'ready' ? 'todo' : state;
    const wait = shownState === 'wait';
    const tap = shownState === 'todo' && !!d.tappable;
    const need = Math.max(1, int(d.need));
    const n = Math.min(int(d.n), need);
    const box = !!d.box;
    let end = null;
    if (shownState === 'todo') {
      r.reward.update({ tone: 'coin', icon: iconNode(box ? 'treasure' : 'coin', r.id), text: box ? '' : str(d.reward) });
      setAttr(r.reward.el, 'title', str(d.rewardTooltip) || null);
      end = r.reward.el;
    } else if (shownState === 'ready') {
      r.claim.set({
        label: box ? t('homequest.open') : str(d.reward),
        isBox: box,
        title: str(d.rewardTooltip),
        aria: t('homequest.claim') + ': ' + str(d.text),
      });
      end = r.claim.el;
    } else if (shownState === 'claimed') {
      if (!r.tick.firstChild) { const c = pic('check'); if (c) r.tick.append(c); }
      end = r.tick;
    }
    r.p.update({
      ui: 'quests-row',
      icon: iconNode(d.icon || 'star', r.id),
      title: str(d.text),
      note: wait ? str(d.when) : '',
      max: wait ? null : need,
      value: n,
      text: wait ? '' : n + '/' + need,
      label: str(d.text),
      state: shownState === 'ready' ? 'ready' : (shownState === 'claimed' ? 'done' : (wait ? 'wait' : '')),
      end,
    });
    /* the click and the data-act: a tappable todo row only (the live check keeps a stale click harmless) */
    arm(r.p.el, tap ? { act: 'row', id: r.id, ui: 'quests-row' } : { id: r.id, ui: 'quests-row' },
      tap ? () => { if (r.p.el.dataset.act === 'row') fire(onRow, r.id); } : null);
    r.p.el.classList.toggle('is-tap', tap);
  }

  function drawRows(list) {
    const seen = new Set();
    const kids = [];
    list.forEach((d, i) => {
      const id = d && d.id != null ? String(d.id) : '#' + i;
      seen.add(id);
      let r = rows.get(id);
      if (!r) { r = makeRow(id); rows.set(id, r); }
      drawRow(r, d || {});
      kids.push(r.p.el);
    });
    for (const [id, r] of rows) if (!seen.has(id)) { r.p.el.remove(); rows.delete(id); }
    order(rowsBox, kids);
  }

  /* ---------- Week note, Rank notes and board ---------- */
  const leftNote = hint('');
  const noteLines = {};
  for (const key of ['lastWeek', 'loading', 'grade', 'gradeNext', 'tier', 'empty']) noteLines[key] = hint('');
  const board = rankBoard({ rows: [], emptyText: '' });

  function rankParts(k) {
    const loading = !!k.loading;
    const parts = [];
    for (const key of Object.keys(noteLines)) {
      const on = key === 'loading' ? loading : !loading && !!k[key];
      if (!on) continue;
      noteLines[key].update({ text: key === 'loading' ? t('homequest.loading') : str(k[key]) });
      parts.push(noteLines[key].el);
    }
    const list = loading || !Array.isArray(k.rows) ? [] : k.rows;
    if (list.length) {
      board.update({
        rows: list.map((d, i) => ({ id: str(d.rank) + '|' + str(d.name) + '|' + i, rank: str(d.rank), name: str(d.name), score: str(d.points), me: !!d.me })),
      });
      parts.push(board.el);
    }
    return parts;
  }

  /* ---------- Body: tabs on top, then one card for the shown tab ---------- */
  const wrap = el('div', 'ui-stack');
  const content = el('div', 'ui-stack'); /* the folder's body box under the tabs */

  const frame = panel({
    kind: 'side',
    edge: 'left',
    under: 'line',
    fit: true,
    ui: 'quests',
    title: t('homequest.title'),
    closeLabel: t('homequest.close'),
    onClose: () => fire(onClose),
    body: [wrap],
  });

  /* The screen's own CSS (two rules), loaded on first open. A failed load is retried by the next call. */
  frame.el.classList.add('qs-panel');
  loadFeature('quests').catch(() => {});

  function update(data) {
    const d = data && typeof data === 'object' ? data : {};
    pending.clear();

    const tabList = Array.isArray(d.tabs) ? d.tabs : [];
    const hide = tabList.length === 0;
    if (frame.el.hidden !== hide) frame.el.hidden = hide;
    const on = tabList.find((x) => x && x.on) || tabList[0] || null;
    const viewName = VIEWS.includes(d.view) ? d.view : (on ? on.id : 'today');
    strip.update({
      items: tabList.map((x) => ({ id: x.id, label: str(x.label), selected: !!(on && x.id === on.id), dot: !!x.dot && x.id !== 'rank' })),
      even: true,
      className: 'ui-tabs-folder',
      body: tabList.length > 1 ? content : null,
      ui: 'quests-tabs',
      onPick: (id) => fire(onTab, id),
    });

    const isRank = viewName === 'rank';
    const g = viewName === 'today' && d.gift ? d.gift : null;
    drawGift(g);
    drawRows(isRank || !Array.isArray(d.rows) ? [] : d.rows);
    const rowNote = !isRank && Array.isArray(d.rows) ? (d.rows.find((x) => x && x.leftNote) || {}).leftNote : '';
    const left = viewName === 'week' ? str(d.leftNote || rowNote) : '';
    if (left) leftNote.update({ text: left });

    const kids = [];
    if (isRank) kids.push(...rankParts(d.rank || {}));
    else {
      if (g) kids.push(gift.box);
      if (rows.size > 0) kids.push(rowsBox);
      if (left) kids.push(leftNote.el);
    }
    order(content, kids);
    order(wrap, tabList.length > 1 ? [top, content] : [content]);

    /* a new tab starts at the top; a redraw of the same tab keeps the scroll */
    if (shown && viewName !== shown && frame.bodyEl.scrollTop) frame.bodyEl.scrollTop = 0;
    shown = viewName;
  }

  function destroy() {
    frame.destroy();
  }

  return { el: frame.el, update, destroy };
}
