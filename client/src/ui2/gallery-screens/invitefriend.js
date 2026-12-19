/* Invite a friend (10) demo: gift line, link, own code, QR, "enter a friend's code" with an answer. */
import { registerScreens } from './mount.js';
import { createInvitefriendView } from '../../ui/invitefriend-view.js';
import { hold, icon, words } from './_fake.js';

const W = {
  'friends.invite': 'Invite a friend', 'friends.back': 'Back', 'friends.close': 'Close', 'invite.copyLink': 'Copy link', 'invite.copyCode': 'Copy code', 'invite.share': 'Share',
  'invite.giftTitle': 'Invite gifts', 'invite.copied': 'Copied', 'invite.copyFail': 'Could not copy', 'invite.linkLabel': 'Invite link', 'invite.codeLabel': 'Your code', 'invite.qrLabel': 'QR code',
  'invite.enterTitle': "Enter your friend's code", 'invite.enterHint': 'Code', 'invite.enterGo': 'Redeem', 'invite.needLevel': 'Reach level {level} to invite friends',
};

function qr() {
  const c = document.createElement('canvas');
  c.width = c.height = 21;
  const x = c.getContext('2d');
  for (let i = 0; i < 21; i++) for (let j = 0; j < 21; j++) { x.fillStyle = (i * 7 + j * 13 + i * j) % 3 ? '#3a2a1a' : '#fff'; x.fillRect(i, j, 1, 1); }
  return c;
}

export const screens = {
  invitefriend() {
    const state = { ready: true, hasCode: true, canShare: true, giftText: 'Invited friends bring coins and a chest', invitedCount: 3, nextMark: 5, giftSteps: [{ name: 'Reach level 5', text: '200K' }, { name: 'Play 3 days', text: '500K' }, { name: 'Veteran friend with a long name', text: '600K' }], link: 'https://game.example/invite?code=HUO7K2', code: 'HUO7K2', codeGrouped: 'HUO-7K2', qr: qr(),
      outcome: { ok: false, text: 'That code does not exist. Check it and try again, maybe a longer line to wrap.' } };
    const v = createInvitefriendView({ t: words(W), tn: (k, n) => k + ' ' + n, icon, copyLink: () => true, copyCode: () => true, share() {}, redeem() {}, typeCode: (s) => s });
    v.update(state);
    return hold(v.el);
  },
  'invitefriend-need'() {
    const v = createInvitefriendView({ t: words(W), tn: (k) => k, icon });
    v.update({ ready: true, hasCode: false, giftText: 'Gift', minLevel: 5, outcome: { ok: true, text: 'Redeemed' } });
    return hold(v.el);
  },
};
registerScreens(screens);
