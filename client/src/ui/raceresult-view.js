/**
 * Cloud Race result (Kết quả Đua Mây, target 18, contract 18). Pure view: no game, sound, storage or network.
 * A full panel: title + ✕ (✕ = done, DECIDED), one table of every racer in rank order (rank mark, beast picture,
 * name + beast name, time), my row in a gold band with MY reward inside it (coins, XP, first-of-day / share
 * notes), and the buttons Đua lại (not at the zoo) + Xong. Portrait: buttons in the foot. Landscape: buttons in
 * the header beside ✕ (ui-arch: a short landscape panel has no foot), so 6 racers fit 390 px without a scroll.
 * More rows than fit: the body scrolls and my row is scrolled into view (on open, a new race, a late finisher).
 * The same view draws the Đua Thú result (`variant: 'race'`, contract "Second variant").
 *
 * createRaceResultView({ t, tn, icon, done, again, formatGain, formatXp, variant })
 *   -> { el, update(data), destroy() }
 * formatGain(coins) -> '+5K' (the game's formatGain); formatXp(xp) -> '+20 XP' (no text key: MISSING TEXT).
 */
import { panel } from '../ui2/panel.js';
import { button } from '../ui2/button.js';
import { setAttr, setClass, setText } from '../ui2/live.js';
import { loadFeature } from '../ui-packs/loader.js';
import { el } from '../ui2/dom.js';
import { avatarEl } from '../ui2/widgets.js';
import { rowEl, pillEl } from '../ui2/list.js';
import { reward } from '../ui2/kit.js';

/* Pack texts start with an emoji (☁️, 🏁, 🔥, 🎁): the target draws none, and no emoji is a UI graphic. */
const bare = (s) => String(s == null ? '' : s).replace(/^[\p{Extended_Pictographic}\u{FE0F}\u{200D}\s]+/u, '');

const KEYS = {
  cloud: { title: 'cloud.lane.resultHead', done: 'cloud.done', again: 'cloud.again', gone: 'cloud.gone', out: 'cloud.notHome' },
  race: { title: 'racep.resultHead', done: 'racep.btnDone', again: 'racep.btnAgain', gone: 'racep.resultLeft', out: 'racep.resultOut' },
};

function sameKids(box, kids) {
  return box.childNodes.length === kids.length && kids.every((n, i) => box.childNodes[i] === n);
}

export function createRaceResultView({ t, tn, icon, done, again, formatGain, formatXp, variant }) {
  void tn;
  const K = KEYS[variant === 'race' ? 'race' : 'cloud'];
  const pic = (name) => (typeof icon === 'function' ? icon(name) || null : null);
  const gain = (n) => (typeof formatGain === 'function' ? formatGain(n) : String(n));
  const xpText = (n) => (typeof formatXp === 'function' ? formatXp(n) : gain(n));

  /* Each button fires once per race: the game hides the card at once, a second tap does nothing. */
  let spent = false;
  const once = (fn) => () => {
    if (spent) return;
    spent = true;
    if (typeof fn === 'function') fn();
  };
  const onDone = once(done);
  const onAgain = once(again);

  const doneLabel = bare(t(K.done));
  const doneBtn = button(doneLabel, { kind: 'secondary', className: 'rr-btn', ui: 'raceresult-done', act: 'done', onClick: onDone });
  const againBtn = button(bare(t(K.again)), { kind: 'secondary', className: 'rr-btn', ui: 'raceresult-again', act: 'again', onClick: onAgain });

  const box = rowEl('card', 'div', 'rr-list');
  const head = rowEl('line', 'div', 'rr-head');
  head.setAttribute('aria-hidden', 'true');
  head.append(el('span', 'rr-h-rank', bare(t('cloud.lane.colRank'))), el('span', 'rr-h-who', bare(t('cloud.lane.colRacer'))), el('span', 'rr-h-time', bare(t('cloud.lane.colTime'))), el('span', 'rr-h-pay', bare(t('cloud.lane.colReward'))));
  const list = el('div', 'rr-rows');
  list.setAttribute('role', 'list');
  box.append(head, list);

  const shell = {
    kind: 'full',
    fit: 'content',
    ui: 'raceresult',
    closeUi: 'raceresult-close',
    title: bare(t(K.title)),
    closeLabel: doneLabel,
    onClose: onDone,
    body: [box],
  };
  const frame = panel({ ...shell, actions: [], foot: [] });
  frame.el.classList.add('rr-panel');
  const body = frame.bodyEl;

  /* ---------- rows, keyed by id ---------- */
  const rows = new Map();
  let order = [];

  function makeRow(id) {
    const r = rowEl('line', 'div', 'rr-row');
    r.setAttribute('role', 'listitem');
    const rank = el('span', 'rr-rank');
    const picBox = avatarEl('span', 'rr-pic');
    const who = el('span', 'rr-who');
    const name = el('span', 'rr-name');
    const beast = el('span', 'rr-beast');
    who.append(name, beast);
    const time = el('span', 'rr-time');
    const pay = el('span', 'rr-pay');
    r.append(rank, picBox, who, time, pay);
    return { id, r, rank, picBox, name, beast, time, pay, last: {}, rankKind: null, payKey: null };
  }

  let crown = null;
  function writeRank(o, rank) {
    const kind = rank === 1 ? 'crown' : rank === 2 || rank === 3 ? 'medal' + rank : rank > 0 ? 'n' + rank : 'none';
    if (o.rankKind === kind) return;
    o.rankKind = kind;
    setAttr(o.rank, 'aria-label', rank > 0 ? String(rank) : null);
    if (kind === 'crown') {
      /* one crown node: only one row can be first */
      if (!crown) crown = pic('crown');
      o.rank.replaceChildren(...(crown ? [crown] : [el('span', 'rr-medal', '1')]));
    } else if (kind.startsWith('medal')) {
      o.rank.replaceChildren(el('span', 'rr-medal rr-' + kind, String(rank)));
    } else if (kind === 'none') {
      o.rank.replaceChildren(document.createTextNode('\u2013'));
    } else {
      o.rank.replaceChildren(document.createTextNode(String(rank)));
    }
  }

  /* My reward inside my row: coin + amount, XP, then the small notes. */
  function writePay(o, p) {
    const has = !!(o.last.me && p && typeof p === 'object');
    const coins = has ? Number(p.coins) || 0 : 0;
    const xp = has ? Number(p.xp) || 0 : 0;
    const first = has && !!p.first;
    const share = has && p.sharePct != null && p.sharePct !== '' ? Number(p.sharePct) : null;
    const key = has ? [coins, xp, first, share].join('|') : '';
    if (o.payKey === key) return;
    o.payKey = key;
    const kids = [];
    if (coins) {
      const c = reward({ tone: 'coin', icon: pic('coin'), text: gain(coins) });
      c.el.classList.add('rr-gain');
      kids.push(c.el);
    }
    if (xp) {
      const x = reward({ tone: 'xp', icon: pic('star'), text: xpText(xp) });
      x.el.classList.add('rr-gain');
      kids.push(x.el);
    }
    if (first) kids.push(pillEl('span', 'rr-note', bare(t('cloud.lane.payFirst'))));
    if (share != null && Number.isFinite(share)) kids.push(pillEl('span', 'rr-note', bare(t('cloud.lane.payShare', { pct: share }))));
    o.pay.replaceChildren(...kids);
    /* the code's reward line, kept as the row's spoken / hover text */
    const what = [coins ? gain(coins) : '', xp ? xpText(xp) : ''].filter(Boolean).join(', ');
    const tip = what ? bare(Number(p.rank) > 0 ? t('cloud.lane.payRank', { n: p.rank, what }) : t('cloud.lane.pay', { what })) : null;
    setAttr(o.r, 'title', tip);
  }

  function norm(d) {
    const status = d.status;
    const isDone = d.done != null ? !!d.done : status === 'done';
    const left = d.left != null ? !!d.left : status === 'left';
    const ms = d.ms != null ? d.ms : d.timeMs;
    const rank = Number(d.rank) > 0 ? Math.round(Number(d.rank)) : 0;
    const picture = d.picture && d.picture.nodeType ? d.picture : d.mountPicture && d.mountPicture.nodeType ? d.mountPicture : null;
    return { isDone, left, ms, rank, picture };
  }

  let pay = null;
  let mineId = null;

  function writeRow(o, d) {
    const n = norm(d);
    const me = !!d.me;
    const last = o.last;
    o.last = { ...last, me };
    writeRank(o, n.rank);
    if (last.picture !== n.picture) o.picBox.replaceChildren(...(n.picture ? [n.picture] : []));
    const name = me ? t('social.you') : String(d.name == null ? '' : d.name);
    setText(o.name, name);
    const beast = String(d.beastName == null ? '' : d.beastName);
    setText(o.beast, beast);
    if (o.beast.hidden !== !beast) o.beast.hidden = !beast;
    const time = n.isDone && n.ms != null && Number.isFinite(Number(n.ms))
      ? t('cloud.secs', { s: (Number(n.ms) / 1000).toFixed(1) })
      : t(n.left ? K.gone : K.out);
    setText(o.time, time);
    setClass(o.r, 'is-me', me);
    setClass(o.r, 'is-out', !n.isDone);
    setAttr(o.r, 'data-ui', me ? 'raceresult-me' : null);
    o.last.picture = n.picture;
    writePay(o, pay);
    if (me) mineId = o.id;
  }

  /* rank ascending, no rank last (the game sorts too; kept stable) */
  const byRank = (a, b) => (norm(a).rank || 1e9) - (norm(b).rank || 1e9);

  function updateRows(list0) {
    const input = (Array.isArray(list0) ? list0 : []).filter((d) => d && d.id != null);
    const sorted = input.map((d, i) => [d, i]).sort((a, b) => byRank(a[0], b[0]) || a[1] - b[1]).map((x) => x[0]);
    const seen = new Set();
    const next = [];
    mineId = null;
    let changed = false;
    for (const d of sorted) {
      const id = String(d.id);
      if (seen.has(id)) continue;
      seen.add(id);
      let o = rows.get(id);
      if (!o) { o = makeRow(id); rows.set(id, o); changed = true; }
      writeRow(o, d);
      next.push(id);
    }
    for (const [id, o] of rows) {
      if (seen.has(id)) continue;
      o.r.remove();
      rows.delete(id);
      changed = true;
    }
    if (!(next.length === order.length && next.every((id, i) => order[i] === id))) {
      order = next;
      const kids = next.map((id) => rows.get(id).r);
      if (!sameKids(list, kids)) list.replaceChildren(...kids);
      changed = true;
    }
    return changed;
  }

  /* ---------- my row stays in view ---------- */
  let raf = 0;
  const queue = typeof requestAnimationFrame === 'function' ? requestAnimationFrame : (fn) => setTimeout(fn, 16);
  const unqueue = typeof cancelAnimationFrame === 'function' ? cancelAnimationFrame : clearTimeout;
  function keepMine() {
    if (raf) return;
    raf = queue(() => {
      raf = 0;
      const o = mineId != null ? rows.get(mineId) : null;
      if (!o || !body) return;
      const top = list.offsetTop + o.r.offsetTop;
      const h = o.r.offsetHeight;
      const bottom = top + h;
      const edge = Math.round(h * 0.4); // the bottom fade covers this much of the body
      const view0 = body.scrollTop;
      const view1 = view0 + body.clientHeight;
      if (top >= view0 && bottom <= view1 - edge) return;
      if (bottom <= view1 && body.scrollTop + body.clientHeight >= body.scrollHeight - 1) return;
      const want = top < view0 ? top - list.offsetTop : bottom - body.clientHeight + edge;
      const next = Math.max(0, Math.round(want));
      if (next !== body.scrollTop) body.scrollTop = next;
    });
  }

  /* ---------- buttons: two equal buttons in the foot at every size (target 18) ---------- */
  let showAgain = true;
  function placeButtons() {
    frame.update({ ...shell, actions: [], foot: showAgain ? [againBtn.el, doneBtn.el] : [doneBtn.el] });
    keepMine();
  }

  /* Fonts and the feature CSS change the rows' height after the first paint: keep my row in view then. */
  let ro = null;
  if (typeof ResizeObserver !== 'undefined') {
    ro = new ResizeObserver(() => keepMine());
    ro.observe(list);
    if (body) ro.observe(body);
  }
  loadFeature('raceresult').then(keepMine).catch(() => {});

  let raceId;
  let first = true;
  function update(data) {
    const d = data && typeof data === 'object' ? data : {};
    const newRace = first || d.raceId !== raceId;
    if (newRace) { raceId = d.raceId; spent = false; }
    pay = d.pay && typeof d.pay === 'object' ? d.pay : null;
    const wantAgain = variant === 'race' ? true : !d.zoo;
    if (first || wantAgain !== showAgain) {
      showAgain = wantAgain;
      placeButtons();
    }
    first = false;
    const moved = updateRows(d.rows);
    if (newRace || moved) keepMine();
  }

  function destroy() {
    if (raf) unqueue(raf);
    raf = 0;
    if (ro) ro.disconnect();
    frame.destroy();
  }

  return { el: frame.el, update, destroy };
}
