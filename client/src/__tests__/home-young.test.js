/** NANA-LIVE-DEV §1: the home's young animals each keep near an adult of their kind, shared out, same space first. */
import { linkYoung } from '../game/homestead/young.js';

const an = (type, follows, x, sp) => ({ type, def: { follows }, sp, g: { position: { x, z: 0 } } });

test('chicks share out the hens of their space; a piglet with no pig in its space takes the nearest pig', () => {
  const yard = {}, pen = {};
  const h1 = an('chicken', null, 0, yard), h2 = an('chicken', null, 10, yard), far = an('chicken', null, 1, pen);
  const c = [an('chick', 'chicken', 0.5, yard), an('chick', 'chicken', 1, yard), an('chick', 'chicken', 9, yard)];
  const pig = an('pig', null, 5, pen), piglet = an('piglet', 'pig', 0, yard), duckling = an('duckling', 'duck', 0, yard);
  linkYoung([h1, h2, far, ...c, pig, piglet, duckling]);
  expect(c.map(x => x.follow)).toEqual([h1, h2, h2]); // nearest first, then whoever leads fewest
  expect(c.every(x => x.follow.sp === yard)).toBe(true);
  expect(piglet.follow).toBe(pig);
  expect(duckling.follow).toBeUndefined(); // no duck in the home: it wanders on its own
  expect(h1.follow).toBeUndefined();
});
