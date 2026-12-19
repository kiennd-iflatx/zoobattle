/**
 * Every shader hook the game names (a material's customProgramCacheKey) has its TSL twin in engine/gpu/looks.js:
 * without one the WebGPU path draws that material plain (2026-12-08: the animal batch had none, so every batched
 * animal, Linh Thú and companion was gone with ?gpu=1). A static scan of the sources, no renderer needed.
 */
import fs from 'fs';
import path from 'path';

const SRC = path.resolve(__dirname, '..');
// Hooks the WebGPU path never meets: depth copies (WebGPU draws shadows from the main material's
// castShadowPositionNode, never customDepthMaterial) and the classic glass (engine.js installs glass-fx only on WebGL)
const NO_TWIN = new Set(['refractGlass', 'transmission']);

function sources(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(d => {
    const p = path.join(dir, d.name);
    if (d.isDirectory()) return /__tests__|lab$/.test(d.name) ? [] : sources(p);
    return /\.js$/.test(d.name) && !/lab/.test(d.name) ? [p] : [];
  });
}

/** The hook names a `customProgramCacheKey = () => …` line can give (a ternary of two literals gives both). */
function namesOf(rhs) {
  const out = [];
  const cat = rhs.match(/'([\w-]+)'\s*\+\s*\(\s*\w+\s*\?\s*'([\w-]*)'\s*:\s*'([\w-]*)'\s*\)/);
  if (cat) return [cat[1] + cat[2], cat[1] + cat[3]];
  for (const m of rhs.matchAll(/'([^']*)'/g)) out.push(...m[1].split('|'));
  return out.filter(Boolean);
}

describe('WebGPU twins of the shader hooks', () => {
  const looks = fs.readFileSync(path.join(SRC, 'engine/gpu/looks.js'), 'utf8');
  const hooks = [];
  for (const file of sources(SRC)) {
    for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
      const m = line.match(/customProgramCacheKey\s*=\s*(?:\w+\.customProgramCacheKey\s*=\s*)?\(\)\s*=>\s*(.*)$/);
      if (m) for (const name of namesOf(m[1])) hooks.push({ name, file: path.relative(SRC, file) });
    }
  }

  it('finds the hooks (the scan works)', () => {
    expect(hooks.map(h => h.name)).toEqual(expect.arrayContaining(['crowdInst', 'animInst', 'personSkin', 'pixel-fx-block']));
  });

  it('every hook named in the game has a twin (or is a depth copy / WebGL-only glass)', () => {
    const missing = hooks.filter(({ name }) => {
      if (/Depth\d*$/.test(name) || NO_TWIN.has(name)) return false;
      if (name.endsWith('-')) return !looks.includes(`startsWith('${name}')`);
      return !new RegExp(`^\\s*'?${name.replace(/-/g, '\\-')}'?\\s*[:,]|=== '${name}'`, 'm').test(looks); // a SIMPLE entry or a hookSteps case
    });
    expect(missing).toEqual([]);
  });
});
