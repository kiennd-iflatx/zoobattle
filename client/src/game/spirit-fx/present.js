/** Comic word + a toy sound, shared by the Linh Thú effects. Safe when audio is not awake yet. */
import * as THREE from 'three';
import { sfxText } from '../../ui/sfx-text.js';
import { Sound } from '../../audio/sound.js';
import { t, hasText } from '../../i18n.js';

/** Same wooden outline as the game's comic words (sfx-text / "TỔ QUẠ!"). Inline so a pale tone cannot vanish on grass. */
const INK = {
  sun: '#ffd23f', roof: '#ff5a3c', water: '#7fd0ff', leaf: '#c6ef70',
};

export function say(model, text, tone = 'sun', height = 2.2, size) {
  if (!model || !text) return null;
  const m = model.g ? model : { g: model.isObject3D ? model : null };
  if (!m.g) return null;
  const el = sfxText(m, hasText(text) ? t(text) : text, tone, height);
  if (el) {
    el.style.fontSize = size || '2.15rem';
    el.style.color = INK[tone] || INK.roof;
    el.style.webkitTextStroke = '4px #4a3320';
    el.style.paintOrder = 'stroke fill';
    el.style.textShadow = '0 4px 0 #4a3320';
  }
  return el;
}

export function blip(name, arg) {
  try { Sound.play(name, arg); } catch (_) { /* no audio yet */ }
}

/** A tiny object the comic word can sit on, at a world point. Caller removes it. Big, outlined, readable from the game camera. */
export function wordAt(parent, x, y, z, text, tone = 'sun', height = 1.4, size = '2.8rem') {
  if (!parent || !text) return null;
  const g = new THREE.Group();
  g.position.set(x, y, z);
  parent.add(g);
  say({ g }, text, tone, height, size);
  return g;
}
