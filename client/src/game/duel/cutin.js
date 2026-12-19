/**
 * A Linh Thú winds up its own skill: its painting streaks across the table behind it, in a slanted band, and the
 * skill's name jumps off. Part of the skill's show (act.js draws it in its first moments), never a scene of its own. A
 * painting is fetched, and sent to the GPU (one a step of ready.js), as soon as its card is known.
 */
import * as THREE from 'three';
import gameData from '@shared/game-data';
import { E } from './clock.js';
import { pictureUrl, uiUrl, decoded } from './art.js';
import { t } from '../../i18n.js';

/** The band's size (in fighters), how it leans, when it is in and when it goes. */
const WIDE = 3.3, HIGH = 1.5, LEAN = 10 * Math.PI / 180, SHEAR = 0.32, IN = 0.26, OUT = 0.74, FAR = 7, Y = 0.15;
const lerp = (a, b, k) => a + (b - a) * k;
const _c = new THREE.Vector3(), _x = new THREE.Vector3(), _z = new THREE.Vector3();
export const isSpirit = id => !!gameData.spirits.species[id];

/** What a Linh Thú's skill is called: its show's own name, else its skill's in the game. */
export function skillName(id) {
  const score = gameData.duelActs[id], { ult } = (gameData.creatures[id] || {}).kit || {}, skill = gameData.skills.signature[ult];
  if (score && score.name) return t(score.name);
  return (skill && skill.name) || (gameData.spirits.species[id] || {}).name || '';
}

export class CutIn {
  /** @param {import('./shapes.js').Shapes} shapes */
  constructor(shapes) { this.shapes = shapes; this.pictures = new Map(); this.fresh = []; }
  /** (`any`: a beast's that is no Linh Thú too, for a combo) */
  load(id, any = false) {
    if (this.pictures.has(id) || !(any || isSpirit(id))) return;
    const img = new Image(), p = { map: null };
    this.pictures.set(id, p);
    const ready = () => {
      if (this.gone) return;
      p.map = new THREE.Texture(img);
      p.map.premultiplyAlpha = true; p.map.needsUpdate = true;
      this.fresh.push(p.map);
    };
    const own = (gameData.duelActs[id] || {}).cutin;
    img.src = own ? uiUrl(`cut-${id}`) : pictureUrl(id);
    decoded(img).catch(() => { img.src = pictureUrl(id); return decoded(img); }).then(ready, () => {}); // (none: no band)
  }
  /** One painting to the GPU (ready.js, when nothing moves). @returns whether there was one */
  upload(renderer) {
    const map = this.fresh.pop();
    if (map) renderer.initTexture(map);
    return !!map;
  }
  /** The band at `k` (0..1) of its way, behind a beast. `home`: where it stands; `left`: it goes to the right. */
  draw(k, { card, home, left, size, colour }) {
    const p = this.pictures.get(card.id), S = this.shapes;
    if (!p || !p.map || k >= 1) return;
    const way = left ? 1 : -1, u = k < IN ? E.out(k / IN) - 1 : k > OUT ? E.in((k - OUT) / (1 - OUT)) : 0, x = (u * FAR + lerp(0.2, 0.7, k)) * size * way;
    const show = Math.min(1, k / 0.1, (1 - k) / 0.12), w = WIDE * size / 2, h = HIGH * size / 2, look = 1 - ((gameData.duelActs[card.id] || {}).look || 46) / 100, half = HIGH / WIDE / 2;
    _x.set(Math.cos(LEAN), 0, -Math.sin(LEAN) * way); _z.set(Math.sin(LEAN) * way, 0, -Math.cos(LEAN));
    _c.set(home.x, Y, home.z).addScaledVector(_x, x).addScaledVector(_z, 0.1 * size);
    const slant = [SHEAR * h * way, h];
    const [r, g, b] = colour;
    _m.copy(_c).addScaledVector(_x, -x);
    S.put(S.low, 'white', _m, _x, _z, [FAR * size, 0, ...slant], [r * 0.16 * show, g * 0.16 * show, b * 0.2 * show], 0.85 * show);
    const from = left ? 0 : 1;
    S.paint(p.map, [from, Math.max(0, look - half), 1 - from, Math.min(1, look + half)], _c, _x, _z, [w, 0, ...slant], show);
    for (const s of [-1, 1]) {
      _m.copy(_c).addScaledVector(_z, s * h).addScaledVector(_x, s * slant[0] + x * 0.3);
      S.put(S.low, 'streak', _m, _x, _z, [w * 1.8 * way, 0, 0, 0.09 * size], [show, show, show], 0);
    }
  }
  free() { this.gone = true; for (const p of this.pictures.values()) if (p.map) p.map.dispose(); }
}
const _m = new THREE.Vector3();
