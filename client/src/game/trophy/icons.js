/** The pixel pictures of the cups (12×12, the bag's tiles): one shape, each cup its own colours and mark. Registered under `item:<id>` (ui/item-icons.js's table). */
import { ITEM_ICONS } from '../../ui/item-icons.js';

const SHAPE = [
  '..XXXXXXXX..',
  'YYXwXXXXXXYY',
  'Y.XwXFFXXY.Y',
  'Y.XwXFFXXY.Y',
  '.YXXXXXXXYY.',
  '...XXXXXXY..',
  '....XXXXY...',
  '.....YY.....',
  '.....YY.....',
  '....NNNN....',
  '...NNNNNN...',
  '...NNNNNN...',
];
const make = (X, Y, F) => SHAPE.map(r => r.replace(/X/g, X).replace(/Y/g, Y).replace(/F/g, F));

Object.assign(ITEM_ICONS, {
  cup_boss: make('y', 'o', 'r'),
  cup_wild: make('e', 'n', 'K'),
  cup_nemesis: make('v', 'N', 's'),
  cup_herd30: make('g', 'G', 'W'),
  cup_herd60: make('y', 'o', 'g'),
});
