/** Where a food is got at home (game/food-source.js): from game data only. */
import gameData from '@shared/game-data';
import { foodSource, cropPlot, edgeOf } from '../game/food-source.js';

const plot = (item, untils, rect = [0, 0, 4, 4]) => ({ item, rect, refs: untils.map(until => ({ until })) });

describe('food source', () => {
  it('names the place of each kind of food', () => {
    expect(foodSource('corn')).toMatchObject({ type: 'crop', kinds: ['field'] });
    expect(foodSource('carrot')).toMatchObject({ type: 'crop', kinds: ['veg_bed'] });
    expect(foodSource('apple')).toMatchObject({ type: 'crop', kinds: ['tree'] });
    expect(foodSource('hen_egg')).toEqual({ type: 'produce', kind: 'egg' });
    expect(foodSource('cow_milk')).toEqual({ type: 'produce', kind: 'milk' });
    const stallOnly = gameData.plaza.stall.items.find(id => !foodSource(id, { ...gameData, plaza: { stall: { items: [] } } }));
    expect(foodSource(stallOnly)).toEqual({ type: 'stall' });
    expect(foodSource('no_such_food')).toBeNull();
  });

  it('goes to the nearest plot of that crop with something ripe', () => {
    const near = plot('corn', [0], [0, 0, 2, 2]), far = plot('corn', [0], [20, 0, 22, 2]), carrot = plot('carrot', [0], [1, 1, 2, 2]);
    expect(cropPlot([far, carrot, near], 'corn', 100, { x: 1, z: 5 }).plot).toBe(near);
    expect(cropPlot([far, carrot, near], 'carrot', 100, { x: 30, z: 5 }).plot).toBe(carrot);
  });

  it('skips a growing plot for a ripe one, and says the wait when none is ripe', () => {
    const growing = plot('corn', [500, 700], [0, 0, 2, 2]), ripe = plot('corn', [900, 50], [20, 0, 22, 2]);
    expect(cropPlot([growing, ripe], 'corn', 100, { x: 0, z: 0 }).plot).toBe(ripe);
    expect(cropPlot([growing], 'corn', 100, { x: 0, z: 0 })).toEqual({ wait: 400 });
    expect(cropPlot([growing], 'wheat', 100, { x: 0, z: 0 })).toBeNull();
  });

  it('stands at the nearest edge of the plot', () => {
    expect(edgeOf([0, 0, 4, 4], { x: 9, z: 2 })).toEqual({ x: 4, z: 2 });
    expect(edgeOf([0, 0, 4, 4], { x: 2, z: 2 })).toEqual({ x: 2, z: 2 });
  });
});
