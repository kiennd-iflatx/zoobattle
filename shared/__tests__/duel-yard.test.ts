import gameData from '../game-data';
import { habitatOf, waterRectOf, yardSuits, checkYard, isOrdinary } from '../duel/yard.ts';
import { checkHomes } from '../duel/homes.ts';

const G = gameData as never;
const pieces = (gameData as unknown as { homestead: { pieces: { kind: string; rects?: [number, number, number, number][] }[] } }).homestead.pieces;

describe('yard habitats (game-data duel.back.water)', () => {
  test('the data passes its startup check', () => {
    expect(checkYard(G)).toEqual([]);
    expect(checkHomes(G).filter(b => /back/.test(b))).toEqual([]);
  });
  test('shore species swim and walk, fish are water, whales and sharks need the sea, the rest is land', () => {
    expect(habitatOf(G, 'penguin')).toBe('shore');
    expect(habitatOf(G, 'walrus')).toBe('shore');
    expect(habitatOf(G, 'clownfish')).toBe('water');
    expect(habitatOf(G, 'dolphin')).toBe('sea');
    expect(habitatOf(G, 'lion')).toBe('land');
    expect(habitatOf(G, 'thanh_long')).toBe('land'); // a Linh Thú is not a zoo species
    expect(isOrdinary(G, 'lion')).toBe(true);
    expect(isOrdinary(G, 'thanh_long')).toBe(false);
  });
  test('every aquatic species has a habitat that is not land', () => {
    const species = (gameData as unknown as { species: Record<string, { aquatic?: boolean }> }).species;
    for (const [id, row] of Object.entries(species)) if (row.aquatic) expect(habitatOf(G, id)).not.toBe('land');
  });
  test('the yard water is looked up from the homestead pieces, inset by the margin', () => {
    const r = waterRectOf(G, pieces)!;
    expect(r).not.toBeNull();
    const any = pieces.filter(p => p.kind === 'water').flatMap(p => p.rects || []).some(([x1, z1, x2, z2]) => r[0] >= x1 && r[1] >= z1 && r[2] <= x2 && r[3] <= z2);
    expect(any).toBe(true);
  });
  test('no water, or water too narrow: the water animals stay away; land animals always come; sea never', () => {
    expect(waterRectOf(G, [])).toBeNull();
    expect(waterRectOf(G, [{ kind: 'water', rects: [[0, 0, 2, 40]] }])).toBeNull(); // 2 m wide, 0.7 m banks each side
    expect(yardSuits('shore', null)).toBe(false);
    expect(yardSuits('water', null)).toBe(false);
    expect(yardSuits('land', null)).toBe(true);
    expect(yardSuits('sea', [0, 0, 9, 9])).toBe(false);
    expect(yardSuits('water', [0, 0, 9, 9])).toBe(true);
  });
});
