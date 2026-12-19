import { kindOf, groupBag, showKindTabs, likedBy } from '../ui/home-bag-rules.js';

const crops = {
  veg_bed: { items: { carrot: 'carrot', cabbage: 'cabbage' } },
  field: { items: { wheat: 'wheat', maize: 'corn' } },
  tree: { items: { apple: 'apple' } },
  mill: { wheat: 'grain' },
};

test('kinds come from the yard pieces, a mill product follows its source', () => {
  expect(kindOf('carrot', crops)).toBe('veg');
  expect(kindOf('corn', crops)).toBe('grain');
  expect(kindOf('grain', crops)).toBe('grain');
  expect(kindOf('apple', crops)).toBe('fruit');
  expect(kindOf('fish', crops)).toBe('other');
});

test('groups: most things first, biggest count first inside', () => {
  const g = groupBag([['carrot', 3], ['corn', 20], ['cabbage', 9], ['wheat', 1]], crops);
  expect(g.map(x => x.kind)).toEqual(['grain', 'veg']);
  expect(g[1].items).toEqual([['cabbage', 9], ['carrot', 3]]);
});

test('kind tabs need 2 kinds', () => {
  expect(showKindTabs(1)).toBe(false);
  expect(showKindTabs(2)).toBe(true);
  expect(showKindTabs(4)).toBe(true);
});

test('likedBy lists each home species once', () => {
  const species = { rabbit: { favorite: ['carrot'] }, cow: { favorite: ['wheat'] } };
  expect(likedBy('carrot', [{ species: 'rabbit' }, { species: 'rabbit' }, { species: 'cow' }], species)).toEqual(['rabbit']);
});
