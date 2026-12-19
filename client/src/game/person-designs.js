/**
 * Person designs — the clothes of the pixel-skin person (world.js personModel): a base layer painted on the
 * body, arms and legs, and an optional OUTER LAYER (a box a little bigger than the part, alpha-tested: '.' is
 * see-through) for vests, jackets, smocks, prints, boots. Boys and girls get different silhouettes: boys a
 * straight, broad torso and thicker arms; girls a narrower chest, a waist, and a skirt on some designs.
 * The shirt / pants letters follow `look.shirt` / `look.pants`, so worn clothes (`wear`) still recolour them;
 * `a` / `c` are the design's accents (`look.accent` / `look.accent2`, else the design's own).
 *
 * Grid letters: s shirt · p pants · a accent · c accent 2 · x skin · w cream · k ink · n leather · y gold ·
 * r red · u blue · g green · o orange · m pink. A capital = the same colour one shade darker. `.` = clear.
 * Pictures are drawn as seen from outside, upright; the front of the torso is 14×16 (one pixel ≈ 4.5 cm).
 */
import { SB, gridCell, rowsOf, CLEAR, tone } from './person-skin.js';
import { isGirl } from './face-styles.js';

const FIXED = { w: 0xf4f1ea, k: 0x2b2522, n: 0x7a4b28, y: 0xffd23f, r: 0xd8483c, u: 0x4f8fd8, g: 0x58b05a, o: 0xff8a3d, m: 0xf2a7c3 };

/* ── Small grid builders ─────────────────────────────────────────── */
const fill = (w, h, fn) => Array.from({ length: h }, (_, r) => Array.from({ length: w }, (_, c) => fn(r, c)).join(''));
const rows = (w, h, ch) => fill(w, h, () => ch);
const rep = (h, row) => Array(h).fill(row);

/* ── Base torso (front 14×16, side 8×16, back 14×16) ── */
function baseTorso(d) {
  const front = [];
  const neck = {
    tee: ['ssssSxxxxSssss', 'sssssSSSSsssss'],
    collar: ['sssswwxxwwssss', 'ssssswSSwsssss'],
    polo: ['sssswwxxwwssss', 'sssssswwssssss'],
    peter: ['ssswwwxxwwwsss', 'sssswwSSwwssss'],
  }[d.base || 'tee'];
  front.push(...neck);
  for (let r = 2; r < 12; r++) {
    if (d.base === 'collar') front.push(r % 3 === 0 ? 'ssssssSwssssss' : 'ssssssSsssssss');
    else if (d.base === 'polo' && r < 4) front.push('ssssssSwssssss');
    else if (d.print && r >= 4 && r <= 7) front.push(d.print[r - 4]);
    else if (d.dress && r === 9) front.push('SSSSSSSSSSSSSS');
    else front.push('ssssssssssssss');
  }
  const lower = d.dress ? ['ssssssssssssss', 'ssssssssssssss', 'sssssssSssssss', 'SSSSSSSSSSSSSS']
    : ['SSSSSSSSSSSSSS', d.belt ? 'nnnnnnyynnnnnn' : 'PPPPPPPPPPPPPP', 'pppppppppppppp', 'ppppppPPpppppp'];
  front.push(...lower);
  const sideLow = d.dress ? ['ssssssss', 'ssssssss', 'ssssssss', 'SSSSSSSS'] : ['SSSSSSSS', d.belt ? 'nnnnnnnn' : 'PPPPPPPP', 'pppppppp', 'pppppppp'];
  const side = [...rows(8, 12, 's'), ...sideLow];
  const back = [...rows(14, 12, 's').map((r, i) => (i === 0 ? 'sssSSSSSSSSsss' : r)), ...lower.map(r => r.replace(/y/g, 'n').replace(/PP(?=pppppp$)/, 'pp'))];
  return { front, side, back };
}

const SHELLS = {
  vest: {
    front: ['aaaa......aaaa', 'aaaaccccccaaaa', 'aaaaAccccAaaaa', 'aaaaaAccAaaaaa', 'aAAAaA..AaAAAa', 'aAyAaA..AaAyAa', 'aAAAaA..AaAAAa', 'aaaaaA..Aaaaaa',
      'aaaaaA..Aaaaaa', 'aAAAaA..AaAAAa', 'aAaAaA..AaAaAa', 'aAAAaA..AaAAAa', 'AAAAAA..AAAAAA', 'nnnnnnyynnnnnn', '..............', '..............'],
    side: [...rows(8, 12, 'a'), 'AAAAAAAA', 'nnnnnnnn', '........', '........'],
    back: [...rows(14, 1, 'a'), ...rows(14, 11, 'a').map(r => 'aaaaaaAAaaaaaa'), 'AAAAAAAAAAAAAA', 'nnnnnnnnnnnnnn', '..............', '..............'],
  },
  jersey: {
    front: ['wwww......wwww', ...fill(14, 11, (r, c) => (c === 0 || c === 13 ? 'w' : '.')), 'wwwwwwwwwwwwww', ...rows(14, 3, '.')],
    side: [...fill(8, 12, (r, c) => (c === 3 || c === 4 ? 'w' : '.')), 'wwwwwwww', ...rows(8, 3, '.')],
    back: ['wwwwwwwwwwwwww', '..............', '....wwwwww....', '........ww....', '.......ww.....', '......ww......', '......ww......', '......ww......',
      ...rows(14, 4, '.'), 'wwwwwwwwwwwwww', ...rows(14, 3, '.')],
  },
  argyle: (() => {
    const knit = w => fill(w, 16, (r, c) => (r >= 13 ? '.' : r === 12 ? 'A' : (r + c) % 6 === 0 || (r - c + 60) % 6 === 0 ? 'A' : (r + c) % 6 === 3 && r % 2 ? 'c' : 'a'));
    const front = knit(14).map((row, r) => (r < 4 ? row.slice(0, 4 + r) + '.'.repeat(6 - 2 * r) + row.slice(10 - r) : row));
    return { front, side: knit(8), back: knit(14) };
  })(),
  braces: {
    front: [...rep(11, '...aa....aa...'), '...yy....yy...', 'PPPPPPPPPPPPPP', ...rows(14, 3, 'p')],
    side: [...rows(8, 12, '.'), 'PPPPPPPP', ...rows(8, 3, 'p')],
    back: [...fill(14, 11, (r, c) => (Math.abs(c - 6.5 - (r - 5) * 0.5) < 1 || Math.abs(c - 6.5 + (r - 5) * 0.5) < 1 ? 'a' : '.')), '.....aaaa.....', 'PPPPPPPPPPPPPP', ...rows(14, 3, 'p')],
  },
  flowers: (() => {
    const print = w => fill(w, 16, (r, c) => {
      if (r < 2 || r > 11) return '.';
      const k = (Math.floor(r / 4) * 5 + Math.floor((c + (Math.floor(r / 4) % 2) * 2) / 4) * 3) % 4;
      const cr = 1 + Math.floor(r / 4) * 4, cc = ((Math.floor(r / 4) % 2) * 2 + Math.floor(c / 4) * 4 + 1) % (w + 1);
      if (r === cr && c === cc) return 'y';
      if ((Math.abs(r - cr) + Math.abs(c - cc)) === 1) return k % 2 ? 'w' : 'c';
      return '.';
    });
    return { front: print(14), side: print(8), back: print(14) };
  })(),
  hoodie: {
    front: ['....SSSSSS....', '.....w..w.....', '.....w..w.....', '.....w..w.....', ...rows(14, 4, '.'), '...SSSSSSSS...', '...S......S...', '..S........S..', '..SSSSSSSSSS..',
      'SSSSSSSSSSSSSS', ...rows(14, 3, '.')],
    side: [...rows(8, 12, '.'), 'SSSSSSSS', ...rows(8, 3, '.')],
    back: [...rows(14, 12, '.'), 'SSSSSSSSSSSSSS', ...rows(14, 3, '.')],
  },
  jacket: {
    front: ['aaaAA....AAaaa', 'aaaaAA..AAaaaa', 'awaaaA..Aaaawa', ...rep(9, 'aaaaaA..Aaaaaa'), 'AAAAAA..AAAAAA', 'AAAAAA..AAAAAA', '..............', '..............'],
    side: [...rows(8, 12, 'a'), 'AAAAAAAA', 'AAAAAAAA', '........', '........'],
    back: ['aaaaaaaaaaaaaa', 'awawawawawawaw', 'aaaaaaaaaaaaaa', 'aaaaaaayyaaaaa', 'aaaaaayyaaaaaa', 'aaaaayyyyaaaaa', 'aaaaaaayyaaaaa', 'aaaaaayyaaaaaa',
      ...rows(14, 4, 'a'), 'AAAAAAAAAAAAAA', 'AAAAAAAAAAAAAA', '..............', '..............'],
  },
  smock: {
    front: ['...cc....cc...', '...cc....cc...', '...cccccccc...', '...ccrccccc...', '...cccccucc...', '...cycccccc...', '...cccccccc...', '...cccgcccc...',
      '....cccccc....', '....CCCCCC....', '..cccccccccc..', '..ccucccccrc..', '..cccCCCCccc..', '..cccCyyCccc..', '..cccccccccc..', '..CCCCCCCCCC..'],
    side: rows(8, 16, '.'),
    back: [...rows(14, 9, '.'), '......CC......', '.....C..C.....', ...rows(14, 5, '.')],
  },
  plaid: (() => {
    const p = (r, c) => (c % 4 === 1 && r % 4 === 1 ? 'k' : c % 4 === 1 || r % 4 === 1 ? 'A' : 'a');
    return {
      front: fill(14, 16, (r, c) => (r >= 14 ? '.' : c >= 5 && c <= 8 ? '.' : p(r, c))),
      side: fill(8, 16, (r, c) => (r >= 14 ? '.' : p(r, c))),
      back: fill(14, 16, (r, c) => (r >= 14 ? '.' : p(r, c))),
    };
  })(),
  ranger: {
    front: ['SS..aaaaaa..SS', '.....aaaa.....', '......aa......', '.SSSS....SSSS.', '.S..S....SyyS.', '.S..S....S..S.', '.SSSS....SSSS.', ...rows(14, 6, '.'),
      'nnnnnnyynnnnnn', '..............', '..............'],
    side: [...rows(8, 13, '.'), 'nnnnnnnn', '........', '........'],
    back: ['SS..........SS', ...rows(14, 12, '.'), 'nnnnnnnnnnnnnn', '..............', '..............'],
  },
};

/* ── Arms (5×11, all four sides), legs (6×15), boots (6×7), shoes (8×3) ── */
function armRows(d) {
  const cuff = d.cuff || 'S';
  switch (d.sleeve) {
    case 'short': return fill(5, 11, r => (r < 4 ? 's' : r === 4 ? cuff : 'x'));
    case 'rolled': return fill(5, 11, r => (r < 5 ? 's' : r < 7 ? 'S' : 'x'));
    case 'puff': return fill(5, 11, r => (r < 3 ? 's' : r === 3 ? 'S' : 'x'));
    default: return fill(5, 11, r => (r < 10 ? 's' : cuff));
  }
}
const ARM_SHELLS = {
  stripes: fill(5, 11, r => (r === 1 || r === 2 ? 'w' : '.')),
  jacket: fill(5, 11, r => (r < 10 ? 'a' : 'A')),
  plaid: fill(5, 11, (r, c) => (r === 10 ? 'A' : c % 4 === 1 && r % 4 === 1 ? 'k' : c % 4 === 1 || r % 4 === 1 ? 'A' : 'a')),
  band: fill(5, 11, r => (r === 3 ? 'a' : '.')),
};
function legRows(kind) {
  const pants = (r, c) => (r === 14 ? 'P' : c === 5 ? 'P' : 'p');
  switch (kind) {
    case 'cargo': return fill(6, 15, (r, c) => ((r === 5 || r === 8) && c > 0 && c < 5 ? 'P' : (r > 5 && r < 8) && (c === 1 || c === 4) ? 'P' : pants(r, c)));
    case 'ripped': return fill(6, 15, (r, c) => ((r === 6 || r === 7) && (c === 2 || c === 3) ? (r === 6 ? 'w' : 'x') : pants(r, c)));
    case 'shorts': return fill(6, 15, r => (r < 5 ? 'p' : r === 5 ? 'P' : 'x'));
    case 'shorts_socks': return fill(6, 15, r => (r < 5 ? 'p' : r === 5 ? 'P' : r < 9 ? 'x' : r === 10 || r === 11 ? 'a' : 'w'));
    case 'tall_socks': return fill(6, 15, r => (r < 5 ? 'p' : r === 5 ? 'P' : r < 7 ? 'x' : r === 7 ? 'W' : r === 9 || r === 12 ? 'c' : 'w'));
    case 'knee_socks': return fill(6, 15, r => (r < 6 ? 'x' : r === 6 ? 'W' : 'w'));
    case 'striped': return fill(6, 15, r => (r < 5 ? 'x' : (r >> 1) % 2 ? 'c' : 'w'));
    case 'sandal_socks': return fill(6, 15, r => (r < 5 ? 'p' : r === 5 ? 'P' : r < 11 ? 'x' : 'w'));
    default: return fill(6, 15, pants);
  }
}
const BOOT = c => [c.toUpperCase().repeat(6), c.repeat(6), `${c}${c}kk${c}${c}`, `${c}${c}${c}${c}${c}${c}`, `${c}${c}kk${c}${c}`, c.repeat(6), c.toUpperCase().repeat(6)];
const SHOES = {
  sneaker: c => [c.repeat(8), `${c}ww${c}${c}${c}${c}${c}`, 'wwwwwwww'],
  boot: c => [c.repeat(8), c.repeat(8), 'NNNNNNNN'],
  sandal: () => ['wnwnwnwn', 'nnnnnnnn', 'NNNNNNNN'],
  maryjane: () => ['kkkkkkkk', 'kkkkkkyk', 'NNNNNNNN'],
  loafer: () => ['NNNNNNNN', 'NNyNNNNN', 'kkkkkkkk'],
};

/* ── The designs ─────────────────────────────────────────────────── */
/** id → { base, belt?, dress?, print?, shell?, sleeve, cuff?, armShell?, legs, boots?, shoe: [kind, letter], skirt?, puff?, acc: [a, c] } */
export const DESIGNS = {
  explorer: { base: 'tee', shell: 'vest', sleeve: 'rolled', legs: 'cargo', boots: 'n', shoe: ['boot', 'n'], acc: [0xc9a86a, 0xd8483c] },
  sporty: { base: 'tee', shell: 'jersey', sleeve: 'short', armShell: 'stripes', legs: 'shorts_socks', shoe: ['sneaker', 'r'], acc: [0xd8483c, 0xf4f1ea] },
  bookish: { base: 'collar', shell: 'argyle', sleeve: 'long', cuff: 'w', legs: 'pants', girlLegs: 'knee_socks', skirt: 'p', shoe: ['loafer', 'N'], acc: [0x9a6a3a, 0xf0b23b] },
  pastel: { base: 'peter', dress: true, sleeve: 'puff', puff: true, legs: 'striped', skirt: 's', shoe: ['maryjane', 'k'], acc: [0xf2a7c3, 0xf2f2ee] },
  keeper: { base: 'collar', shell: 'braces', sleeve: 'rolled', legs: 'pants', boots: 'n', shoe: ['boot', 'n'], acc: [0x6b4423, 0xf0b23b] },
  tourist: { base: 'collar', shell: 'flowers', sleeve: 'short', legs: 'sandal_socks', shoe: ['sandal', 'n'], acc: [0xffd23f, 0xf4f1ea], camera: true },
  gamer: { base: 'tee', shell: 'hoodie', sleeve: 'long', legs: 'pants', shoe: ['sneaker', 'k'], hood: true, acc: [0x2fa3a6, 0x2b2b33] },
  rocker: { base: 'tee', print: ['ssssssssssssss', 'sssyssssysssss', 'ssyysssyyyssss', 'sysssyysssyyss'], shell: 'jacket', sleeve: 'long', armShell: 'jacket', legs: 'ripped', boots: 'k', shoe: ['boot', 'k'], acc: [0x2b2b33, 0xffd23f] },
  artist: { base: 'tee', shell: 'smock', sleeve: 'rolled', legs: 'pants', skirt: 'p', shoe: ['sneaker', 'm'], acc: [0xf2a7c3, 0xf3e2c4] },
  skater: { base: 'tee', shell: 'plaid', sleeve: 'long', armShell: 'plaid', legs: 'tall_socks', skirt: 'p', shoe: ['sneaker', 'k'], acc: [0x3f6d8a, 0xd8483c] },
  tennis: { base: 'polo', sleeve: 'short', cuff: 'w', armShell: 'band', legs: 'knee_socks', skirt: 'p', shoe: ['sneaker', 'w'], acc: [0xf4f1ea, 0xf4f1ea] },
  ranger: { base: 'collar', shell: 'ranger', sleeve: 'rolled', legs: 'cargo', girlLegs: 'knee_socks', skirt: 'p', boots: 'n', shoe: ['boot', 'n'], acc: [0xff8a3d, 0xf0b23b] },
  tee: { base: 'tee', sleeve: 'short', legs: 'pants', shoe: ['sneaker', 'k'], acc: [0xf4f1ea, 0xf4f1ea] },
};
export const designOf = look => (look.design && DESIGNS[look.design] ? look.design : 'tee');
/** Designs random visitors wear, by sex. */
export const RANDOM_DESIGNS = { boy: ['tee', 'explorer', 'sporty', 'bookish', 'gamer', 'skater', 'tourist', 'keeper'], girl: ['tee', 'pastel', 'artist', 'tennis', 'ranger', 'sporty', 'gamer'] };
/** Pastel-but-warm accents for random visitors. */
export const ACCENTS = [0xf2a7c3, 0xb9d98a, 0x9cc7e8, 0xf6d36b, 0xc9a86a, 0xd8483c, 0x2b2b33, 0x8e6bd1, 0xff8a3d];

/** Letter → colour for this look. */
function palette(look, skin, d) {
  const a = look.accent !== undefined ? look.accent : d.acc[0], c = look.accent2 !== undefined ? look.accent2 : d.acc[1];
  const base = { ...FIXED, s: look.shirt, p: look.pants, a, c, x: skin };
  return ch => {
    if (ch === '.') return null;
    if (base[ch] !== undefined) return base[ch];
    const lo = ch.toLowerCase();
    return base[lo] !== undefined ? tone(base[lo], lo === 'n' ? 0.66 : 0.78) : 0xff00ff;
  };
}
/** A cell from a grid, keyed by the picture's name and the colours its letters take. */
function paint(name, grid, col) {
  const used = [...new Set(grid.join(''))].sort();
  const key = `cloth|${name}|` + used.map(ch => ch + (col(ch) ?? '-')).join(',');
  return gridCell(key, grid, col);
}
const sideCells = (f, b, s, top, bottom) => ({ px: f, nx: b, pz: s, nz: s, py: top, ny: bottom });

/** Torso pieces: boys one straight box, girls chest / waist / hips (rows of the same pictures). [w, h, d, y, r0, r1] */
const TORSO = { boy: [[0.36, 0.68, 0.64, 0.58, 0, 16]], girl: [[0.36, 0.34, 0.58, 0.92, 0, 8], [0.32, 0.085, 0.5, 0.835, 8, 10], [0.36, 0.255, 0.56, 0.58, 10, 16]] };

/** The body: torso (+ outer layer), skirt, hood, camera. Built into `g` at standing height. */
export function designBody(g, look, skin) {
  const id = designOf(look), d = DESIGNS[id], girl = isGirl(look), col = palette(look, skin, d);
  const t = baseTorso(d), clear = CLEAR();
  const cells = { f: paint(`${id}|tf`, t.front, col), b: paint(`${id}|tb`, t.back, col), s: paint(`${id}|ts`, t.side, col) };
  const top = paint('solid-s', ['ss', 'ss'], col);
  const sh = d.shell && SHELLS[d.shell];
  const shc = sh && { f: paint(`${d.shell}|f`, sh.front, col), b: paint(`${d.shell}|b`, sh.back, col), s: paint(`${d.shell}|s`, sh.side, col),
    top: paint(`${d.shell}|top`, [sh.front[0].replace(/\./g, '.'), sh.front[0]].map(r => r.slice(0, 2)), col) };
  for (const [w, h, dd, y, r0, r1] of TORSO[girl ? 'girl' : 'boy']) {
    const sub = c => rowsOf(c, r0, r1, 16);
    SB(w, h, dd, 0xffffff, 0, y, 0, g, sideCells(sub(cells.f), sub(cells.b), sub(cells.s), r0 === 0 ? top : clear, clear));
    if (shc) SB(w + 0.04, h + (r0 === 0 ? 0.01 : 0), dd + 0.04, 0xffffff, 0, y, 0, g, sideCells(sub(shc.f), sub(shc.b), sub(shc.s), r0 === 0 ? shc.top : clear, clear));
  }
  if (d.skirt && girl) {
    const k = d.skirt, kk = k.toUpperCase();
    const pleats = w => fill(w, 6, (r, c) => (r === 5 ? (d.dress ? 'w' : kk) : c % 3 === 2 && r > 0 ? kk : k));
    const sf = paint(`skirt|${k}|${d.dress ? 1 : 0}|f`, pleats(14), col), ss = paint(`skirt|${k}|${d.dress ? 1 : 0}|s`, pleats(8), col);
    SB(0.46, 0.26, 0.68, 0xffffff, 0, 0.42, 0, g, sideCells(sf, sf, ss, paint(`solid-${k}`, [k + k, k + k], col), clear));
    if (d.dress) B3(g, [[0.38, 0.06, 0.6, 0, 0.82, 0, col('a')], [0.04, 0.12, 0.16, 0.2, 0.8, 0, col('a')]]); // sash and bow
  }
  if (d.hood) B3(g, [[0.12, 0.22, 0.5, -0.22, 1.02, 0, tone(look.shirt, 0.85)], [0.08, 0.06, 0.44, -0.27, 1.22, 0, tone(look.shirt, 0.7)]]);
  if (d.camera) B3(g, [[0.03, 0.42, 0.05, 0.19, 0.86, 0.17, 0x2b2522], [0.03, 0.42, 0.05, 0.19, 0.86, -0.17, 0x2b2522], [0.1, 0.16, 0.24, 0.23, 0.76, 0, 0x3a3a40], [0.06, 0.08, 0.08, 0.3, 0.8, 0, 0x9aa3ab]]);
}
function B3(g, list) { for (const [w, h, d, x, y, z, c] of list) SB(w, h, d, c, x, y, z, g, null); }

/** One arm (sleeve + outer layer + hand) into the arm group `a`. */
export function designArm(a, look, skin) {
  const id = designOf(look), d = DESIGNS[id], girl = isGirl(look), col = palette(look, skin, d);
  const [w, dd] = girl ? [0.2, 0.19] : [0.24, 0.22];
  const sc = paint(`arm|${d.sleeve}|${d.cuff || ''}`, armRows(d), col), clear = CLEAR();
  SB(w, 0.42, dd, 0xffffff, 0, -0.42, 0, a, { px: sc, nx: sc, pz: sc, nz: sc, py: paint('solid-s', ['ss', 'ss'], col), ny: clear });
  if (d.armShell) {
    const k = paint(`armshell|${d.armShell}`, ARM_SHELLS[d.armShell], col);
    SB(w + 0.03, 0.43, dd + 0.03, 0xffffff, 0, -0.42, 0, a, { px: k, nx: k, pz: k, nz: k, py: clear, ny: clear });
  }
  if (d.puff && girl) SB(0.26, 0.14, 0.24, look.shirt, 0, -0.14, 0, a, null);
  SB(0.2, 0.18, 0.18, skin, 0, -0.6, 0, a, null);
}

/** One leg (+ boot, shoe) into the leg group `lg`. */
export function designLeg(lg, look, skin) {
  const id = designOf(look), d = DESIGNS[id], col = palette(look, skin, d), clear = CLEAR();
  const legs = isGirl(look) && d.girlLegs ? d.girlLegs : d.legs;
  const lc = paint(`leg|${legs}`, legRows(legs), col);
  SB(0.24, 0.6, 0.26, 0xffffff, 0, -0.6, 0, lg, { px: lc, nx: lc, pz: lc, nz: lc, py: clear, ny: clear });
  if (d.boots) {
    const bc = paint(`boot|${d.boots}`, BOOT(d.boots), col);
    SB(0.28, 0.3, 0.3, 0xffffff, 0, -0.6, 0, lg, { px: bc, nx: bc, pz: bc, nz: bc, py: clear, ny: clear });
  }
  const [kind, c] = d.shoe;
  const shoe = paint(`shoe|${kind}|${c}`, SHOES[kind](c), col);
  SB(0.3, 0.1, 0.27, 0xffffff, 0.03, -0.6, 0, lg, { px: shoe, nx: shoe, pz: shoe, nz: shoe, py: paint(`solid-${c}`, [c + c, c + c], col), ny: paint('solid-N', ['NN', 'NN'], col) });
}

/** The cache key part of the clothes (what changes the pictures or boxes). */
export const designKey = look => `${designOf(look)}|${isGirl(look) ? 1 : 0}|${look.accent ?? ''}|${look.accent2 ?? ''}`;

/** For tests: every picture is a rectangle of known letters. */
export const _grids = { baseTorso, SHELLS, ARM_SHELLS, legRows, armRows, BOOT, SHOES };
