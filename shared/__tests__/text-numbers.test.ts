import fs from 'node:fs';
import path from 'node:path';
import gameData from '../game-data.ts';
import { textNumber } from '../text-numbers.ts';
import { createI18n, interpolate } from '../i18n-core.ts';

const ROOT = path.join(__dirname, '../i18n');

describe('textNumber: the numbers that used to be typed into texts, read from game-data (same values as before)', () => {
  const cases: [string, unknown][] = [
    ['hungerMax', 100], ['friendMax', 100], ['mergeCount', 3], ['leagueGroup', 30],
    ['stopsRange', '6–7'], ['powerGuest', 100], ['powerMax', 150], ['rollLevels', '10, 20, 30…'], ['cardStars', 5], ['wildStars', 3],
    ['calendarDays', 7], ['dayMin', 90], ['referralLevel', 5], ['resetUtcHour', 0],
  ];
  test.each(cases)('%s', (name, want) => { expect(textNumber(name, gameData)).toBe(want); });
  test('an unknown name is undefined (the gap stays visible)', () => {
    expect(textNumber('nope', gameData)).toBeUndefined();
    expect(textNumber('constructor', gameData)).toBeUndefined();
  });
  test('a changed data value follows at once (no rebuild: the text asks when it is shown)', () => {
    const g = JSON.parse(JSON.stringify(gameData));
    g.raid.stars.mergeCount = 4;
    g.league.groupSize = 20;
    expect(textNumber('mergeCount', g)).toBe(4);
    expect(textNumber('leagueGroup', g)).toBe(20);
    const i = createI18n({ packs: { vi: { a: 'Đủ {mergeCount} con, nhóm {leagueGroup}' } }, ambient: n => textNumber(n, g) });
    expect(i.t('a')).toBe('Đủ 4 con, nhóm 20');
    expect(i.t('a', { mergeCount: 9 })).toBe('Đủ 9 con, nhóm 20'); // a passed param wins
  });
  test('interpolate without an ambient keeps its old behaviour', () => {
    expect(interpolate('a {x} {y}', { x: 1 })).toBe('a 1 {y}');
  });
});

describe('the packs', () => {
  test('the texts that carried a typed number now ask for it (vi and en)', () => {
    const need: [string, string, string][] = [
      ['racep', 'how2', 'stopsRange'], ['hud', 'dcDay', 'dayMin'], ['server-player', 'noRolls', 'rollLevels'],
    ];
    for (const lang of ['vi', 'en']) for (const [f, k, name] of need) {
      const pack = JSON.parse(fs.readFileSync(path.join(ROOT, lang, f + '.json'), 'utf8')) as Record<string, string>;
      expect(`${lang}/${f}.${k}: ${pack[k]}`).toContain('{' + name + '}');
    }
  });
  test('the day text no longer says 20 minutes: it is derived (DAY_MS is 90 minutes)', () => {
    const vi = JSON.parse(fs.readFileSync(path.join(ROOT, 'vi/hud.json'), 'utf8')) as Record<string, string>;
    expect(interpolate(vi.dcDay, {}, n => textNumber(n, gameData))).toBe('1 ngày trong game = 90 phút');
  });
});
