import gameData from '@shared/game-data';
import { rungTrack, actionFor, ownedLines, stampLine, lockLines } from '../ui/species-profile-rules.js';

const D = gameData;
const common = Object.keys(D.species).find(id => D.species[id].rarity === 'common' && (D.exhibits || []).some(e => (e.species || []).includes(id)));
const red = Object.keys(D.raid.species).find(id => D.species[id]);

describe('Hồ sơ loài rules', () => {
  it('the track shows Gặp, Kết thân, Sở hữu, and Quý only for a Red List species', () => {
    expect(rungTrack({}, common, D).map(r => r.id)).toEqual(['met', 'friend', 'own']);
    expect(rungTrack({}, red, D).map(r => r.id)).toEqual(['met', 'friend', 'own', 'quy']);
  });

  it('marks the rungs done and the one that is next', () => {
    const t = rungTrack({ met: [common], friendship: { [common]: 3 } }, common, D);
    expect(t.map(r => [r.id, r.done, r.next])).toEqual([['met', true, false], ['friend', false, true], ['own', false, false]]);
  });

  it('gives each step one button that does something real, or none', () => {
    const env = { penHere: true, home: false, account: true };
    expect(actionFor({ kind: 'walk' }, env)).toEqual({ act: 'walkPen', label: 'Đi tìm' });
    expect(actionFor({ kind: 'feed' }, env).act).toBe('walkPen');
    expect(actionFor({ kind: 'walk' }, { ...env, penHere: false })).toBeNull(); // its line says which zone
    expect(actionFor({ kind: 'box' }, env).act).toBe('boxes');
    expect(actionFor({ kind: 'buy' }, env)).toEqual({ act: 'goHome', label: 'Về nhà nhận nuôi' });
    expect(actionFor({ kind: 'buy' }, { ...env, home: true })).toEqual({ act: 'market', label: 'Mở Chợ thú' });
    expect(actionFor({ kind: 'hatch' }, env).act).toBe('raid');
    expect(actionFor({ kind: 'info' }, env)).toBeNull();
    expect(actionFor(null, env)).toBeNull();
    // a guest has no Hộp quà, Chợ thú or Chuồng Quý to go to
    for (const kind of ['box', 'buy', 'hatch']) expect(actionFor({ kind }, { ...env, account: false })).toBeNull();
  });

  it('lists the animals I keep', () => {
    expect(ownedLines({}, common)).toEqual([]);
    expect(ownedLines({ owned: { [red]: { world: 2, pen: [1, 3] } } }, red)).toEqual(['Ở thế giới: 2 con', 'Chuồng Quý: ★3, ★1']);
    expect(ownedLines({ owned: { [red]: { world: 0, pen: [] } } }, red)).toEqual([]);
  });

  it('says what the Dấu ấn opens', () => {
    const n = D.ladder.own.need[D.species[common].rarity].marks;
    expect(stampLine({}, common, D)).toContain(`Dấu ấn ★${n} mở quyền nhận nuôi`);
    expect(stampLine({ cards: { [common]: { stars: n } } }, common, D)).toContain('đủ để nhận nuôi');
  });

  it('a locked market row has the friendship way and the Dấu ấn way', () => {
    expect(lockLines({ ok: true })).toBeNull();
    expect(lockLines({ ok: false, have: 12, need: 30, needMarks: 1 })).toEqual({ main: 'Kết thân 12/30', alt: 'hoặc Dấu ấn ★1' });
  });
});
