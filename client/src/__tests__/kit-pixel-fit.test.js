/** Kit rules for pictures in card faces (jsdom cannot lay out, so the rules themselves are pinned): a whole-pixel star, a wrapped sprite that fills the art box. */
import fs from 'fs';
import path from 'path';

const css = (f) => fs.readFileSync(path.join(__dirname, '..', 'ui2', f), 'utf8');

test('a star cell is a whole pixel size (equal stars) and the ring pill has air at its ends', () => {
  const kit = css('kit.css');
  expect(kit).toMatch(/\.ui-star \{ width: round\(1em, var\(--ui-px\)\); height: round\(1em, var\(--ui-px\)\); \}/);
  expect(kit).toMatch(/\.ui-stars\.is-ring \{ padding: 0 var\(--ui-space-1\); \}/);
});
test('the card art box also sizes a sprite inside a wrapper (a lazy holder), not only a direct child', () => {
  expect(css('beast.css')).toMatch(/\.ui-bc-art > :where\(span, div\) > \.pix \{ width: auto; height: 100%; aspect-ratio: 1; \}/);
});
