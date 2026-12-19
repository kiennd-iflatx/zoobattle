/**
 * One look system (docs/claude/ui-arch.md section 16): every look value of the whole game is a token.
 * In ANY client stylesheet outside the tokens files there must be no raw font-size, font-weight, colour, radius,
 * px margin/padding/gap, z-index number or transition/animation duration (var(...) and calc over var(...) are fine).
 * Screen-size rules (.scr-* and size @media) in the pack's features/*.css may not grow beyond the listed
 * exceptions: a new screen takes its size from the shared tokens / kit (ui2/breakpoints.css), not from its own rules.
 * Look at scripts/qa/look-audit.mjs for a per-file table.
 */
const fs = require('fs');
const path = require('path');
const { TOKEN_FILES, EXCEPT, rawValues, screenRules, walk } = require('../../../scripts/qa/look-scan.cjs');

const ROOT = path.join(__dirname, '..', '..', '..');
const sheets = walk(path.join(ROOT, 'client', 'src'), ['.css']).map((f) => ({ f, rel: path.relative(ROOT, f) }))
  .filter((x) => !TOKEN_FILES.has(x.rel) && !EXCEPT[x.rel]);

/** Screen-size rules that stay in a screen's own CSS today (count per file). Only down; remove a number when it falls. */
const SCREEN_RULE_EXCEPTIONS = {
  'challenge.css': 5, 'duelend.css': 10, 'duelhelp.css': 1, 'duellose.css': 5, 'flags.css': 12, 'gamebooth.css': 14,
  'hud.css': 1, 'hunt.css': 20, 'huntmap.css': 21, 'mybeasts.css': 18, 'playtogether.css': 8, 'plazamap.css': 14,
  'racelobby.css': 1, 'raceresult.css': 3, 'startcard.css': 4, 'tease.css': 14, 'touchcard.css': 9, 'wardrobe.css': 1,
};

describe('look lint: one token system for the whole game', () => {
  test('no raw font size, weight, colour, radius, spacing, z-index or duration outside the tokens files', () => {
    const bad = [];
    for (const { f, rel } of sheets) {
      for (const x of rawValues(fs.readFileSync(f, 'utf8'), rel)) bad.push(`${rel}:${x.line} ${x.cat}  ${x.prop}: ${x.value}`);
    }
    expect(bad.slice(0, 40)).toEqual([]);
  });

  test('the type roles exist and every size is read from them', () => {
    const tok = fs.readFileSync(path.join(ROOT, 'client/src/ui-packs/v1/tokens.css'), 'utf8');
    for (const r of ['title', 'title-side', 'section', 'number-big', 'row', 'button', 'num', 'body', 'label', 'caption', 'hint', 'badge', 'display-s', 'display-m', 'display-l']) {
      if (r !== 'hint') expect(tok).toMatch(new RegExp('--ty-' + r + '-fs\\s*:'));
      expect(tok).toMatch(new RegExp('--ty-' + r + ':\\s'));
    }
    // desk text never grows with the window: no vw/vh in the .scr-desk size tokens
    const desk = tok.slice(tok.indexOf('.scr-desk {'), tok.indexOf('.scr-phone {'));
    expect(desk).not.toMatch(/--ty-[a-z-]+-fs:[^;]*v[wh]/);
  });

  test('screen-size rules in the pack features do not grow', () => {
    const over = [];
    for (const f of walk(path.join(ROOT, 'client/src/ui-packs/v1/features'), ['.css'])) {
      const name = path.basename(f);
      const n = screenRules(fs.readFileSync(f, 'utf8'), f);
      if (n > (SCREEN_RULE_EXCEPTIONS[name] || 0)) over.push(`${name}: ${n} > ${SCREEN_RULE_EXCEPTIONS[name] || 0}`);
    }
    expect(over).toEqual([]);
  });
});
