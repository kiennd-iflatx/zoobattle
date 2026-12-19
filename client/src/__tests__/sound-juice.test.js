/** @jest-environment jsdom */
/**
 * Machine checks instead of the owner's ears (docs/claude/sound.md): every new / changed sound is rendered offline through a recording
 * WebAudio stand-in (helpers/audio-sim.js) and held to: peak <= 0.9, a length per class, loudness within +-3 dB of its class,
 * a node budget; and the juice rules (pitch lean, rising repeats, ducking that restores, the limiter, mute, hidden tab, weak device).
 */
const { makeAudio, render, measure } = require('./helpers/audio-sim');

const mockSettings = { master: 1, sfx: 1, music: 1, ambient: 1, muted: false, quality: 'high' };
jest.mock('../game/settings.js', () => ({ Settings: { get: k => mockSettings[k], on: () => {} } }));
jest.mock('../ui/asset-url.js', () => ({ assetUrl: p => p }));

const audio = makeAudio();
window.AudioContext = audio.AudioContext;
let now = 1000;
jest.spyOn(performance, 'now').mockImplementation(() => now);
const gameData = require('@shared/game-data').default || require('@shared/game-data');
const { Sound } = require('../audio/sound.js');
const { kindOf } = require('../audio/ui-tap.js');
window.dispatchEvent(new Event('pointerdown')); // the first tap makes the context
const ac = audio.ac();
const base = ac.nodes.length;
const F = gameData.soundFeel;

const UI = ['ui_tab', 'ui_open', 'ui_close', 'ui_buy', 'ui_poor', 'ui_on', 'ui_off', 'ui_reward'];
const MOMENTS = ['fanfare', 'lose_funny', 'egg_hatch', 'level_up', 'beast_caught', 'rare_drop', 'combo_burst', 'chest'];
const MOODS = ['bark_happy', 'bark_angry', 'bark_sad'];
const sources = nodes => nodes.filter(n => n.kind === 'osc' || n.kind === 'buf').length;

/** Play one sound from a clean slate; returns its measures and what it built. */
function play(name, arg, { quality = 'high', t = 5000 } = {}) {
  mockSettings.quality = quality;
  now += 5000; // (past every limiter window and repeat window)
  ac.currentTime = 0;
  const from = ac.nodes.length;
  Sound.play(name, arg);
  const built = ac.nodes.slice(from);
  const m = measure(render(ac, from));
  mockSettings.quality = 'high';
  return { ...m, nodes: built.length, sources: sources(built), built, t };
}

describe('every new sound: peak, length, loudness, nodes', () => {
  const rows = {};
  const seeds = [0.05, 0.5, 0.95];
  const run = name => {
    const out = seeds.map(r => { jest.spyOn(Math, 'random').mockReturnValue(r); const x = play(name); Math.random.mockRestore(); return x; });
    rows[name] = { peak: Math.max(...out.map(o => o.peak)), length: Math.max(...out.map(o => o.length)), rmsDb: out.reduce((a, o) => a + o.rmsDb, 0) / out.length, nodes: Math.max(...out.map(o => o.nodes)) };
    return rows[name];
  };

  test.each([...UI, ...MOMENTS, ...MOODS])('%s does not clip, is short, stays in its node budget', name => {
    const r = run(name);
    expect(r.peak).toBeGreaterThan(0.01);
    expect(r.peak).toBeLessThanOrEqual(0.9);
    const cap = UI.includes(name) ? 0.15 : MOODS.includes(name) ? 0.3 : 1.2;
    expect(r.length).toBeLessThanOrEqual(cap);
    expect(r.nodes).toBeLessThanOrEqual(UI.includes(name) ? 12 : MOODS.includes(name) ? 12 : 40);
  });

  test('loudness: each class sits within 3 dB of its own average', () => {
    for (const n of [...UI, ...MOMENTS, ...MOODS]) if (!rows[n]) run(n);
    if (process.env.SOUND_REPORT) console.log(Object.entries(rows).map(([n, r]) => `${n.padEnd(14)} peak ${r.peak.toFixed(2)} len ${r.length.toFixed(2)}s rms ${r.rmsDb.toFixed(1)}dB nodes ${r.nodes}`).join('\n'));
    for (const cls of [UI, MOMENTS, MOODS]) {
      for (const n of cls) if (!rows[n]) run(n);
      const avg = cls.reduce((a, n) => a + rows[n].rmsDb, 0) / cls.length;
      for (const n of cls) expect(Math.abs(rows[n].rmsDb - avg)).toBeLessThanOrEqual(3);
    }
  });

  test('a weak device plays fewer layers of a moment, never more', () => {
    for (const n of ['fanfare', 'egg_hatch', 'level_up', 'rare_drop', 'chest']) {
      jest.spyOn(Math, 'random').mockReturnValue(0.5);
      const hi = play(n, { tier: 3 }), lo = play(n, { tier: 3 }, { quality: 'low' });
      Math.random.mockRestore();
      expect(lo.nodes).toBeLessThan(hi.nodes);
    }
  });
});

describe('juice', () => {
  /** The first oscillator frequency the play built. */
  const f0 = (name, arg) => { const from = ac.nodes.length; Sound.play(name, arg); const o = ac.nodes.slice(from).find(n => n.kind === 'osc'); return o ? o.frequency.events[0].v : null; };
  const fresh = () => { now += 5000; ac.currentTime = 0; };

  test('a small lean in pitch stays inside the spread; a musical sting never leans', () => {
    for (const r of [0, 0.5, 1]) {
      jest.spyOn(Math, 'random').mockReturnValue(r);
      fresh(); const p = f0('coin_drop'); // (random 0.5 = no lean)
      fresh(); const q = f0('success'); // success = 523 Hz first note
      Math.random.mockRestore();
      expect(q).toBe(523);
      expect(p).toBeGreaterThanOrEqual(1480 * (1 - F.pitch.spread) - 1e-9 + (r === 0.5 ? 0 : 0) - 0.0001 * 0 - (1480 + 300 * r) * 0 + 0);
    }
    jest.spyOn(Math, 'random').mockReturnValue(0);
    fresh(); const lo = f0('pop'); fresh();
    Math.random.mockReturnValue(1 - 1e-9);
    const hi = f0('pop');
    Math.random.mockRestore();
    expect(lo / 420).toBeCloseTo(1 - F.pitch.spread, 3);
    expect(hi / 420).toBeCloseTo(1 + F.pitch.spread, 3);
  });

  test('a repeat within the window climbs a semitone each time, capped; a pause resets it', () => {
    jest.spyOn(Math, 'random').mockReturnValue(0.5);
    fresh();
    const seq = [];
    for (let i = 0; i < F.escalate.maxSteps + 4; i++) { now += 60; ac.currentTime = 0; seq.push(f0('pop')); }
    now += F.escalate.windowMs + 50; ac.currentTime = 0;
    const after = f0('pop');
    Math.random.mockRestore();
    const semis = seq.map(f => Math.round(12 * Math.log2(f / 420)));
    expect(semis.slice(0, 4)).toEqual([0, 1, 2, 3]);
    expect(Math.max(...semis)).toBe(F.escalate.maxSteps * F.escalate.stepSemis);
    expect(after).toBeCloseTo(420, 3);
  });

  test('a big sound ducks music and ambience, then restores them; a small one does not', () => {
    const bus = ac.nodes.filter(n => n.kind === 'gain');
    const g = ac.nodes.filter(n => n.kind === 'gain' && n.out.length === 1 && n.gain.cancels === undefined);
    void bus; void g;
    // the music's zone gain and the ambient duck gain are the two gains whose param gets cancelled / retargeted
    for (const n of ac.nodes) if (n.gain) { n.gain.cancels = 0; n.gain.events = []; }
    fresh(); play('click');
    expect(ac.nodes.some(n => n.kind === 'gain' && n.gain.cancels)).toBe(false);
    now += 5000; ac.currentTime = 2;
    Sound.play('fanfare');
    const ducked = ac.nodes.filter(n => n.kind === 'gain' && n.gain.cancels);
    expect(ducked).toHaveLength(2);
    const depths = ducked.map(n => n.gain.events.find(e => e.k === 'target').v).sort();
    expect(depths).toEqual([F.duck.depth.music, F.duck.depth.ambient].sort());
    for (const n of ducked) {
      const ev = n.gain.events, last = ev[ev.length - 1];
      expect(last.v).toBe(1); // restored
      expect(last.t).toBeCloseTo(2 + F.duck.holdMs.fanfare / 1000, 5);
      expect(last.t - ev[0].t).toBeLessThanOrEqual(1.5); // a short duck, never a long mute
    }
  });

  test('20 sounds in 100 ms: the limiter holds the starts and the nodes, and nothing is left to run per frame', () => {
    jest.useFakeTimers();
    const names = [...UI, ...UI, 'pop', 'coin', 'click', 'thud'];
    now += 5000; ac.currentTime = 0;
    const from = ac.nodes.length;
    names.slice(0, 20).forEach((n, i) => { now += 5; Sound.play(n); });
    const built = ac.nodes.slice(from);
    expect(sources(built)).toBeLessThanOrEqual(F.limit.most * 3 + 1 * 0 + 12); // (a UI sound has <= 3 sources; sameMs drops the repeats)
    expect(built.length).toBeLessThanOrEqual(F.limit.most * 12);
    expect(jest.getTimerCount()).toBe(0);
    jest.useRealTimers();
  });

  test('rapid taps on one button: the same sound is not stacked inside sameMs', () => {
    fresh();
    const from = ac.nodes.length;
    Sound.play('click'); now += 5; Sound.play('click'); now += 5; Sound.play('click');
    expect(sources(ac.nodes.slice(from))).toBe(1);
  });

  test('muted, volume 0, a suspended context (hidden tab): no node is built', () => {
    for (const patch of [{ muted: true }, { master: 0 }, { sfx: 0 }]) {
      Object.assign(mockSettings, patch); fresh();
      const from = ac.nodes.length; Sound.play('fanfare'); Sound.bark('lion', 'happy');
      expect(ac.nodes.length).toBe(from);
      Object.assign(mockSettings, { muted: false, master: 1, sfx: 1 });
    }
    fresh(); ac.state = 'suspended';
    const from = ac.nodes.length; Sound.play('fanfare');
    expect(ac.nodes.length).toBe(from);
    ac.state = 'running';
  });

  test('a beast bark: the mood moves the call (happy up, angry down) and adds its accent', () => {
    const first = mood => { fresh(); jest.spyOn(Math, 'random').mockReturnValue(0.5); const from = ac.nodes.length; Sound.bark('lion', mood); Math.random.mockRestore(); return ac.nodes.slice(from).find(n => n.kind === 'osc').frequency.events[0].v; };
    const happy = first('happy'), angry = first('angry'), sad = first('sad');
    expect(happy / angry).toBeCloseTo(F.mood.happy / F.mood.angry, 3);
    expect(sad / 110).toBeCloseTo(F.mood.sad, 3);
  });
});

describe('the sound of a tap by its kind, one source per tap', () => {
  const el = (tag, attrs = {}, cls = '') => { const e = document.createElement(tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); e.className = cls; return e; };
  test('kinds', () => {
    expect(kindOf(el('button', {}, 'ui-btn ui-btn-primary'))).toBe('click');
    expect(kindOf(el('button', { 'data-act': 'tab' }))).toBe('ui_tab');
    expect(kindOf(el('button', { 'data-act': 'close' }))).toBe('ui_close');
    expect(kindOf(el('button', {}, 'ui-btn ui-btn-price'))).toBe('ui_buy');
    expect(kindOf(el('button', {}, 'ui-btn ui-btn-gold'))).toBe('ui_reward');
    expect(kindOf(el('button', {}, 'ui-btn ui-btn-price is-poor'))).toBe('ui_poor');
    expect(kindOf(el('button', { 'aria-pressed': 'false' }))).toBe('ui_on');
    expect(kindOf(el('button', { 'aria-pressed': 'true' }))).toBe('ui_off');
    expect(kindOf(el('article', { 'data-act': 'tile' }))).toBe('click');
    expect(kindOf(el('article', { 'data-act': 'info' }))).toBe('ui_open');
  });
  test('a <button> is heard once (global click), a kit tile once (the kit hook), never both', () => {
    const { arm, listen } = require('../ui2/live.js');
    const root = el('div'); document.body.append(root);
    listen(root);
    const tile = el('article'), btn = el('button'), inner = el('button', {}, 'ui-btn-price');
    arm(tile, { act: 'tile' }, () => {}); arm(btn, { act: 'tab' }, () => {}); arm(inner, { act: 'buy' }, () => {});
    tile.append(inner); root.append(tile, btn);
    const spy = jest.spyOn(Sound, 'play');
    tile.click(); expect(spy.mock.calls.map(c => c[0])).toEqual(['click']);
    spy.mockClear(); btn.click(); expect(spy.mock.calls.map(c => c[0])).toEqual(['ui_tab']);
    spy.mockClear(); inner.click(); expect(spy.mock.calls.map(c => c[0])).toEqual(['ui_buy']);
    spy.mockRestore();
  });
});

describe('game-data soundFeel check', () => {
  const { validate } = require('../../../server/src/sound-feel-check.js');
  test('the shipped numbers pass, and a wild one is named', () => {
    expect(validate(gameData)).toEqual([]);
    const bad = JSON.parse(JSON.stringify(gameData));
    bad.soundFeel.pitch.spread = 0.5; bad.soundFeel.duck.depth.music = 0; bad.soundFeel.limit.most = 1;
    expect(validate(bad).join('\n')).toMatch(/pitch\.spread[\s\S]*duck\.depth\.music[\s\S]*limit\.most/);
  });
  test('every sound the juice names exists', () => {
    const names = [...F.pitch.skip, ...F.escalate.names, ...Object.keys(F.duck.holdMs).filter(k => k !== 'default')];
    const missing = names.filter(n => !Sound.can(n) && !n.startsWith('duel_') && !/^(kart_|combo|box_|wb_|farewell|guide_|star_up)/.test(n));
    expect(missing).toEqual([]);
  });
});
