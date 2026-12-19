/** The 8 Cà khịa cups (game/trophy/models.js): every trophy of game-data trophy.items is drawn, each one merged mesh of toon boxes. */
import gameData from '@shared/game-data';
import { buildTrophy } from '../game/trophy/models.js';

describe('the Cà khịa cups', () => {
  const ids = Object.keys(gameData.trophy.items).filter(id => id.startsWith('cup_khia_'));
  it('are 8, each drawn as one mesh on its plinth', () => {
    expect(ids.length).toBe(8);
    for (const id of ids) {
      const t = buildTrophy(id);
      if (!t) throw new Error(`FAIL ${id}: saw null expected a model`);
      expect(t.top).toBeGreaterThan(0.5);
      let meshes = 0;
      t.g.traverse(o => { if (o.isMesh) meshes++; });
      expect(meshes).toBe(1);
    }
  });
  it('every trophy of the data has a model', () => {
    const missing = Object.keys(gameData.trophy.items).filter(id => !buildTrophy(id));
    expect(missing).toEqual([]);
  });
});
