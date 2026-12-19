/**
 * The 🎮 games card rules (ui/games-card-rules.js): the card, the picker tiles, landing, "Cách chơi", the seen list.
 * (The comparison with the old hide-panel.js decisions was a migration check and is gone.)
 */
import { cardView, tileOrder, landing, seenList, lobbyStatus } from '../ui/games-card-rules.js';

describe('games card', () => {
  it('a card for any game that is switched on', () => {
    const v = cardView({ sections: [{ id: 'x', enabled: () => true }], lobbyOpen: true, online: true, invitesOn: true });
    expect(v.visible).toBe(true);
    const off = cardView({ sections: [{ id: 'x', enabled: () => false }], lobbyOpen: true, online: true, invitesOn: true });
    expect(off.visible).toBe(false);
  });
});

describe('a mount skill that eats a bag item (race chooser)', () => {
  const { skillNeed } = require('../ui/games-card-rules.js');
  const gameData = require('../../../shared/game-data');
  const ctx = (have) => ({ items: gameData.items, have, shop: gameData.shop.items });

  it('warns when the bag has none, says where to buy it, from the skill data (no mount named)', () => {
    const needs = Object.entries(gameData.race.mounts).filter(([, m]) => m.skill && m.skill.item);
    expect(needs.length).toBeGreaterThan(0); // the panda's bamboo today
    for (const [, m] of needs) {
      const it = gameData.items[m.skill.item];
      const none = skillNeed(m.skill, ctx(0));
      expect(none.lacking).toBe(true);
      expect(none.text).toContain(it.name);
      expect(none.text).toContain('chưa có');
      if (gameData.shop.items.includes(m.skill.item)) expect(none.text).toContain('Cửa hàng Zoo');
      expect(skillNeed(m.skill, ctx(3))).toEqual({ text: expect.stringContaining('bạn có 3'), lacking: false });
    }
  });

  it('says nothing for a skill that needs nothing', () => {
    expect(skillNeed(gameData.race.mounts.zebra.skill, ctx(0))).toBeNull();
    expect(skillNeed(null, ctx(0))).toBeNull();
    expect(skillNeed({ item: 'no_such_item' }, ctx(0))).toBeNull();
  });
});

describe('the 🎮 picker and game screens (two levels)', () => {
  const t = (id, tone, order) => ({ id, order, status: { text: id, tone } });

  it('tiles: mine, then open lobbies, then rounds on, then idle, dimmed last; by order within a tone', () => {
    const tiles = [t('a', 'off', 10), t('b', 'open', 20), t('c', 'join', 30), t('d', 'live', 40), t('e', 'wait', 15), t('f', 'mine', 50), t('g', 'join', 5)];
    expect(tileOrder(tiles).map(x => x.id)).toEqual(['f', 'g', 'c', 'd', 'e', 'b', 'a']);
    expect(tiles.map(x => x.id)).toEqual(['a', 'b', 'c', 'd', 'e', 'f', 'g']); // a copy, not sorted in place
  });

  it('tiles: an unknown tone stands with the idle ones, a missing order last, same order keeps the list order', () => {
    const tiles = [t('x', 'weird'), t('y', 'open', 1), t('z', 'open'), t('w', 'off', 1)];
    expect(tileOrder(tiles).map(x => x.id)).toEqual(['y', 'x', 'z', 'w']);
  });

  it('landing: the game I am in wins, then the one asked for when this room has it, else the picker', () => {
    const tiles = [t('race', 'join'), t('arena', 'open')];
    expect(landing({ tiles, asked: null })).toBe(null);
    expect(landing({ tiles, asked: 'race' })).toBe('race');
    expect(landing({ tiles, asked: 'concert' })).toBe(null); // not offered here
    expect(landing({ tiles: [...tiles, t('hide', 'mine')], asked: 'race' })).toBe('hide');
  });

  it('the stored list of seen games survives anything stored there', () => {
    expect(seenList('["arena","race"]')).toEqual(['arena', 'race']);
    expect(seenList(null)).toEqual([]);
    expect(seenList('{oops')).toEqual([]);
    expect(seenList('{"a":1}')).toEqual([]);
    expect(seenList('["a",3,null]')).toEqual(['a']);
  });

  it('a lobby game\'s chip: in it, open lobby, round on, then why it cannot be opened, else its idle line', () => {
    const base = { phase: 'idle', running: ['racing'], players: 3, max: 8, guest: false, booth: true, idle: '2–8 người', live: 'Đang đua' };
    expect(lobbyStatus({ ...base, mine: true, phase: 'racing' })).toEqual({ text: 'Bạn đang chơi', tone: 'mine' });
    expect(lobbyStatus({ ...base, phase: 'invite' })).toEqual({ text: 'Đang mở phòng · 3/8 người', tone: 'join' });
    expect(lobbyStatus({ ...base, phase: 'countdown', max: 0 })).toEqual({ text: 'Đang mở phòng · 3 người', tone: 'join' });
    expect(lobbyStatus({ ...base, phase: 'racing' })).toEqual({ text: 'Đang đua', tone: 'live' });
    // A lobby open at night or for a guest is still joined: only opening one waits
    expect(lobbyStatus({ ...base, phase: 'invite', guest: true, pauseWait: 5 }).tone).toBe('join');
    expect(lobbyStatus({ ...base, guest: true, pauseWait: 5 })).toEqual({ text: 'Đăng nhập để mở', tone: 'off' });
    expect(lobbyStatus({ ...base, pauseWait: 5, booth: false })).toEqual({ text: 'Sau Đêm Nhạc', tone: 'off' });
    expect(lobbyStatus({ ...base, booth: false })).toEqual({ text: 'Cần Quầy trò chơi', tone: 'off' });
    expect(lobbyStatus(base)).toEqual({ text: '2–8 người', tone: 'open' });
  });
});
