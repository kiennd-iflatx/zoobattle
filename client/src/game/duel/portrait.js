/**
 * The small picture of a player on the VS screen and the HUD plate: the same person the end screen draws (fight.js
 * makePerson: character, outfit, hair, and my Phong cách), drawn ONCE off screen on the duel's renderer into a render
 * target and copied to a canvas, then kept. No live scene per face; the flat 2D avatar (ui/avatar.js) stays as the
 * stand-in until the picture lands (and where a renderer cannot give one).
 */
import * as THREE from 'three';
import { makePerson, castKey } from './fight.js';
import { FRAME } from './portrait-frame.js';

const W = 256, H = 288;     // the target (a row of 256 px is a whole number of WebGPU's 256-byte steps)
const OUT = [128, 144];     // the canvas handed out
const KEPT = 8;
const kept = new Map();   // key → canvas, or a promise while it is being made

/**
 * @param stage the duel's Stage (player.js)  @param who `true` (me) or the foe `{ worn, hair }`  @param bg the plate colour behind
 * @returns {Promise<HTMLCanvasElement|null>} null when it cannot be drawn
 */
export function portrait(stage, id, who, bg = 0xbfe0f2) {
  const key = `${castKey(id, who)}|${bg}|${who === true ? 'me' : ''}`;
  if (kept.has(key)) return Promise.resolve(kept.get(key));
  const renderer = stage.engine && stage.engine.renderer;
  if (!renderer) return Promise.resolve(null);
  const o = makePerson(id, who === true ? true : who && (who.worn || who.hair) ? who : null);
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(18, W / H, 0.1, 60);
  const target = new THREE.WebGLRenderTarget(W, H, { samples: 4 });
  const done = () => { o.drop(); target.dispose(); scene.clear(); };
  try {
    scene.background = new THREE.Color(bg);
    const sun = new THREE.DirectionalLight(0xfff4e2, 0.62);
    sun.position.set(-2.4, 4.2, 4.6);
    scene.add(new THREE.HemisphereLight(0xffffff, 0xeadfc8, 0.74), sun, o.root);
    target.texture.colorSpace = renderer.outputColorSpace;
    o.s = 1;
    const m = o.m, k = m.g.scale.y, wide = !!o.flair;
    cam.position.set(0, 1, 5);
    for (let i = 0; i < (wide ? 40 : 1); i++) { o.camera = cam; o.update(0.05); m.g.rotation.y = m.heading; }  // (an aura and its sparkles run a while first)
    const f = FRAME(o.eyes, k, wide), d = f.span / 2 / Math.tan(9 * Math.PI / 180);
    cam.position.set(0, f.y + d * 0.08, d); cam.lookAt(0, f.y, 0); cam.updateMatrixWorld();
    renderer.setRenderTarget(target);
    renderer.render(scene, cam);
    renderer.setRenderTarget(null);
    const read = renderer.isWebGPURenderer ? renderer.readRenderTargetPixelsAsync(target, 0, 0, W, H)
      : renderer.readRenderTargetPixelsAsync(target, 0, 0, W, H, new Uint8Array(W * H * 4));
    const p = read.then(px => {
      const sheet = document.createElement('canvas');
      sheet.width = W; sheet.height = H;
      const g = sheet.getContext('2d'), img = g.createImageData(W, H), row = W * 4;
      for (let y = 0; y < H; y++) img.data.set(px.subarray(y * row, (y + 1) * row), (renderer.isWebGPURenderer ? y : H - 1 - y) * row); // (classic reads bottom-up)
      for (let i = 3; i < img.data.length; i += 4) img.data[i] = 255;
      g.putImageData(img, 0, 0);
      const out = document.createElement('canvas');
      out.width = OUT[0]; out.height = OUT[1];
      const c = out.getContext('2d');
      c.imageSmoothingQuality = 'high';
      c.drawImage(sheet, 0, 0, OUT[0], OUT[1]);
      kept.set(key, out);
      if (kept.size > KEPT) kept.delete(kept.keys().next().value);
      return out;
    }).catch(e => { console.error(e); return null; }).finally(done);
    return p;
  } catch (e) { console.error(e); renderer.setRenderTarget(null); done(); return Promise.resolve(null); }
}
