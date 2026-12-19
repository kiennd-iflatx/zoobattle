// Locks the ui2 cascade rules in docs/claude/ui-arch.md. Scans client/src/ui2/**/*.css
// and, later, any stylesheet that opens @layer ui-features.
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '../../..');
const UI2 = path.join(ROOT, 'client/src/ui2');
const CLIENT = path.join(ROOT, 'client/src');
const PACKS = path.join(CLIENT, 'ui-packs');
const STYLES = path.join(CLIENT, 'styles/index.css');

const VARS = ['--bar-h', '--cl-h', '--cl-w', '--m', '--dock-up', '--vw', '--z5-top'];
const LAYOUT = '(?:width|height|top|left|margin(?:-[a-z]+)?|padding(?:-[a-z]+)?)';
const COLOUR = /#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})\b|\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch)\s*\(|\bcolor\s*\(/;
const SHELL = /\.ui-[a-z0-9_-]*/;

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? walk(p) : [p];
  });
}

function strip(css) {
  return css.replace(/\/\*[\s\S]*?\*\//g, '');
}

function braceBlock(css, open) {
  let depth = 0;
  for (let i = open; i < css.length; i++) {
    if (css[i] === '{') depth++;
    else if (css[i] === '}') {
      depth--;
      if (depth === 0) return css.slice(open, i + 1);
    }
  }
  return css.slice(open);
}

function roleOf(file, css) {
  const base = path.basename(file);
  if (base === 'tokens.css' && file.startsWith(PACKS)) return 'tokens';
  if (file.startsWith(UI2) && !['base.css', 'index.css'].includes(base)) return 'skeleton';
  if (file.startsWith(PACKS) && /@layer\s+ui-features\s*\{/.test(css)) return 'feature';
  if (file.startsWith(PACKS) && /@layer\s+ui-components\s*\{/.test(css)) return 'look';
  return 'other';
}

function sizeMedia(css) {
  const hits = [];
  const re = /@media\b([^{]*)\{/g;
  let m;
  while ((m = re.exec(css))) {
    if (new RegExp('(?:min-|max-)?(?:width|height)\\s*:').test(m[1])) hits.push(m[1].trim().slice(0, 80));
  }
  return hits;
}

function transitionHits(css) {
  const hits = [];
  const re = new RegExp('(?:^|[{;])\\s*transition(?:-property)?\\s*:\\s*([^;}+]+)', 'g');
  const bad = new RegExp('\\b' + LAYOUT + '\\b');
  let m;
  while ((m = re.exec(css))) {
    if (bad.test(m[1])) hits.push(m[1].trim().slice(0, 80));
  }
  return hits;
}

function rawPx(css) {
  const hits = [];
  const re = /(?:^|[{;}])\s*([a-z-]+)\s*:\s*([^;{}]+)/gi;
  let m;
  while ((m = re.exec(css))) {
    if (/(?<![\d.])[1-9]\d*px\b/.test(m[2])) hits.push((m[1] + ':' + m[2]).trim().slice(0, 80));
  }
  return hits;
}

function keyframeHits(css) {
  const hits = [];
  const re = /@keyframes\b/g;
  const bad = new RegExp('(?:^|[{;])\\s*' + LAYOUT + '\\s*:', 'm');
  let m;
  while ((m = re.exec(css))) {
    const open = css.indexOf('{', m.index);
    if (open < 0) continue;
    const body = braceBlock(css, open);
    if (bad.test(body)) hits.push(body.slice(0, 60).replace(/\s+/g, ' '));
  }
  return hits;
}

function sheets() {
  const ui2 = walk(UI2).filter((f) => f.endsWith('.css'));
  const packs = fs.existsSync(PACKS) ? walk(PACKS).filter((f) => f.endsWith('.css')) : [];
  return [...ui2, ...packs].map((file) => {
    const css = strip(fs.readFileSync(file, 'utf8'));
    return { file, rel: path.relative(ROOT, file), css, role: roleOf(file, css) };
  });
}

describe('ui2 architecture lint', () => {
  const files = sheets();

  test('the seven JS-read variables are declared', () => {
    const all = files.filter((f) => f.role === 'tokens').map((f) => f.css).join('\n');
    const missing = VARS.filter((name) => !new RegExp('(?<![\\w-])' + name.replace(/-/g, '\\-') + '\\s*:').test(all));
    expect(missing).toEqual([]);
  });

  test('screen classes and a 40px touch target live in the tokens', () => {
    const tokens = files.find((f) => f.role === 'tokens');
    expect(tokens).toBeTruthy();
    for (const c of ['.scr-phone', '.scr-low', '.scr-tab', '.scr-desk']) expect(tokens.css).toContain(c);
    const touches = [...files.map((f) => f.css).join('\n').matchAll(/--ui-touch\s*:\s*([^;]+)/g)].map((m) => m[1].trim());
    expect(touches.length).toBeGreaterThan(0);
    expect(touches.every((v) => v === '40px')).toBe(true);
  });

  test('styles/index.css declares the layer order, then imports ui2, before the old sheets', () => {
    const css = fs.readFileSync(STYLES, 'utf8');
    const order = css.indexOf('@layer ui-legacy, ui-tokens, ui-legacy-metrics, ui-base, ui-components, ui-features;');
    const imp = css.indexOf("@import '../ui2/index.css';");
    const fonts = css.indexOf('fonts.css');
    expect(order).toBeGreaterThanOrEqual(0);
    expect(order).toBeLessThan(imp);
    expect(imp).toBeLessThan(fonts);
  });

  test('no banned constructs, and feature CSS does not restyle ui- shells', () => {
    const bad = [];
    for (const f of files) {
      const where = (why) => bad.push(`${f.rel}: ${why}`);
      if (f.css.includes('!important')) where('!important');
      if (f.role !== 'tokens' && COLOUR.test(f.css)) where('colour outside tokens.css');
      if (f.role !== 'tokens') {
        for (const px of rawPx(f.css)) where('px outside tokens.css (' + px + ')');
      }
      if (f.role !== 'tokens' && f.role !== 'skeleton' && f.role !== 'look') {
        for (const q of sizeMedia(f.css)) where(`@media size (${q})`);
      }
      if (/(^|[\s>+~,}])(html|body)\b[^{};]*:has\s*\(/.test(f.css)) where(':has() on html/body');
      if (/\bblur\s*\(/.test(f.css) || /backdrop-filter\s*:/.test(f.css)) where('blur or backdrop-filter');
      for (const t of transitionHits(f.css)) where(`transition on layout (${t})`);
      for (const t of keyframeHits(f.css)) where(`animation on layout (${t})`);
      if (f.role === 'feature' && SHELL.test(f.css)) where('feature rule targets a ui- shell');
    }
    expect(bad).toEqual([]);
  });

  test('skeleton CSS has no colour, border, font, shadow or background', () => {
    const skin = /(?:^|[{;])\s*(?:color|background(?:-color|-image)?|border(?:-(?:top|right|bottom|left|width|style|color|radius))?|border-radius|box-shadow|text-shadow|font(?:-family|-size|-weight|-style)?|outline(?:-color)?)\s*:/i;
    const bad = [];
    for (const f of files) {
      if (!f.file.startsWith(UI2) || path.basename(f.file) === 'index.css') continue;
      if (skin.test(f.css)) bad.push(f.rel);
    }
    expect(bad).toEqual([]);
  });
});

describe('pack tokens', () => {
  const { chainOf, tokenNames, mergedTokenNames, missingTokens } = require('../ui-packs/resolve.js');
  const v1 = fs.readFileSync(path.join(PACKS, 'v1/tokens.css'), 'utf8');
  const need = tokenNames(v1);

  test('extends loads the base first and the merged set covers every v1 token', () => {
    const packs = { v1: { id: 'v1', files: ['tokens.css'] }, tiny: { id: 'tiny', extends: 'v1', files: ['tokens.css'] } };
    expect(chainOf(packs, 'tiny')).toEqual(['v1', 'tiny']);
    expect(chainOf(packs, 'no-such-pack')).toEqual(['v1']);
    const have = mergedTokenNames(['v1', 'tiny'], { v1, tiny: '--ui-ink: #112233;' });
    expect([...missingTokens(need, have)]).toEqual([]);
  });

  test('a pack that skips v1 and names one token does not cover v1', () => {
    const have = mergedTokenNames(['only'], { only: '--ui-ink: #112233;' });
    expect(missingTokens(need, have).length).toBeGreaterThan(0);
  });
});

describe('data-ui names', () => {
  function declared() {
    const names = {};
    const dir = path.join(UI2, 'ref-names');
    for (const f of fs.readdirSync(dir)) {
      if (!f.endsWith('.js')) continue;
      const src = fs.readFileSync(path.join(dir, f), 'utf8');
      const re = /^\s*(?:['"]([a-z0-9-]+)['"]|([a-z0-9-]+))\s*:\s*['"](one|many)['"]/gm;
      let m;
      while ((m = re.exec(src))) {
        const name = m[1] || m[2];
        if (names[name]) throw new Error('declared twice: ' + name);
        names[name] = m[3];
      }
    }
    return names;
  }

  test('every data-ui name used in client code is declared once', () => {
    const names = declared();
    const used = new Set();
    const re = /(?:uiRef|uiRefAll)\(\s*['"]([a-z0-9-]+)['"]|dataset\.ui\s*=\s*['"]([a-z0-9-]+)['"]|(?:^|[,{])\s*(?:ui|closeUi)\s*:\s*['"]([a-z0-9-]+)['"]/gm;
    for (const file of walk(CLIENT)) {
      if (!/\.(js|ts)$/.test(file) || file.includes(`${path.sep}__tests__${path.sep}`) || file.endsWith('gallery.js')) continue;
      const src = fs.readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
      let m;
      while ((m = re.exec(src))) used.add(m[1] || m[2] || m[3]);
    }
    const missing = [...used].filter((name) => !names[name]);
    expect(missing).toEqual([]);
    expect(Object.keys(names).length).toBeGreaterThan(0);
  });
});

describe('ui2 builder text', () => {
  const BANNED = /^(?:Back|Close|Button|Info|Locked|Nothing here yet)$/;
  const FILES = ['button.js', 'panel.js', 'controls.js', 'widgets.js', 'tiles.js', 'list.js', 'tabs.js', 'card.js', 'label.js', 'anchor.js'];

  function stripJs(src) {
    return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"/])\/\/.*$/gm, '$1');
  }

  test('builders have no default player text', () => {
    const bad = [];
    for (const name of FILES) {
      const src = stripJs(fs.readFileSync(path.join(UI2, name), 'utf8'));
      const re = /(['"`])([^'"`\n]*)\1/g;
      let m;
      while ((m = re.exec(src))) {
        const text = m[2];
        if (BANNED.test(text) || (/[A-Za-z]/.test(text) && text.includes(' '))) bad.push(name + ': ' + JSON.stringify(text));
      }
    }
    expect(bad).toEqual([]);
  });
});

describe('feature folders', () => {
  test('no CSS in a feature folder, and ui-features only inside a pack', () => {
    const css = walk(CLIENT).filter((f) => f.endsWith('.css'));
    const layered = css.filter((f) => /@layer\s+ui-features\s*\{/.test(strip(fs.readFileSync(f, 'utf8'))));
    expect(layered.filter((f) => !f.startsWith(PACKS))).toEqual([]);
    expect(fs.existsSync(path.join(CLIENT, 'styles/features/settings.css'))).toBe(false);
    expect(fs.existsSync(path.join(UI2, 'tokens.css'))).toBe(false);
  });
});
