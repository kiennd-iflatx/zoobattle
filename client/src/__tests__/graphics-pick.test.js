// The first-run graphics pick: only without a stored level; storage blocked never throws; a changed level is never overwritten.
const WIN = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36';
const NV = 'ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Direct3D11 vs_5_0 ps_5_0, D3D11)';

function load({ stored, blocked = false, nav = {} }) {
  const mem = { ...(stored ? { 'zoo.settings': JSON.stringify(stored) } : {}) };
  global.localStorage = blocked
    ? { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } }
    : { getItem: k => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = v; } };
  global.navigator = { deviceMemory: 8, hardwareConcurrency: 8, userAgent: WIN, maxTouchPoints: 0, ...nav };
  delete global.matchMedia;
  let mods;
  jest.isolateModules(() => { mods = { Settings: require('../game/settings.js').Settings, gp: require('../game/graphics-pick.js') }; });
  return { ...mods, mem };
}
const gpuOf = () => NV;

describe('pickOnFirstRun', () => {
  test('no stored level: picks, applies and stores it', () => {
    const { Settings, gp, mem } = load({});
    expect(gp.pickOnFirstRun({}, gpuOf, () => null)).toEqual({ level: 'high', why: 'strong' });
    expect(Settings.get('quality')).toBe('high');
    expect(JSON.parse(mem['zoo.settings']).quality).toBe('high');
    expect(gp.lastPick()).toBe('high:strong');
  });
  test('a weak PC drops to low, WebGPU adapter name wins over the context', () => {
    const { Settings, gp } = load({ nav: { hardwareConcurrency: 4 } });
    gp.pickOnFirstRun({ gpuName: 'swiftshader' }, gpuOf, () => null);
    expect(Settings.get('quality')).toBe('low');
  });
  test('a stored level is never overwritten', () => {
    const { Settings, gp } = load({ stored: { quality: 'low' } });
    expect(gp.pickOnFirstRun({}, gpuOf, () => null)).toBeNull();
    expect(Settings.get('quality')).toBe('low');
    expect(gp.lastPick()).toBe('');
  });
  test('after the player changes it in Settings, the next load does not pick', () => {
    const a = load({});
    a.gp.pickOnFirstRun({}, gpuOf, () => null);
    a.Settings.set('quality', 'medium');
    const b = load({ stored: JSON.parse(a.mem['zoo.settings']) });
    expect(b.gp.pickOnFirstRun({}, gpuOf, () => null)).toBeNull();
    expect(b.Settings.get('quality')).toBe('medium');
  });
  test('storage blocked: no throw, the pick still applies in memory', () => {
    const { Settings, gp } = load({ blocked: true });
    expect(() => gp.pickOnFirstRun({}, gpuOf, () => null)).not.toThrow();
    expect(Settings.get('quality')).toBe('high');
  });
  test('missing navigator readings and a throwing GPU read never throw', () => {
    const { Settings, gp } = load({ nav: { deviceMemory: undefined, hardwareConcurrency: 0 } });
    expect(() => gp.pickOnFirstRun({}, () => { throw new Error('x'); }, () => null)).not.toThrow();
    expect(['medium', 'high']).toContain(Settings.get('quality'));
  });
});
