/**
 * 2D voxel avatar seen from the front, drawn from a character's `look`. Used by the
 * character cards on the menu and by the profile chip / Hub header in game.
 * It follows the 3D pixel skin: the hair style's silhouette and accessory, the eye colour, lashes and
 * blush for girls, the clothes design's outer layer (vest, jacket, smock…), a skirt, socks and boots.
 */
import { hex } from '../game/util.js';
import { styleOf } from '../game/hair-styles.js';
import { isGirl, eyesOf, EYE_COLOURS, faceOf } from '../game/face-styles.js';
import { DESIGNS, designOf } from '../game/person-designs.js';
import { shapeOf } from '../game/body-shapes.js';
import { STREAKS } from '../game/hair-styles.js';
import { HAIR_COLOURS } from '../game/config.js';
import { drawCharacterAvatar } from '../game/characters/character-avatar.js';

// Dáng người, roughly: how many pixels wider (or narrower) the torso is on each side; buff arms are 2 px thick
const SHAPE_WIDEN = { round: 1, stout: 1, buff: 1, thin: -1, lanky: -1 };
const GREEN = 0x5fa836, GREEN_D = 0x3f7420, TEAR = 0x6fb8e8, RED = 0xd8483c, YEL = 0xffd23f, FIRE = 0xe8862e;
const RAINBOW_HEX = HAIR_COLOURS.rainbow;

const CREAM = 0xf4f1ea, INK = 0x2a201b, BROWN = 0x7a4b28;
const SHOE = { w: CREAM, r: 0xd8483c, m: 0xf2a7c3, n: BROWN, N: 0x4f2f18, k: INK };
const shade = (c, f = 0.78) => [16, 8, 0].reduce((o, s) => o | (Math.round(((c >> s) & 255) * f) << s), 0);

/**
 * @param {HTMLCanvasElement} canvas
 * @param {{ skin?: number, pants: number, shirt: number, hair: number, longHair?: boolean, cap?: number, backpack?: boolean|number, map?: boolean }} look
 * @param {number} [px] pixel size
 */
export function drawAvatar(canvas, look, px = 3) {
  if (look.character) return drawCharacterAvatar(canvas, look, px); // a character built from data draws its own boxes
  const g = canvas.getContext('2d');
  canvas.width = 18 * px; canvas.height = 22 * px;
  g.clearRect(0, 0, canvas.width, canvas.height);
  const r = (x, y, w, h, c) => { g.fillStyle = hex(c); g.fillRect(x * px, y * px, w * px, h * px); };
  const skin = look.skin || 0xe4b58e, girl = isGirl(look), d = DESIGNS[designOf(look)];
  const acc = look.accent !== undefined ? look.accent : d.acc[0], acc2 = look.accent2 !== undefined ? look.accent2 : d.acc[1];
  const style = styleOf(look), hair = look.hair, shape = shapeOf(look), wd = SHAPE_WIDEN[shape] || 0;
  if (look.backpack) r(2, 11, 2, 6, look.backpack === true ? 0x2f7d4a : look.backpack);
  // Legs: trousers / skirt, then what shows below (socks, skin), boots or shoes
  const legs = girl && d.girlLegs ? d.girlLegs : d.legs;
  const low = /shorts$|sandal/.test(legs) && !/socks$/.test(legs) ? skin : /socks|striped/.test(legs) ? CREAM : look.pants;
  const skirt = girl && d.skirt ? (d.skirt === 's' ? look.shirt : look.pants) : null;
  [5, 10].forEach(x => {
    if (shape === 'stout') { r(x, 18, 3, 1, skirt ? skin : look.pants); r(x, 21, 3, 1, d.boots ? BROWN : SHOE[d.shoe[1]] || INK); r(x, 19, 3, 2, look.pants); return; }
    r(x, 18, 3, 2, skirt ? skin : look.pants); r(x, 20, 3, 1, low);
    r(x, 21, 3, 1, d.boots ? (d.boots === 'k' ? INK : BROWN) : SHOE[d.shoe[1]] || INK);
    if (d.boots) r(x, 20, 3, 1, d.boots === 'k' ? INK : BROWN);
  });
  // Torso: boys broad and straight, girls a narrower chest and a waist
  if (girl) { r(5 - wd, 11, 8 + 2 * wd, 4, look.shirt); r(6 - wd, 15, 6 + 2 * wd, 1, look.shirt); r(5 - wd, 16, 8 + 2 * wd, 2, d.dress ? look.shirt : look.pants); }
  else { r(4 - wd, 11, 10 + 2 * wd, 5, look.shirt); r(4 - wd, 16, 10 + 2 * wd, 2, look.pants); }
  if (shape === 'round' || shape === 'stout') r(5 - wd, 14, 8 + 2 * wd, 2, shade(look.shirt, 0.9)); // the belly
  if (skirt) { r(4 - wd, 16, 10 + 2 * wd, 2, skirt); r(3 - wd, 18, 12 + 2 * wd, 1, d.dress ? CREAM : shade(skirt)); }
  const [xl, xr] = girl ? [4 - wd, 13 + wd] : [3 - wd, 14 + wd];
  const sleeve = d.armShell === 'jacket' || d.armShell === 'plaid' ? acc : look.shirt;
  const sleeveLen = d.sleeve === 'short' || d.sleeve === 'puff' ? 2 : d.sleeve === 'rolled' ? 3 : 5;
  [xl, xr].forEach(x => { r(x, 11, 1, 5, skin); r(x, 11, 1, sleeveLen, sleeve); });
  if (shape === 'buff') { r(xl - 1, 11, 1, 4, skin); r(xr + 1, 11, 1, 4, skin); r(xl - 1, 11, 1, Math.min(sleeveLen, 4), sleeve); r(xr + 1, 11, 1, Math.min(sleeveLen, 4), sleeve); }
  // The outer layer, as blocks
  const L = (girl ? 5 : 4) - wd, W = (girl ? 8 : 10) + 2 * wd;
  switch (d.shell) {
    case 'vest': case 'jacket': case 'plaid': r(L, 11, 3, 5, acc); r(L + W - 3, 11, 3, 5, acc); break;
    case 'argyle': r(L, 12, W, 4, acc); r(L + W / 2 - 1, 12, 2, 1, look.shirt); r(L + 2, 13, 1, 1, acc2); r(L + W - 3, 14, 1, 1, acc2); break;
    case 'braces': r(L + 2, 11, 1, 5, acc); r(L + W - 3, 11, 1, 5, acc); break;
    case 'smock': r(L + 1, 12, W - 2, 6, acc2); r(L + 2, 13, 1, 1, 0xd8483c); r(L + W - 3, 15, 1, 1, 0x4f8fd8); break;
    case 'hoodie': r(L + 2, 14, W - 4, 2, shade(look.shirt)); r(8, 11, 1, 2, CREAM); r(10, 11, 1, 2, CREAM); break;
    case 'jersey': r(L, 11, W, 1, CREAM); break;
    case 'flowers': [[L + 1, 12], [L + 5, 13], [L + 2, 15], [L + W - 2, 14]].forEach(([x, y]) => r(x, y, 1, 1, 0xffd23f)); break;
    case 'ranger': r(8, 11, 2, 1, acc); r(L + W - 3, 12, 1, 1, 0xffd23f); break;
    default: break;
  }
  if (d.base === 'collar' || d.base === 'peter' || d.base === 'polo') { r(7, 11, 1, 1, CREAM); r(10, 11, 1, 1, CREAM); }
  // Head and face
  r(5, 3, 8, 8, skin);
  const [iris, pupil] = EYE_COLOURS[eyesOf(look)], face = faceOf(look);
  const brow = shade(hair, 0.6);
  const SHUT = new Set(['happy', 'crying', 'drool', 'gaptooth', 'cat']);
  if (SHUT.has(face)) { r(6, 7, 2, 1, INK); r(10, 7, 2, 1, INK); }
  else if (face === 'cross') { r(6, 6, 2, 2, 0xffffff); r(10, 6, 2, 2, 0xffffff); r(7, 6, 1, 2, pupil); r(10, 6, 1, 2, pupil); }
  else if (face === 'dizzy') [6, 10].forEach(x => { r(x, 6, 2, 2, INK); r(x, 6, 1, 1, skin); });
  else if (face === 'oddeyes') { r(5, 5, 3, 3, iris); r(5, 5, 1, 1, 0xffffff); r(5, 7, 3, 1, pupil); r(10, 7, 1, 1, INK); }
  else if (face === 'bulgy' || face === 'panic') [6, 10].forEach(x => { r(x, 6, 2, 2, 0xffffff); r(x + (face === 'bulgy' ? 0 : 1), 7, 1, 1, INK); });
  else if (face === 'stars') [6, 10].forEach(x => { r(x, 6, 2, 2, YEL); r(x + 1, 7, 1, 1, FIRE); });
  else if (face === 'derp') { r(6, 6, 2, 2, 0xffffff); r(6, 6, 2, 1, pupil); r(10, 6, 2, 2, 0xffffff); r(10, 7, 1, 1, pupil); }
  else [6, 10].forEach(x => { r(x, 6, 2, 2, iris); r(x, 7, 2, 1, pupil); r(x, 6, 1, 1, 0xffffff); });
  if (girl && !SHUT.has(face) && ['plain', 'sparkle', 'sleepy', 'blush', 'smile', 'brows', 'freckles', 'tongue', 'roundglass', 'moustache', 'cool', 'unibrow'].includes(face)) { r(5, 6, 1, 1, INK); r(12, 6, 1, 1, INK); }
  if (girl || face === 'blush' || face === 'happy') { r(6, 8, 1, 1, 0xf29a96); r(11, 8, 1, 1, 0xf29a96); }
  if (face === 'roundglass') { r(5, 5, 4, 1, 0x7a4f2a); r(9, 5, 4, 1, 0x7a4f2a); }
  if (face === 'moustache') r(7, 9, 4, 1, shade(hair, 0.74));
  const MOUTHLESS = new Set(['bigmoustache', 'gaptooth', 'panic', 'cat', 'clown', 'crying']);
  if (!MOUTHLESS.has(face)) r(8, 9, 2, 1, girl ? 0xc0485a : 0x8a3030);
  switch (face) { // the wacky faces' extras
    case 'unibrow': r(6, 5, 6, 1, brow); break;
    case 'crying': r(6, 8, 1, 3, TEAR); r(11, 8, 1, 3, TEAR); r(8, 9, 2, 1, 0x8a3030); break;
    case 'drool': r(9, 9, 1, 1, 0x8a3030); r(10, 9, 1, 2, 0xcfeaf5); break;
    case 'bigmoustache': r(5, 9, 8, 1, shade(hair, 0.74)); r(4, 8, 1, 1, shade(hair, 0.74)); r(13, 8, 1, 1, shade(hair, 0.74)); break;
    case 'gaptooth': r(7, 9, 4, 1, 0xffffff); r(8, 9, 1, 1, INK); break;
    case 'panic': r(8, 9, 2, 2, INK); r(12, 4, 1, 2, TEAR); break;
    case 'cat': r(7, 9, 1, 1, 0x8a3030); r(9, 9, 1, 1, 0x8a3030); r(8, 10, 1, 1, 0x8a3030); r(4, 8, 1, 1, INK); r(13, 8, 1, 1, INK); break;
    case 'shades': r(5, 6, 8, 2, INK); r(6, 6, 1, 1, 0x9aa3ab); r(10, 6, 1, 1, 0x9aa3ab); break;
    case 'clown': r(8, 8, 2, 1, RED); r(6, 9, 6, 1, RED); r(5, 8, 1, 1, RED); r(12, 8, 1, 1, RED); break;
    case 'derp': r(9, 10, 1, 1, 0xe8647c); break;
    default: break;
  }
  // Hair on top, by style (a rainbow is painted as stripes over the crown)
  const BIG = new Set(['afro', 'bald3', 'tallbuzz', 'broccoli', 'rainbowhawk']);
  if (!BIG.has(style)) r(5, 2, 8, 2, hair);
  const sides = h => { r(4, 3, 1, h, hair); r(13, 3, 1, h, hair); };
  switch (style) {
    case 'afro': r(2, 0, 14, 4, hair); r(2, 4, 3, 5, hair); r(13, 4, 3, 5, hair); r(3, 0, 12, 1, shade(hair, 1.15)); break;
    case 'pineapple': sides(3); r(8, 0, 2, 2, GREEN); r(6, 1, 1, 1, GREEN_D); r(11, 1, 1, 1, GREEN_D); r(7, 0, 1, 1, GREEN_D); r(10, 0, 1, 1, GREEN); break;
    case 'nest': sides(3); r(4, 1, 10, 1, shade(hair, 0.74)); r(8, 0, 3, 1, 0x6fa8c9); r(11, 0, 1, 1, 0xf0b23b); break;
    case 'broccoli': r(5, 3, 8, 1, shade(hair)); r(4, 1, 10, 2, hair); r(5, 0, 3, 1, hair); r(10, 0, 3, 1, hair); break;
    case 'flame': sides(3); r(6, 0, 2, 2, FIRE); r(9, 0, 2, 2, RED); r(7, 0, 1, 1, YEL); r(12, 1, 1, 1, FIRE); break;
    case 'bald3': r(4, 5, 1, 3, hair); r(13, 5, 1, 3, hair); r(7, 1, 1, 2, hair); r(9, 0, 1, 3, hair); r(11, 1, 1, 2, hair); break;
    case 'bedhead': sides(4); r(3, 2, 2, 1, hair); r(13, 1, 2, 1, hair); r(7, 1, 1, 1, hair); r(10, 0, 1, 2, hair); break;
    case 'bowl': r(4, 2, 10, 3, hair); r(4, 5, 10, 1, shade(hair)); sides(3); break;
    case 'mullet': sides(3); r(13, 4, 2, 8, hair); r(3, 4, 1, 8, hair); break;
    case 'tallbuzz': r(5, 0, 8, 4, hair); r(5, 1, 8, 1, shade(hair)); break;
    case 'horns': sides(3); r(4, 1, 2, 1, hair); r(3, 0, 1, 1, hair); r(12, 1, 2, 1, hair); r(14, 0, 1, 1, hair); break;
    case 'duster': sides(3); r(8, 0, 2, 2, hair); r(6, 0, 1, 2, shade(hair, 1.2)); r(11, 0, 1, 2, shade(hair, 0.74)); break;
    case 'softserve': sides(3); r(6, 1, 6, 1, shade(hair, 1.15)); r(7, 0, 4, 1, hair); break;
    case 'rainbowhawk': r(5, 3, 8, 1, shade(hair)); r(8, 0, 2, 1, RED); r(8, 1, 2, 1, YEL); r(8, 2, 2, 1, GREEN); break;
    case 'seaweed': sides(12); r(5, 4, 8, 1, hair); r(3, 8, 1, 3, shade(hair, 0.74)); r(14, 6, 1, 4, shade(hair, 0.74)); break;
    case 'buzz': r(5, 2, 8, 1, hair); r(5, 3, 8, 1, shade(hair)); break;
    case 'mohawk': r(5, 2, 8, 1, shade(hair)); r(8, 0, 2, 3, hair); break;
    case 'spiky': sides(3); [5, 7, 9, 11].forEach(x => r(x, 1, 1, 1, hair)); r(6, 0, 1, 2, hair); r(10, 0, 1, 2, hair); break;
    case 'curly': r(4, 1, 10, 3, hair); sides(5); break;
    case 'bun': sides(3); r(7, 0, 4, 2, hair); break;
    case 'ponytail': sides(4); r(13, 1, 2, 2, shade(hair)); r(14, 3, 2, 7, hair); break;
    case 'pigtails': sides(3); r(5, 4, 8, 1, hair); r(2, 6, 2, 5, hair); r(14, 6, 2, 5, hair); break;
    case 'braid': sides(4); r(13, 4, 2, 9, hair); r(13, 7, 2, 1, shade(hair)); r(13, 10, 2, 1, shade(hair)); break;
    case 'bob': sides(6); r(5, 4, 8, 1, hair); break;
    case 'long': sides(10); r(5, 4, 8, 1, hair); break; // over the shoulders
    case 'parted': sides(3); r(9, 4, 4, 1, hair); break;
    default: sides(3); break;
  }
  if (hair === RAINBOW_HEX && STREAKS.rainbow) STREAKS.rainbow.colours.forEach((c, i) => r(5 + i, 2, 1, 2, c)); // striped crown
  // Hair accessory
  switch (look.hairAcc) {
    case 'bow': r(11, 1, 3, 1, acc2); r(12, 1, 1, 1, CREAM); break;
    case 'flower': r(12, 2, 1, 1, 0xffd23f); r(11, 2, 1, 1, acc2); r(13, 2, 1, 1, acc2); break;
    case 'band': r(5, 4, 8, 1, acc2); break;
    case 'headphones': r(5, 1, 8, 1, 0x2b2b33); r(3, 5, 2, 3, acc2); r(13, 5, 2, 3, acc2); break;
    case 'scrunchie': r(13, 2, 2, 1, acc2); break;
    case 'clip': r(12, 3, 1, 1, acc2); break;
    default: break;
  }
  if (look.cap) { r(4, 1, 10, 2, look.cap); r(12, 3, 3, 1, look.cap); }
  if (look.map) { r(5, 12, 8, 5, 0xe6edf2); r(6, 13, 3, 2, 0x7cb5d9); r(10, 14, 2, 2, 0x8fd45a); } // holding a map
}
