/** The switch "let friends prank my home" of the Bạn bè panel: clear words, a visible on/off, shown only once there is a friend. */
import fs from 'fs';
import path from 'path';
import vi from '../../../shared/i18n/vi/teases.json';
import en from '../../../shared/i18n/en/teases.json';
import viF from '../../../shared/i18n/vi/friends.json';
import enF from '../../../shared/i18n/en/friends.json';

const dir = path.join(__dirname, '../game/home-friends/');
const panel = fs.readFileSync(path.join(__dirname, '../ui/friends-view.js'), 'utf8'), card = fs.readFileSync(dir + 'tease-card.js', 'utf8'), css = fs.readFileSync(dir + 'home-friends.css', 'utf8');

describe('the prank switch', () => {
  it('says what it does, with a word for each state, in both languages', () => {
    expect(vi.offLabel).toBe('Cho bạn bè trêu nhà mình'); expect(en.offLabel).toBe('Let friends prank my home');
    expect([vi.swOn, vi.swOff, en.swOn, en.swOff].every(Boolean)).toBe(true);
    expect(vi.swOn).not.toBe(vi.swOff);
  });
  it('is a small switch row with a visible state, not a big button', () => {
    expect(card).toMatch(/role', 'switch'/); expect(card).toMatch(/aria-checked/);
    expect(css).toMatch(/\.hf-sw-btn\.on\s*\{[^}]*background: var\(--leaf\)/);
    expect(card).not.toMatch(/'main wide' : 'soft wide'/);
  });
  it('is shown only when there is a friend', () => expect(panel).toMatch(/friendsN >= 1 \? prank : null/));
  it('explains the invite gift clearly', () => {
    expect(viF.inviteGift).toBe('Bạn mời vào game: cả hai cùng nhận quà');
    expect(enF.inviteGift).toMatch(/you both get a gift/);
  });
});
