/**
 * Invite a friend (target 10, contract 10): a page of the Friends side panel (same shell as 09: ‹ back, centred
 * title, ✕, no foot), built only from the kit. Pure view: no clipboard, share sheet, network or storage; those are the callbacks.
 * Gift block (design 10): "Invite gifts" with "invited N" + a progress bar to the next mark, one tile per step (picture + step name + coins).
 * Texts come from `t` / `tn`, data from `update(data)`. The view keeps only two short-lived looks of its own:
 * the 2-second "Copied ✓ / Could not copy" on a copy button, and the text being typed in the code field.
 *
 * createInvitefriendView({ t, tn, icon, back, close, copyLink, share, copyCode, redeem, typeCode })
 *   -> { el, update(data), destroy() }
 * copyLink() / copyCode() may return a boolean or a Promise of one (false = the copy failed).
 * typeCode(text) may return the cleaned text, which replaces what the field shows.
 */
import { panel } from '../ui2/panel.js';
import { button } from '../ui2/button.js';
import { field } from '../ui2/controls.js';
import { bar, line, section } from '../ui2/widgets.js';
import { tileGrid } from '../ui2/tiles.js';
import { bigCode, btnGroup, qrSlot } from '../ui2/parts.js';
import { empty as emptyMark, hint } from '../ui2/kit.js';
import { node, setAttr } from '../ui2/live.js';
import { loadFeature } from '../ui-packs/loader.js';
import { el } from '../ui2/dom.js';

const FEEDBACK_MS = 2000;
const CODE_LENGTH = 6; /* referral.codeLength: the field takes codeLength + 4 characters (contract 10) */

/** Put `kids` into `parent` in this order; touch the DOM only where the order differs. */
function place(parent, kids) {
  const want = kids.filter(Boolean);
  want.forEach((k, i) => {
    if (parent.children[i] !== k) parent.insertBefore(k, parent.children[i] || null);
  });
  while (parent.children.length > want.length) parent.lastElementChild.remove();
}

/** One titled group of the page (kit section: title + its parts). */
function group(title, parts) {
  return section({ title, body: parts }).el;
}

export function createInvitefriendView({ t, tn, icon, back, close, copyLink, share, copyCode, redeem, typeCode }) {
  const fire = (fn, ...args) => (typeof fn === 'function' ? fn(...args) : undefined);
  const pic = (name) => (typeof icon === 'function' ? icon(name) : null);
  let last = {};

  /* ---------- copy buttons with their 2 s feedback ---------- */
  const flash = { link: null, code: null };
  const timers = { link: 0, code: 0 };
  const copyLabel = { link: t('invite.copyLink'), code: t('invite.copyCode') };
  function copyData(which) {
    const state = flash[which];
    return {
      kind: 'primary',
      ui: which === 'link' ? 'invite-copy-link' : 'invite-copy-code',
      done: state === 'ok',
      label: state === 'ok' ? t('invite.copied') : state === 'fail' ? t('invite.copyFail') : copyLabel[which],
      act: 'copy-' + which,
      onClick: () => doCopy(which),
    };
  }
  function setFlash(which, state) {
    flash[which] = state;
    clearTimeout(timers[which]);
    timers[which] = state ? setTimeout(() => setFlash(which, null), FEEDBACK_MS) : 0;
    copies[which].update(copyData(which));
  }
  function doCopy(which) {
    const out = fire(which === 'link' ? copyLink : copyCode);
    Promise.resolve(out).then((ok) => setFlash(which, ok === false ? 'fail' : 'ok'), () => setFlash(which, 'fail'));
  }
  const copies = {};
  copies.link = button(copyData('link'));
  copies.code = button(copyData('code'));
  const shareBtn = button({
    kind: 'secondary', ui: 'invite-share', label: t('invite.share'), act: 'share',
    onClick: () => fire(share),
  });

  /* ---------- 1. gift block: count + progress bar, step tiles, gift line; needLevel ---------- */
  const giftIco = pic('coin');
  const giftHint = hint({ icon: giftIco });
  const gift = giftHint.el;
  const countHint = hint({});
  const countBar = bar({});
  countBar.el.classList.add('iv-bar');
  const giftTiles = tileGrid({ items: [], size: 'md' });
  /* the three step tiles share the width equally (kit grid tokens, set on this grid only) */
  giftTiles.el.style.cssText = '--ui-tile-md-cols:3;--ui-tile-md-min:0px;--ui-tile-md-max:1fr';
  const giftSection = section({ title: t('invite.giftTitle'), body: [] });
  const giftGroup = giftSection.el;
  const giftBody = giftGroup.querySelector('.ui-section-body');
  const coinPics = []; /* one coin picture per tile, made once (the same data must write nothing) */
  const needHint = hint({});
  const needLevel = needHint.el;
  const wait = emptyMark({ text: '\u2026' }).el;

  /* ---------- 3. invite link: read-only field, [Copy link][Share] ---------- */
  const linkField = field({ readOnly: true, selectAll: true, label: t('invite.linkLabel'), ui: 'invite-link' });
  const linkBtns = btnGroup({});
  const linkGroup = group(t('invite.linkLabel'), [linkField.el, linkBtns.el]);

  /* ---------- 4. own code: the code big + [Copy code] in one card ---------- */
  const codeBig = bigCode({});
  const codeLine = line({ label: '', control: copies.code.el });
  codeLine.querySelector('.ui-line-label').append(codeBig.el);
  const codeGroup = group(t('invite.codeLabel'), [codeLine]);

  /* ---------- 5. QR (the game draws it and passes the node) ---------- */
  const qrBox = qrSlot({ label: t('invite.qrLabel') });
  const qrGroup = group(t('invite.qrLabel'), [qrBox.el]);

  /* ---------- 6. enter a friend's code: [field][Redeem] + the answer line ---------- */
  const codeField = field({
    label: t('invite.enterTitle'), placeholder: t('invite.enterHint'), maxLength: CODE_LENGTH + 4,
    autocapitalize: 'characters', enterHint: 'go', ui: 'invite-code-field',
    onInput: (text) => fire(typeCode, text),
    onEnter: (text) => { if (!last.redeeming) fire(redeem, text); },
  });
  const goData = (d) => ({
    kind: 'primary', ui: 'invite-redeem', label: t('invite.enterGo'), act: 'redeem',
    pending: !!d.redeeming, onClick: () => fire(redeem, codeField.el.value),
  });
  const go = button(goData({}));
  /* the field takes the line's label column, Redeem its control: side by side, wrapping only when very narrow */
  const enterRow = line({ label: '', control: go.el });
  enterRow.querySelector('.ui-line-label').append(codeField.el);
  const answerHint = hint({});
  const answer = answerHint.el;
  answer.setAttribute('role', 'status');
  const enterGroup = group(t('invite.enterTitle'), [enterRow]);

  const page = el('div', 'ui-list');

  /* ---------- the shell: same as the Friends list page (09), with ‹ ---------- */
  const frame = panel({
    kind: 'side',
    ui: 'invite',
    closeUi: 'invite-close',
    title: t('friends.invite'),
    backLabel: t('friends.back'),
    closeLabel: t('friends.close'),
    center: true,
    onBack: () => fire(back),
    onClose: () => fire(close),
    actions: [],
    body: [page],
    foot: [],
  });

  function render(d) {
    if (!d.ready) { place(page, [wait]); return; }
    const portal = !!d.portal;
    const own = !!d.hasCode || portal;

    giftHint.update({ text: d.giftText || '', icon: giftIco });
    const showCount = d.invitedCount != null;
    const n = Number(d.invitedCount) || 0;
    if (showCount) {
      const of = Math.max(1, Number(d.nextMark) || n || 1);
      countHint.update({ text: t('invite.countOf', { n, max: of }) });
      countBar.update({ value: Math.min(n, of), max: of, label: t('invite.countOf', { n, max: of }) });
    }
    const tiles = (d.giftSteps || []).map((g, i) => ({ id: 'gift' + i, pic: coinPics[i] || (coinPics[i] = pic('coin')), small: true, name: g.name || '', price: g.text || '' }));
    giftTiles.update({ items: tiles, size: 'md' });
    place(giftBody, [showCount ? countHint.el : null, showCount ? countBar.el : null, tiles.length ? giftTiles.el : null, d.giftText ? gift : null]);
    if (!own) needHint.update({ text: t('invite.needLevel', { level: d.minLevel }) });

    const link = own && d.link ? String(d.link) : '';
    if (link) {
      linkField.update({ readOnly: true, selectAll: true, label: t('invite.linkLabel'), ui: 'invite-link', value: link });
      setAttr(linkField.el, 'title', link);
      linkBtns.update({ items: [copies.link.el, d.canShare ? shareBtn.el : null].filter(Boolean) });
    }
    const showCode = !!d.hasCode && !portal && !!d.code;
    if (showCode) codeBig.update({ text: d.codeGrouped || d.code });
    const qr = own ? node(d.qr) : null;
    if (qr && qr.nodeType) qrBox.update({ node: qr, label: t('invite.qrLabel') });

    if (!portal) {
      go.update(goData(d));
      const out = d.outcome;
      if (out && out.text) {
        answerHint.update({ text: out.text, tone: out.ok ? 'ok' : 'bad' });
        if (answer.parentNode !== enterGroup) enterGroup.append(answer);
      } else if (answer.parentNode) answer.remove();
    }

    place(page, [
      giftGroup,
      own ? null : needLevel,
      showCode ? codeGroup : null,
      link ? linkGroup : null,
      qr && qr.nodeType ? qrGroup : null,
      portal ? null : enterGroup,
    ]);
  }

  loadFeature('invitefriend').catch(() => {});

  function update(data) {
    last = data && typeof data === 'object' ? data : {};
    render(last);
  }

  function destroy() {
    clearTimeout(timers.link);
    clearTimeout(timers.code);
    frame.destroy();
  }

  return { el: frame.el, update, destroy };
}
