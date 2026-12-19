/**
 * Zone props — Map objects for the zoo's zones. Each one is plain Registry content, so
 * it also shows up in the map editor.
 */
import { C } from './config.js';
import { TAU, hash01, toWorld, rotatedRect, damp } from './util.js';
import { B, grp, add, G, kit } from '../engine/kit.js';
import { Registry } from '../engine/registry.js';
import { glowMats } from './ambience.js';
import { waterBox, waterDisc, WATER_SHALLOW } from './water.js';
import { acacia, signpost, fence, blob, trunk, crown, spotRand, JUNGLE_GREENS } from './builders.js';

import { t as tt } from '../i18n.js';
/** Decor that blocks walking within radius `r` (0 = walk through). For trees `r` hugs the trunk:
 *  crowns hang above the player. Va chạm khai báo chuẩn: `collide:'round'`+`collideR:r` (hoặc 'none'
 *  khi r=0) → Registry auto-apply, giống hệt `ctx.block({x,z,r})` cũ. build() chỉ còn vẽ hình. */
function decor(id, name, color, size, r, build) {
  Registry.defineProp({
    id, cat: 'nature', name, size, color,
    collide: r ? 'round' : 'none', collideR: r || undefined,
    build(ctx, x, z, yaw, s) {
      build(ctx, x, z, yaw, s, k => hash01(s.gx, s.gz, k));
    }
  });
}

const leaf = (r, c, x, y, z, g) => add(G.ico(r), c, x, y, z, g);

/* ── Savanna ───────────────────────────────────────────────── */
decor('acacia_tree', 'Keo gai', '#7a9a3a', [1, 1], 0.45, (ctx, x, z, yaw, s, r) => acacia(x, z, 0.8 + r(1) * 0.3, ctx.y));
decor('baobab', null, '#8a6a4a', [2, 2], 1.3, (ctx, x, z) => {
  const g = grp(x, ctx.y, z, 0, 1);
  add(G.cyl(0.8, 1.2, 3.2, 8), 0x8a6a4a, 0, 1.6, 0, g);
  add(G.cyl(1.2, 1.5, 0.35, 8), 0x8a6a4a, 0, 0.17, 0, g);
  [[0.9, 0.3], [-0.9, -0.2], [0.1, 0.9], [-0.2, -0.9]].forEach(([a, b], i) => {
    B(0.25, 1.1, 0.25, 0x7a5a3c, a * 0.8, 3.0, b * 0.8, g).rotation.set(b * 0.4, 0, -a * 0.4);
    blob(g, i % 2 ? 0x84b03e : 0x6c9a33, a * 1.25, 4.2, b * 1.25, 0.95, 0.42, 0.85, i);
  });
});
decor('tall_grass', null, '#c9b35a', [1, 1], 0, (ctx, x, z, yaw, s, r) => {
  // A full clump of dry golden grass, blades leaning a little
  for (let i = 0; i < 6; i++) {
    const m = B(0.07, 0.4 + (i % 3) * 0.15, 0.07, i % 2 ? 0xd9b84a : 0xc2a23c, x + (r(i) - 0.5) * 0.65, ctx.y, z + (r(i + 11) - 0.5) * 0.65);
    m.rotation.z = (r(i + 20) - 0.5) * 0.35;
  }
});

/* ── Forest ────────────────────────────────────────────────── */
decor('log', null, '#7a4b28', [2, 1], 0.7, (ctx, x, z, yaw) => {
  const m = add(G.cyl(0.3, 0.3, 2.0, 7), C.TRUNK, x, ctx.y + 0.3, z);
  m.rotation.set(0, yaw, Math.PI / 2);
});
decor('stump', null, '#7a4b28', [1, 1], 0.4, (ctx, x, z) => {
  add(G.cyl(0.38, 0.45, 0.55, 8), C.TRUNK, x, ctx.y + 0.27, z);
  add(G.cyl(0.36, 0.36, 0.03, 8), 0xd9b98a, x, ctx.y + 0.56, z);
});
decor('mushroom', null, '#d8483c', [1, 1], 0, (ctx, x, z) => {
  B(0.12, 0.3, 0.12, 0xf2ead8, x, ctx.y, z);
  add(G.cone(0.26, 0.2, 7), 0xd8483c, x, ctx.y + 0.4, z);
});
decor('fern', null, '#3f8a3a', [1, 1], 0, (ctx, x, z, yaw, s, r) => {
  const g = grp(x, ctx.y, z, r(1) * TAU, 1);
  for (let i = 0; i < 5; i++) {
    const a = i / 5 * TAU, m = B(0.1, 0.55, 0.05, 0x3f8a3a, Math.cos(a) * 0.14, 0, Math.sin(a) * 0.14, g);
    m.rotation.set(Math.sin(a) * 0.55, 0, -Math.cos(a) * 0.55);
  }
});
decor('bamboo', null, '#8ab84a', [1, 1], 0.45, (ctx, x, z, yaw, s, r) => {
  for (let i = 0; i < 4; i++) {
    const a = i / 4 * TAU, h = 2.4 + r(i) * 1.2, px = x + Math.cos(a) * 0.25, pz = z + Math.sin(a) * 0.25;
    B(0.1, h, 0.1, 0x8ab84a, px, ctx.y, pz);
    B(0.4, 0.05, 0.14, 0x5aa82e, px + 0.12, ctx.y + h * 0.8, pz);
  }
});

/* ── Arctic (snow and ice shades from C: paler ones turn plain white in the midday sun) ── */
decor('ice_block', null, '#bfe3f4', [1, 1], 0.55, (ctx, x, z, yaw) => {
  const ice = kit.customMat('ice', () => Object.assign(kit.mat(C.ICE).clone(), { transparent: true, opacity: 0.82, roughness: 0.2 }));
  B(0.95, 0.75, 0.95, ice, x, ctx.y, z).rotation.y = yaw;
  B(0.5, 0.45, 0.5, ice, x + 0.2, ctx.y + 0.75, z - 0.15).rotation.y = yaw + 0.5;
});
decor('snow_pile', null, '#f2f6fa', [1, 1], 0, (ctx, x, z) => {
  leaf(0.55, C.SNOW, x, ctx.y + 0.15, z).scale.y = 0.55;
});
decor('snow_tree', null, '#dfeaf2', [1, 1], 0.55, (ctx, x, z) => {
  const g = grp(x, ctx.y, z, 0, 0.95);
  B(0.32, 0.9, 0.32, C.TRUNK, 0, 0, 0, g);
  [[1.3, 1.4, 1.4], [1.0, 1.2, 2.3], [0.65, 1.0, 3.1]].forEach(([r, h, y], i) => add(G.cone(r, h, 7), i === 2 ? C.SNOW : 0x7aa89a, 0, y, 0, g));
});
Registry.defineProp({
  id: 'igloo', collide: 'round', collideR: 1.7, cat: 'nature', size: [3, 3], color: '#e6eef5',
  build(ctx, x, z, yaw) {
    const g = grp(x, ctx.y, z, yaw, 1);
    leaf(1.6, C.SNOW, 0, 0.45, 0, g).scale.y = 0.85;
    B(0.9, 0.9, 0.9, C.SNOW_D, 0, 0, 1.45, g);
    B(0.5, 0.6, 0.05, 0x2b3a48, 0, 0, 1.92, g);
  }
});
Registry.defineProp({
  id: 'ice_pool', collide: 'round', collideR: 1.5, cat: 'prop', size: [3, 3], color: '#8fd0ec',
  build(ctx, x, z) {
    add(G.cyl(1.75, 1.85, 0.12, 10), C.SNOW_D, x, ctx.y + 0.05, z);
    // Same rippled water as the ponds, inside a dark deep edge, within the snowy rim
    add(G.cyl(1.45, 1.45, 0.14, 10), WATER_SHALLOW, x, ctx.y + 0.09, z);
    waterDisc(1.27, 0.14, 10, x, ctx.y + 0.1, z);
    ctx.addWater(x, z, 1.6, 1.2);
  }
});

/* ── Tropical ──────────────────────────────────────────────── */
decor('palm', null, '#3f9a4a', [1, 1], 0.3, (ctx, x, z, yaw, s, r) => {
  const g = grp(x, ctx.y, z, r(1) * TAU, 0.9 + r(2) * 0.3);
  [0, 1, 2, 3].forEach(i => B(0.28 - i * 0.03, 0.85, 0.28 - i * 0.03, 0x8a6a42, i * 0.04, i * 0.8, 0, g));
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * TAU, m = B(1.5, 0.06, 0.34, 0x3f9a4a, 0.14 + Math.cos(a) * 0.72, 3.25, Math.sin(a) * 0.72, g);
    m.rotation.y = -a; m.rotation.z = -0.35;
  }
});
decor('big_leaf', null, '#2f9a55', [1, 1], 0, (ctx, x, z, yaw, s, r) => {
  const g = grp(x, ctx.y, z, r(1) * TAU, 1);
  add(G.ico(0.14), 0x1f7a40, 0, 0.06, 0, g);                 // gốc nhỏ sát đất (lá vươn ra từ đây)
  for (let i = 0; i < 4; i++) {
    const a = i / 4 * TAU, m = B(0.7, 0.04, 0.32, 0x2f9a55, Math.cos(a) * 0.3, 0.14, Math.sin(a) * 0.3, g);
    m.rotation.y = -a; m.rotation.z = 0.5;                    // vươn từ gốc sát đất, chếch lên (không lơ lửng)
  }
});
decor('flower_bush', null, '#e86e8f', [1, 1], 0, (ctx, x, z, yaw, s, r) => {
  blob(undefined, C.BUSH, x, ctx.y + 0.4, z, 0.55, 0.45, 0.52, r(7) * 3);
  blob(undefined, C.LEAF2, x + 0.3, ctx.y + 0.3, z + 0.2, 0.36, 0.3, 0.34, r(8) * 3);
  const colors = [0xe86e8f, 0xf2c335, 0xff8a3d, 0xc66bd1];
  for (let i = 0; i < 5; i++) {
    const a = r(i) * TAU;
    B(0.14, 0.14, 0.14, colors[i % 4], x + Math.cos(a) * 0.4, ctx.y + 0.5 + r(i + 9) * 0.3, z + Math.sin(a) * 0.4);
  }
});
decor('vine_tree', null, '#3a8a48', [1, 1], 0.6, (ctx, x, z, yaw, s, r) => {
  const g = grp(x, ctx.y, z, r(1) * TAU, 1);
  trunk(g, 3.2, 0.38, 0x6a4a2c);
  crown(g, 3.8, 1.5, spotRand(x, z), JUNGLE_GREENS);
  [[0.9, 0.3], [-0.8, 0.5], [0.2, -1.0]].forEach(([a, b]) => B(0.06, 1.6, 0.06, 0x2f7d3e, a, 1.5, b, g));
});

/* ── Nocturnal ─────────────────────────────────────────────── */
decor('dead_tree', null, '#4a3f4f', [1, 1], 0.3, (ctx, x, z, yaw, s, r) => {
  const g = grp(x, ctx.y, z, r(1) * TAU, 1);
  B(0.34, 2.4, 0.34, 0x4a3f4f, 0, 0, 0, g);
  B(0.18, 1.3, 0.18, 0x4a3f4f, 0.45, 1.8, 0, g).rotation.z = -0.7;
  B(0.16, 1.1, 0.16, 0x4a3f4f, -0.4, 2.0, 0.1, g).rotation.z = 0.65;
});
/* Every glowing material is registered by key: the day cycle turns lamps up at night */
/** Remember where a lamp stands, so night can light the ground around it (ambience.js). */
function addLamp(ctx, x, z, y, kind) {
  if (!ctx.world) return;
  (ctx.world.lamps || (ctx.world.lamps = [])).push({ x, z, y, ground: ctx.y, kind });
}
const glow = (key, color) => kit.customMat('glow|' + key, () => {
  const m = kit.mat(color).clone();
  m.emissive.setHex(color);
  m.emissiveIntensity = 1.1;
  glowMats.set(key, m);
  return m;
});
decor('glow_mushroom', null, '#5fe0c8', [1, 1], 0, (ctx, x, z, yaw, s, r) => {
  for (let i = 0; i < 3; i++) {
    const px = x + (r(i) - 0.5) * 0.6, pz = z + (r(i + 5) - 0.5) * 0.6, h = 0.25 + r(i + 9) * 0.25;
    B(0.07, h, 0.07, 0xc8d8d8, px, ctx.y, pz);
    add(G.cone(0.17, 0.14, 6), glow('mush', 0x5fe0c8), px, ctx.y + h + 0.06, pz);
  }
});
decor('night_lamp', null, '#d8483c', [1, 1], 0.25, (ctx, x, z) => {
  B(0.1, 1.5, 0.1, 0x2b2b33, x, ctx.y, z);
  B(0.28, 0.28, 0.28, glow('nightlamp', 0xd8483c), x, ctx.y + 1.5, z);
  addLamp(ctx, x, z, ctx.y + 1.5, 'red');
});

/* ── Fixed-layout structures: river, bridge, low wall, ticket booth ── */
Registry.defineProp({
  id: 'river', cat: 'nature', size: [2, 4], color: '#4fa9df',
  build(ctx, x, z, yaw, s) {
    // A quarter turn (a world stamp turned with R) swaps the footprint, like effDims on the server
    const quarter = (((Math.round((yaw || 0) / (Math.PI / 2)) % 2) + 2) % 2) === 1;
    const w = (quarter ? s.h : s.w) * ctx.cell, d = (quarter ? s.w : s.h) * ctx.cell;
    waterBox(w, 0.05, d, x, ctx.y + 0.01, z);
    // Stone lips along the banks, with a light shallow band just inside them; none where the water runs
    // on into another stretch or under a bridge, so stretches laid side by side read as one lake
    const water = ctx.map ? ctx.map.stamps.filter(o => o !== s && (o.tool === 'river' || o.tool.startsWith('bridge'))) : null;
    const dry = (gx, gz) => !water.some(o => gx >= o.gx && gx < o.gx + o.w && gz >= o.gz && gz < o.gz + o.h);
    const bank = (n, dryAt, lip) => { // runs of dry cells along a side of n cells: lip(middle, length) in metres from its start
      for (let i = 0, from = -1; i <= n; i++) {
        const isDry = i < n && dryAt(i);
        if (isDry && from < 0) from = i;
        if (!isDry && from >= 0) { lip((from + i) / 2 * ctx.cell, (i - from) * ctx.cell); from = -1; }
      }
    };
    [-1, 1].forEach(k => {
      if (water || w >= d) bank(s.w, i => !water || dry(s.gx + i, k < 0 ? s.gz - 1 : s.gz + s.h), (m, len) => {
        B(len, 0.12, 0.14, C.STONE, x - w / 2 + m, ctx.y, z + k * (d / 2 - 0.07));
        B(len, 0.06, 0.16, WATER_SHALLOW, x - w / 2 + m, ctx.y + 0.01, z + k * (d / 2 - 0.22));
      });
      if (water || w < d) bank(s.h, i => !water || dry(k < 0 ? s.gx - 1 : s.gx + s.w, s.gz + i), (m, len) => {
        B(0.14, 0.12, len, C.STONE, x + k * (w / 2 - 0.07), ctx.y, z - d / 2 + m);
        B(0.16, 0.06, len, WATER_SHALLOW, x + k * (w / 2 - 0.22), ctx.y + 0.01, z - d / 2 + m);
      });
    });
    // Stepping stones poking out of the water, fixed per position
    const r = k => hash01(s.gx, s.gz, k), stones = Math.round(Math.max(w, d) / 3);
    for (let i = 0; i < stones; i++)
      add(G.dodeca(0.32), 0x8d949a, x + (r(i * 2) - 0.5) * (w - 0.8), ctx.y + 0.06, z + (r(i * 2 + 1) - 0.5) * (d - 0.8)).scale.set(1.2, 0.5, 1);
    // water: a racer on a wading mount crosses it (race.js control.wade, server move-guard)
    ctx.block({ rect: [x - w / 2, z - d / 2, x + w / 2, z + d / 2], water: true });
  }
});
Registry.defineProp({
  id: 'rock_wall', collide: 'full', cat: 'nature', size: [4, 1], color: '#8f8778',
  build(ctx, x, z, yaw, s) {
    // Theo yaw (xoay 1/4 đổi w,h) để vách chạy đúng cạnh dài sau khi xoay — khớp với collide:'full'.
    const quarter = (((Math.round((yaw || 0) / (Math.PI / 2)) % 2) + 2) % 2) === 1;
    const ew = quarter ? s.h : s.w, eh = quarter ? s.w : s.h;
    const w = ew * ctx.cell, d = eh * ctx.cell, along = w >= d, len = along ? w : d;
    const r = k => hash01(s.gx, s.gz, k);
    const COLORS = [0x9a917f, 0x857c6c, 0xa69c88];
    const n = Math.max(1, Math.round(len / 1.1));
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n - 0.5, h = 2.6 + r(i * 3) * 2.0, wide = 0.85 + r(i * 3 + 1) * 0.3;
      const px = along ? x + t * len : x + (r(i * 3 + 2) - 0.5) * 0.3, pz = along ? z + (r(i * 3 + 2) - 0.5) * 0.3 : z + t * len;
      const m = add(G.dodeca(0.8), COLORS[i % 3], px, ctx.y + h * 0.4, pz);
      m.scale.set(wide, h / 1.4, wide); m.rotation.y = r(i * 3 + 5) * TAU;
      if (r(i * 3 + 7) < 0.4) add(G.dodeca(0.5), COLORS[(i + 1) % 3], px + (along ? 0 : 0.5), ctx.y + 0.3, pz + (along ? 0.5 : 0)).scale.set(1.1, 0.8, 1);
    }
  }
});
decor('stalagmite', null, '#8f8778', [1, 1], 0.4, (ctx, x, z, yaw, s, r) => {
  add(G.cone(0.38, 1.3 + r(1) * 0.9, 6), 0x9a917f, x, ctx.y + 0.7 + r(1) * 0.4, z);
  add(G.cone(0.22, 0.7 + r(2) * 0.4, 6), 0x857c6c, x + 0.32, ctx.y + 0.38, z + (r(3) - 0.5) * 0.4);
});
Registry.defineProp({
  id: 'bridge', cat: 'prop', size: [2, 2], color: '#8a5530',
  build(ctx, x, z, yaw, s) {
    const w = s.w * ctx.cell, d = s.h * ctx.cell;
    // Built in its own turned frame, so a world stamp turned with R crosses the other way (yaw 0 = as before)
    const g = grp(x, ctx.y, z, yaw || 0, 1);
    // In a player's world the bridge brings its own stream, so it reads as a crossing on its own
    // or between two river stamps (the water under the deck is walked over, the rails block)
    if (ctx.decorative) {
      const quarter = (((Math.round((yaw || 0) / (Math.PI / 2)) % 2) + 2) % 2) === 1;
      waterBox(quarter ? d : w, 0.05, quarter ? w : d, x, ctx.y + 0.01, z);
    }
    // The deck clears the tallest paving stone under it (their tops reach 0.16)
    B(w + 0.5, 0.16, d, C.WOOD, 0, 0.06, 0, g);
    [-1, 1].forEach(k => {
      const rz = k * (d / 2 - 0.08);
      B(w + 0.5, 0.08, 0.1, C.WOOD_D, 0, 0.75, rz, g);
      [-1, 1].forEach(e => B(0.14, 0.8, 0.14, C.WOOD_D, e * (w / 2 + 0.15), 0, rz, g));
      ctx.block({ rect: rotatedRect(x, z, yaw || 0, -w / 2 - 0.25, rz - 0.08, w / 2 + 0.25, rz + 0.08) });
    });
  }
});
Registry.defineProp({
  id: 'stone_wall', cat: 'prop', size: [4, 1], color: '#8f8a80',
  build(ctx, x, z, yaw, s) {
    const w = s.w * ctx.cell, d = s.h * ctx.cell;
    if (w === d) { // square footprint (player-zoo 1×1): orient by the player's yaw
      const g = grp(x, ctx.y, z, yaw || 0, 1);
      fence(-w / 2, 0, w / 2, 0, 0, g, 'stone');
      ctx.block({ rect: rotatedRect(x, z, yaw || 0, -w / 2, -0.2, w / 2, 0.2) });
    } else { // main-map walls: a fixed-length run, oriented by its longer side
      if (w > d) fence(x - w / 2, z, x + w / 2, z, ctx.y, undefined, 'stone');
      else fence(x, z - d / 2, x, z + d / 2, ctx.y, undefined, 'stone');
      ctx.block({ rect: [x - w / 2, z - d / 2, x + w / 2, z + d / 2] });
    }
  }
});
Registry.defineProp({
  id: 'ticket_booth', collide: 'round', collideR: 1.4, cat: 'prop', size: [3, 2], color: '#3fa34d',
  build(ctx, x, z, yaw) {
    const g = grp(x, ctx.y, z, yaw, 1);
    B(2.2, 2.3, 1.6, C.SHOP, 0, 0, -0.1, g);
    B(1.5, 0.9, 0.06, 0x2b3a48, 0, 1.05, 0.72, g);            // window
    B(1.8, 0.1, 0.4, 0xece4d2, 0, 0.95, 0.85, g);             // counter
    B(2.6, 0.2, 2.1, C.SHOP_D, 0, 2.3, 0, g);                  // roof
    B(2.3, 0.08, 0.9, kit.stripeMat('#3ea64c', '#f6f3ea'), 0, 2.05, 1.05, g).rotation.x = 0.38;
    B(1.6, 0.55, 0.12, kit.signMats(tt('play2.veTickets'), { w: 320, size: 40, bg: '#2f8a3c', fg: '#ffffff', border: '#21652b' }), 0, 2.5, 0.6, g);
  }
});

/* ── Plaza ─────────────────────────────────────────────────── */
Registry.defineProp({
  id: 'lamp_post', collide: 'round', collideR: 0.25, cat: 'prop', size: [1, 1], color: '#3a3f46',
  build(ctx, x, z) {
    B(0.14, 2.6, 0.14, 0x3a3f46, x, ctx.y, z);
    B(0.34, 0.34, 0.34, glow('lamp', 0xffe8a0), x, ctx.y + 2.6, z);
    addLamp(ctx, x, z, ctx.y + 2.6, 'street');
    B(0.46, 0.06, 0.46, 0x3a3f46, x, ctx.y + 2.94, z);
  }
});
Registry.defineProp({
  id: 'statue', collide: 'round', collideR: 1.3, cat: 'prop', size: [2, 2], color: '#b9bcc2',
  build(ctx, x, z) {
    const g = grp(x, ctx.y, z, 0, 1), S = 0xb9bcc2;
    B(1.9, 0.45, 1.9, 0x9b9a96, 0, 0, 0, g);
    B(1.5, 0.5, 1.5, 0xaaa89f, 0, 0.45, 0, g);
    B(1.2, 0.7, 0.6, S, 0, 0.95, 0, g);
    B(0.6, 0.8, 0.75, S, 0.65, 1.3, 0, g);
    B(0.32, 0.26, 0.42, S, 1.05, 1.5, 0, g);
  }
});
Registry.defineProp({
  id: 'lamp_garden', collide: 'round', collideR: 0.2, cat: 'prop', size: [1, 1], color: '#4a3f35',
  build(ctx, x, z) {
    B(0.12, 1.4, 0.12, 0x4a3f35, x, ctx.y, z);
    add(G.ico(0.26), glow('lamp', 0xffe8a0), x, ctx.y + 1.5, z);
    B(0.3, 0.1, 0.3, 0x4a3f35, x, ctx.y + 1.66, z);
    addLamp(ctx, x, z, ctx.y + 1.5, 'street');
  }
});

Registry.defineProp({
  id: 'info_board', collide: 'round', collideR: 0.35, cat: 'prop', size: [2, 1], color: '#efe3c4',
  build(ctx, x, z, yaw, s) {
    // In a player's world the board shows the phrase its owner picked (s.label, game-data
    // playerZoo.signPhrases, filled in by player-zoo renderStamp); the main zoo keeps its notice
    const own = s && s.label;
    signpost(x, ctx.y, z, yaw, 2.9, [
      { text: own ? tt('play2.bangTin') : tt('play2.soThuBatOn'), w: 2.15, y: 2.35 },
      { text: own || tt('play2.lenLevelDeMo'), w: 2.15, h: 0.45, y: 1.75, tw: 360, th: 64, size: 26, bg: '#f2d27a' },
    ]);
  }
});
