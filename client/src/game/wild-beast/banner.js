/**
 * Thú Hoang's banner at the Sân Khấu of Sở Thú: the face and the name of the one who fought best in the last round hang on two
 * posts behind a corner of the stands (not the corner of the sign) until the next round starts. The server says who (MSG.WILD
 * 'end' banner, 'banner' to one who comes in: server/src/wild-beast/runner.js); this draws one cloth, rebuilt when it changes.
 * A cloth is one box with one small canvas picture (the face is the character's own front picture, ui/avatar.js).
 */
import { stageOf, faceAt } from '@shared/show-stage';
import { C } from '../config.js';
import { B, grp, kit } from '../../engine/kit.js';
import { Registry } from '../../engine/registry.js';
import { getWorld } from '../state.js';
import { zooMap } from '../map-model.js';
import { onFrame } from '../frame-hooks.js';
import { drawAvatar } from '../../ui/avatar.js';
import { t, shownName } from '../../i18n.js';

const K = 3;            // the stand's corner it hangs at (the sign is at 5)
const W = 2.4, H = 1.5; // m: the cloth
let want = null;        // { name, characterId, species, won } or null: the banner there should be
let built = null;       // { world, key, group }

const keyOf = d => (d ? `${d.name}|${d.characterId}` : '');

function cloth(d) {
  return kit.toonMat({ map: kit.canvasTex(256, 160, (g, w, h) => {
    g.fillStyle = '#8a2f2a'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#f4e6c4'; g.fillRect(8, 8, w - 16, h - 16);
    g.fillStyle = '#8a2f2a'; g.font = "800 20px Nunito, 'Segoe UI', sans-serif"; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(t('wild.bannerTitle'), w / 2, 26);
    const ch = Registry.characters.get(d.characterId) || [...Registry.characters.values()][0], face = document.createElement('canvas');
    try { drawAvatar(face, ch.look, 4); g.imageSmoothingEnabled = false; g.drawImage(face, w / 2 - 36, 40, 72, 88); } catch (e) { console.error(e); }
    g.fillStyle = '#4a2e17'; g.font = "800 20px Nunito, 'Segoe UI', sans-serif";
    const shown = shownName(d.name), name = shown.length > 16 ? `${shown.slice(0, 15)}…` : shown;
    g.fillText(name, w / 2, 142);
  }) });
}

function place(world) {
  const s = stageOf((zooMap.stamps || []).find(o => o.tool === 'show_stage'));
  if (!s || !world) return null;
  const f = K * Math.PI / 4, sd = faceAt(K, s.standOut).dist + 0.35, top = s.tiers * s.tierH;
  const at = (lx, lz) => [s.cx + lx * Math.cos(f) - lz * Math.sin(f), s.cz + lx * Math.sin(f) + lz * Math.cos(f)];
  const g = grp(0, 0, 0, 0, 1, world.dynamicRoot);
  for (const lx of [-W / 2 - 0.2, W / 2 + 0.2]) { const [x, z] = at(lx, sd); B(0.3, top + 2.75, 0.3, C.WOOD_D, x, 0, z, g); }
  const [bx, bz] = at(0, sd);
  B(W + 0.7, 0.2, 0.3, C.WOOD, bx, top + 2.6, bz, g);
  const [x, z] = at(0, sd - 0.05), cloth3 = B(W, H, 0.08, cloth(want), x, top + 1.1, z, g);
  cloth3.rotation.y = Math.PI - f; // its face (+z) turned to the middle of the ring, as the sign's
  return g;
}

function drop() {
  if (!built) return;
  if (built.group.parent) built.group.parent.remove(built.group);
  built.group.traverse(o => { if (o.material && o.material.map) o.material.map.dispose(); });
  built = null;
}

/** The banner to hang (null: take it down). */
export function setBanner(d) { want = d && d.name ? d : null; }

onFrame('wildBanner', () => {
  const w = getWorld();
  if (built && (built.world !== w || built.key !== keyOf(want))) drop();
  if (!built && want && w) { const group = place(w); if (group) built = { world: w, key: keyOf(want), group }; }
});
