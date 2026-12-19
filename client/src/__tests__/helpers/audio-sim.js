/**
 * An offline stand-in for WebAudio: records every node and parameter automation a sound builds, and renders the graph to samples
 * (a node renderer of the same graph; no browser). Approximations, the same for every sound so they compare fairly:
 * a filter on a noise source scales it by the share of the spectrum it lets through; a setTargetAtTime counts as an instant jump;
 * panners and compressors pass the signal as is. Good for peak, length, loudness and node counts, not for timbre.
 */
const SR = 16000, NYQ = 24000;

class Param {
  constructor(v = 0) { this.value = v; this.events = []; }
  setValueAtTime(v, t) { this.events.push({ k: 'set', v, t }); return this; }
  exponentialRampToValueAtTime(v, t) { this.events.push({ k: 'exp', v, t }); return this; }
  linearRampToValueAtTime(v, t) { this.events.push({ k: 'lin', v, t }); return this; }
  setTargetAtTime(v, t, tc) { this.events.push({ k: 'target', v, t, tc }); return this; }
  cancelScheduledValues(t) { this.cancels = (this.cancels || 0) + 1; this.events = this.events.filter(e => e.t < t); return this; }
  at(t) {
    let t0 = -Infinity, v0 = this.events.length && this.events[0].k === 'set' && this.events[0].t > t ? this.events[0].v : this.value; // (before its first event a sound's envelope is silent: the sample just ahead of a start)
    for (const e of this.events) {
      if (e.k === 'set' || e.k === 'target') { if (e.t > t) return v0; t0 = e.t; v0 = e.v; continue; }
      if (t <= e.t) {
        if (t <= t0) return v0;
        const u = (t - t0) / (e.t - t0);
        return e.k === 'exp' && v0 > 0 && e.v > 0 ? v0 * Math.pow(e.v / v0, u) : v0 + (e.v - v0) * u;
      }
      t0 = e.t; v0 = e.v;
    }
    return v0;
  }
}

class Node {
  constructor(ac, kind) { this.kind = kind; this.out = []; ac.nodes.push(this); }
  connect(d) { this.out.push(d); return d; }
  disconnect() { this.out = []; }
}

/** @returns {{ AudioContext: Function, ac: () => object }} */
function makeAudio() {
  let last = null;
  class AudioContext {
    constructor() {
      last = this;
      this.nodes = []; this.currentTime = 0; this.state = 'running'; this.sampleRate = SR;
      this.destination = new Node(this, 'destination');
    }
    resume() { this.state = 'running'; return Promise.resolve(); }
    suspend() { this.state = 'suspended'; return Promise.resolve(); }
    decodeAudioData(ab, ok) { ok({}); }
    createGain() { const n = new Node(this, 'gain'); n.gain = new Param(1); return n; }
    createOscillator() { const n = new Node(this, 'osc'); n.type = 'sine'; n.frequency = new Param(440); n.detune = new Param(0); n.start = t => { n.t0 = t; }; n.stop = t => { n.t1 = t; }; return n; }
    createBiquadFilter() { const n = new Node(this, 'filter'); n.type = 'lowpass'; n.frequency = new Param(350); n.Q = new Param(1); n.gain = new Param(0); return n; }
    createBufferSource() { const n = new Node(this, 'buf'); n.playbackRate = new Param(1); n.start = t => { n.t0 = t; }; n.stop = t => { n.t1 = t; }; return n; }
    createStereoPanner() { const n = new Node(this, 'pan'); n.pan = new Param(0); return n; }
    createDynamicsCompressor() { const n = new Node(this, 'comp'); for (const k of ['threshold', 'ratio', 'attack', 'release', 'knee']) n[k] = new Param(0); return n; }
    createBuffer(ch, len) { const d = new Float32Array(len); return { getChannelData: () => d, length: len }; }
  }
  return { AudioContext, ac: () => last };
}

const wave = { sine: p => Math.sin(2 * Math.PI * p), square: p => (p % 1 < 0.5 ? 1 : -1), sawtooth: p => 2 * (p % 1) - 1, triangle: p => 4 * Math.abs((p % 1) - 0.5) - 1 };

/** The ways from a source to the destination (the nodes between). */
function paths(n, dest, trail = []) {
  if (n === dest) return [trail];
  return n.out.flatMap(o => paths(o, dest, [...trail, o]));
}

/** Render the sources created since `from` (index into ac.nodes) to mono samples at SR, through the buses' own gain. */
function render(ac, from, seconds = 1.6) {
  const out = new Float32Array(Math.ceil(seconds * SR));
  const base = ac.nodes[0] ? ac.nodes[0].ac : null; // (unused: times are absolute, the caller resets currentTime to 0 before a play)
  void base;
  for (const src of ac.nodes.slice(from)) {
    if (src.kind !== 'osc' && src.kind !== 'buf') continue;
    for (const chain of paths(src, ac.destination)) {
      const gains = chain.filter(n => n.kind === 'gain'), filters = chain.filter(n => n.kind === 'filter');
      const t0 = src.t0 || 0, t1 = src.t1 === undefined ? t0 + 0.2 : src.t1;
      let phase = 0;
      for (let i = Math.max(0, Math.floor(t0 * SR)); i < Math.min(out.length, Math.ceil(t1 * SR)); i++) {
        const t = i / SR;
        let x;
        if (src.kind === 'osc') {
          phase += (src.frequency.at(t) * Math.pow(2, src.detune.value / 1200)) / SR;
          x = wave[src.type](phase);
        } else {
          x = Math.random() * 2 - 1;
          for (const f of filters) {
            const fc = f.frequency.at(t), q = f.Q.value || 1;
            x *= f.type === 'lowpass' ? Math.sqrt(Math.min(1, fc / NYQ * 1.3)) : f.type === 'highpass' ? Math.sqrt(Math.max(0.02, 1 - fc / NYQ)) : Math.sqrt(Math.min(1, (1.5 * fc) / (q * NYQ)));
          }
        }
        for (const g of gains) x *= g.gain.at(t);
        out[i] += x;
      }
    }
  }
  return out;
}

/** peak, active length (s: from the first to the last sample above 0.2% of full scale) and RMS over that stretch (dB). */
function measure(samples) {
  let peak = 0, first = -1, last = -1;
  for (let i = 0; i < samples.length; i++) {
    const a = Math.abs(samples[i]);
    if (a > peak) peak = a;
    if (a > 0.002) { if (first < 0) first = i; last = i; }
  }
  if (first < 0) return { peak, length: 0, rmsDb: -120 };
  let sum = 0;
  for (let i = first; i <= last; i++) sum += samples[i] * samples[i];
  const rms = Math.sqrt(sum / (last - first + 1));
  return { peak, length: (last - first + 1) / SR, rmsDb: 20 * Math.log10(rms) };
}

module.exports = { makeAudio, render, measure, SR };
