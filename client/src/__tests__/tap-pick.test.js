import { drawn, solidHit, petsPickable, bodyDist, nearestStruck, PET_ROOM_MAX } from '../game/tap-pick.js';

const tree = (...vis) => vis.reduce((parent, visible) => ({ visible, parent }), null);
describe('tap-pick', () => {
  it('a model hidden anywhere up its chain is not drawn', () => {
    expect(drawn(tree(true, true))).toBe(true);
    expect(drawn(tree(true, false, true))).toBe(false);
  });
  it('a hit counts only on a drawn, visible, not-fading mesh', () => {
    const mesh = (o, mat) => ({ object: { visible: true, parent: o, material: mat } });
    expect(solidHit(mesh(null, { opacity: 1 }))).toBe(true);
    expect(solidHit(mesh({ visible: false }, { opacity: 1 }))).toBe(false);
    expect(solidHit(mesh(null, { opacity: 0.1, transparent: true }))).toBe(false);
    expect(solidHit(mesh(null, { visible: false, opacity: 1 }))).toBe(false);
  });
  it('companion beasts of others are pickable only in a room that is not crowded', () => {
    expect(petsPickable(PET_ROOM_MAX)).toBe(true);
    expect(petsPickable(PET_ROOM_MAX + 1)).toBe(false);
  });
  it('the centre ray decides; the offset rays only when it misses', () => {
    const hitAt = d => ({ intersectObject: () => d == null ? [] : [{ distance: d, object: { visible: true, material: { opacity: 1 } } }] });
    expect(bodyDist([hitAt(5), hitAt(2)], {})).toBe(5);
    expect(bodyDist([hitAt(null), hitAt(7)], {})).toBe(7);
    expect(bodyDist([hitAt(null), hitAt(null)], {})).toBe(null);
  });
  it('the nearest struck body wins, none struck is a walk', () => {
    expect(nearestStruck([{ id: 'a', dist: 9 }, { id: 'b', dist: 4 }, { id: 'c', dist: null }])).toBe('b');
    expect(nearestStruck([{ id: 'a', dist: null }])).toBe(null);
  });
});
