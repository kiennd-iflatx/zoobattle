/**
 * The 2D avatar of a data-built character (ui/avatar.js hands over when `look.character` is set): the character's own
 * boxes seen from the front, flat, back to front. Same data as the 3D model, so the picture and the person never differ.
 */
import { CHARACTERS } from './character-model.js';
import { hex } from '../util.js';

/** Flat rects [x, y, w, h, colour, z] (drawing units, y up, z front) of a part's boxes; groups turn about z only (the buns). */
function rects(list, ox, oy, oz, palette, out) {
  for (const e of list) {
    if (Array.isArray(e)) {
      const [w, h, d, key, x, y, z, rot] = e;
      out.push({ x: ox + x, y: oy + y, w, h, rz: rot ? rot[2] : 0, z: oz + z + d / 2, c: palette[key] });
    } else {
      const sub = [];
      rects(e.boxes, 0, 0, 0, palette, sub);
      const rz = e.rot ? e.rot[2] : 0, c = Math.cos(rz), s = Math.sin(rz);
      for (const r of sub) out.push({ ...r, x: ox + e.pos[0] + r.x * c - r.y * s, y: oy + e.pos[1] + r.x * s + r.y * c, rz: r.rz + rz, z: oz + e.pos[2] + r.z });
    }
  }
}

export function drawCharacterAvatar(canvas, look, px = 3) {
  const def = CHARACTERS[look.character], g = canvas.getContext('2d');
  canvas.width = 18 * px; canvas.height = 22 * px;
  g.clearRect(0, 0, canvas.width, canvas.height);
  const P = def.palette, parts = [];
  const part = (list, at, mirror = 0) => { const out = []; rects(list, at[0], at[1], at[2], P, out); out.sort((a, b) => a.z - b.z); parts.push(...out); };
  const mir = l => l.map(e => (Array.isArray(e) ? [e[0], e[1], e[2], e[3], -e[4], e[5], e[6], e[7]] : e));
  part(def.leg.boxes, def.leg.at); part(mir(def.leg.boxes), [-def.leg.at[0], def.leg.at[1], def.leg.at[2]]);
  part(def.body.boxes, def.body.at);
  for (const flip of [false, true]) {
    const a = def.arm, at = flip ? [-a.at[0], a.at[1], a.at[2]] : a.at, lists = [flip ? mir(a.boxes) : a.boxes, flip ? mir(a.upright) : a.upright];
    lists.forEach(l => part(l, at));
  }
  part(def.head.boxes, def.head.at);
  part(def.head.hat.boxes, [def.head.at[0] + def.head.hat.at[0], def.head.at[1] + def.head.hat.at[1], def.head.at[2] + def.head.hat.at[2]]);
  part(def.faces.neutral, def.head.at);
  const top = def.head.at[1] + def.head.hat.at[1] + 0.54, bottom = def.ground, W = 2.1;
  const k = Math.min(canvas.width / W, canvas.height / (top - bottom));
  const cx = canvas.width / 2, cy = canvas.height;
  for (const r of parts) {
    g.save();
    g.translate(cx + r.x * k, cy - (r.y - bottom) * k);
    g.rotate(-r.rz);
    g.fillStyle = hex(r.c);
    g.fillRect(-r.w * k / 2, -r.h * k / 2, r.w * k, r.h * k);
    g.restore();
  }
}
