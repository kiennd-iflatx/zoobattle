/** The client's language layer: t / tn / textOf over loaded packs, the language choice, the room list's counted text. */
import fs from 'fs';
import path from 'path';
import { t, tn, textOf, registerPack, setLang, chooseLang, languages, localeOf, marksOf } from '../i18n.js';
import { onlineText } from '../ui/room-list.js';

const PACKS = path.join(__dirname, '../../../shared/i18n');
const load = lang => {
  const areas = {};
  for (const f of fs.readdirSync(path.join(PACKS, lang))) areas[f.replace(/\.json$/, '')] = JSON.parse(fs.readFileSync(path.join(PACKS, lang, f), 'utf8'));
  registerPack(lang, areas);
};

beforeAll(() => { load('vi'); load('en'); });
afterEach(() => setLang('vi'));

describe('t / tn / textOf', () => {
  it('Vietnamese is the source and English reads from its own pack', () => {
    expect(t('menu.play')).toBe('Chơi ngay');
    setLang('en');
    expect(t('menu.play')).toBe('Play now');
    expect(t('menu.nameOk', { name: 'An' })).toBe('"An" is available');
  });
  it('the game name has one key per language', () => {
    expect(t('game.full')).toBe('MadZoo: Spirit Beast Duel');
    setLang('en');
    expect(t('game.full')).toBe('MadZoo: Spirit Beast Duel');
    expect(t('game.name')).toBe('MadZoo');
  });
  it('counts with the language plural rule', () => {
    expect(tn('menu.online', 1)).toBe('1 bạn đang chơi trong sở thú');
    setLang('en');
    expect(tn('menu.online', 1)).toBe('1 player is in the zoo');
    expect(tn('menu.online', 7)).toBe('7 players are in the zoo');
    expect(onlineText([{ playerCount: 1 }])).toBe('1 player is in the zoo');
    expect(onlineText([{ playerCount: 0 }])).toBe('Jump in first, invite friends later!');
  });
  it('a server message shows in my language by its code, else as the sentence', () => {
    const msg = { code: 'server.roomFull', reason: 'Phòng đã đầy' };
    expect(textOf(msg)).toBe('Phòng đã đầy');
    setLang('en');
    expect(textOf(msg)).toBe('The room is full');
    expect(textOf({ code: 'server.unknownYet', reason: 'Câu mới' })).toBe('Câu mới');
    expect(textOf({ reason: 'Chỉ câu' })).toBe('Chỉ câu');
  });
  it("a guest's name inside a server sentence carries my language's prefix", () => {
    registerPack('en', { 'server-x': { hi: '{name} and {ownerName}' } });
    setLang('en');
    expect(textOf({ code: 'server-x.hi', params: { name: '[Khách] An', ownerName: 'Bi' } })).toBe('An and Bi');
  });
  it('the menu pack covers the keys mp-integration and the menu card read', () => {
    setLang('en');
    for (const k of ['menu.play', 'menu.retry', 'menu.joining', 'menu.lockAndPlay', 'auth.userRule', 'net.cardTitle', 'settings.language']) {
      expect(t(k)).not.toBe(k);
    }
  });
});

describe('language choice', () => {
  const known = ['vi', 'en'];
  it('?lang= wins, then the saved choice, then the browser', () => {
    expect(chooseLang(known, { query: 'en', saved: 'vi', browser: ['vi'] })).toBe('en');
    expect(chooseLang(known, { query: 'xx', saved: 'en', browser: ['vi'] })).toBe('en');
    expect(chooseLang(known, { saved: 'auto', browser: ['en-US', 'vi-VN'] })).toBe('vi');
    expect(chooseLang(known, { saved: 'auto', browser: ['fr-FR'] })).toBe('en');
    expect(chooseLang(known, { saved: 'auto', browser: [] })).toBe('en');
    expect(chooseLang(known, { saved: 'zz', browser: ['de'] })).toBe('en');
  });
  it('a language added as a folder of files is picked by its browser code', () => {
    expect(chooseLang(['vi', 'en', 'fr'], { saved: 'auto', browser: ['fr-CA', 'en'] })).toBe('fr');
  });
  it('the picker lists each language by its own name, locale and number marks follow the language', () => {
    expect(languages().map(l => l.code)).toEqual(['vi', 'en']);
    expect(languages().map(l => l.name)).toEqual(['Tiếng Việt', 'English']);
    expect(localeOf()).toBe('vi-VN');
    setLang('en');
    expect(localeOf()).toBe('en-US');
    expect(marksOf()).toEqual({ decimal: '.', group: ',' });
  });
});
