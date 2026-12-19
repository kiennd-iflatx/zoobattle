/**
 * "Mời bạn": the invite screen inside the friends' panel (lazy: opened from panel.js). The screen itself is the pure view in
 * ui/invitefriend-view.js; this file is its glue: the full link (copy, share), the short code, a QR of the link, the invite gift,
 * how many friends I invited, and a field for a code a friend gave me.
 * The code goes to the same server rule as the ?r= link (MSG.REFERRAL_CLAIM -> referral.claim); gifts are paid there.
 * On CrazyGames the link is the portal's own (Portal.inviteLink), never ours.
 */
import gameData from '@shared/game-data';
import { MSG } from '@shared/protocol';
import { Network } from '../../network.js';
import { Auth } from '../../auth.js';
import { Portal } from '../../portal/index.js';
import { copyText } from '../../ui/share-invite.js';
import { formatBig } from '../../ui/big-number.js';
import { pixelIcon } from '../../ui/icons.js';
import { createInvitefriendView } from '../../ui/invitefriend-view.js';
import { cleanCode, validCode, inviteLink } from '../invite-link.js';
import { dataText, shownName, t, tn } from '../../i18n.js';
import { F, send } from './state.js';

const GIFT = gameData.rewards.referral;
const NOT_NEW = new Set(['server-player.refWindow', 'server-player.refLevel']); // refused only because I am no newcomer: a friend request goes instead
let info = null, outcome = null, redeeming = false; // outcome: { ok, text } of the last code typed
let page = null; // the one page on screen (its update() is told when the server's info arrives)
const qr = { link: '', node: null }; // the QR picture of the link last asked for (made once)

Network.on('onReferralInfo', (d) => { info = d; if (page) page.update(); });

/** "HUOU7K" -> "HUO-U7K" (display only). */
const groupCode = c => (c || '').replace(/(.{3})(?=.)/g, '$1-');
/** What the inviter can earn in all (the steps' coins), what a newcomer gets at once. */
const inviterCoins = () => Object.values(GIFT.steps).reduce((s, x) => s + (x.inviter.coins || 0), 0);
/** One tile per step of the gift: the step's name and what the inviter earns there. */
function giftSteps() {
  const steps = gameData.referral.steps || [];
  return steps.map((s, i) => {
    const g = GIFT.steps[s.id];
    return { name: dataText('referral.steps.' + i + '.name') || s.name || '', text: g ? formatBig(g.inviter.coins || 0) : '' };
  });
}
/** The next mark of invited friends not yet reached (the last one when all are): the bar's end. */
function nextMark(n) {
  const marks = ((info && info.marks) || []).map(m => m.n).filter(Number.isFinite);
  return marks.find(m => m > n) || marks[marks.length - 1] || 0;
}
/** The link to hand out: the portal's own there, ours elsewhere; '' when there is none. */
function linkOf(code) {
  if (Portal.active()) { const me = Auth.getUser(); return me ? Portal.inviteLink({ home: String(me.id) }) : ''; }
  return code ? inviteLink(code) : '';
}

async function share(link, code) {
  try { await navigator.share({ title: t('game.full'), text: t('game.inviteShare', { code: groupCode(code) }), url: link }); } catch { /* cancelled */ }
}

/** The QR picture of `link` (loaded on first use; null while it is not there or when the link does not fit). */
function qrFor(link) {
  if (!link) return null;
  if (qr.link !== link) {
    qr.link = link; qr.node = null;
    import('./qr.js').then(m => {
      if (qr.link !== link) return;
      const c = m.qrCanvas(link);
      if (c) { c.setAttribute('role', 'img'); c.setAttribute('aria-label', t('invite.qrLabel')); qr.node = c; if (page) page.update(); }
    }).catch(() => { /* no QR section */ });
  }
  return qr.node;
}

/** The answer to the code typed (MSG.GAME_RESULT op 'referral', see plugin.js). */
function entered(r) {
  redeeming = false;
  if (r.ok) outcome = { ok: true, text: t('invite.entered', { name: shownName(r.inviter.name), coins: formatBig(GIFT.welcome.coins) }) };
  else if (NOT_NEW.has(r.code)) outcome = { ok: true, text: t('invite.askSent') }; // no newcomer any more: a plain friend request (plugin.js)
  else outcome = { ok: false, text: r.reason || t('invite.enterFail') };
  if (page) page.update();
}

/** What invitefriend-view.js draws (contract 10). */
function data() {
  if (!info) return { ready: false };
  const code = info.code || '', link = linkOf(code), portal = Portal.active();
  return {
    ready: true,
    giftText: t('invite.gift', { coins: formatBig(inviterCoins()), friend: formatBig(GIFT.welcome.coins) }),
    invitedCount: info.friends ? info.friends.length : null,
    nextMark: nextMark(info.friends ? info.friends.length : 0),
    giftSteps: giftSteps(),
    hasCode: !!code,
    minLevel: info.minLevel,
    portal,
    link,
    codeGrouped: groupCode(code),
    code,
    canShare: !!link && typeof navigator !== 'undefined' && typeof navigator.share === 'function',
    qr: qrFor(link),
    outcome,
    redeeming,
  };
}

/** The code typed: checked here, then the same server rule as a ?r= link. */
function redeem(raw) {
  if (redeeming) return;
  const code = cleanCode(raw);
  if (!validCode(code)) { outcome = { ok: false, text: t('invite.enterBad') }; if (page) page.update(); return; }
  outcome = null;
  redeeming = true;
  F.entering = (r) => { F.entering = null; if (!r.ok && NOT_NEW.has(r.code)) send({ op: 'ask', code }); entered(r); };
  Network.send(MSG.REFERRAL_CLAIM, { code });
  if (page) page.update();
}

/** @returns { el, show(), update(), leave(), destroy() }; `back` / `close` are the header's ‹ and ✕. */
export function createInvitePage({ back, close }) {
  const view = createInvitefriendView({
    t, tn, icon: pixelIcon, back, close,
    copyLink: () => copyText(linkOf(info && info.code)),
    share: () => { const code = (info && info.code) || ''; return share(linkOf(code), code); },
    copyCode: () => copyText((info && info.code) || ''),
    redeem,
    typeCode: cleanCode,
  });
  const me = {
    el: view.el,
    update: () => view.update(data()),
    /** The page comes on screen: the server's info is asked once; a redeem that never answered does not keep the button off. */
    show() { page = me; redeeming = false; if (!info) Network.send(MSG.REFERRAL_INFO, {}); me.update(); },
    /** The tab is left (‹): forget the last answer. */
    leave() { outcome = null; redeeming = false; F.entering = null; },
    destroy() { if (page === me) page = null; view.destroy(); },
  };
  return me;
}
