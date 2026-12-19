/**
 * Binary snapshots ("wire 2"): the hot SNAPSHOT / FULL_SNAPSHOT message as one compact binary frame instead of
 * JSON (the one source: wire.js only re-exports it for require). A client asks for it with `wire=2` in the
 * Socket.IO query and reads the frames through `attachWire(socket.io)`; a client that does not ask (an old tab,
 * a test) keeps the JSON messages.
 *
 * The server writes each agent's record once per tick (`encodeRecord`) and only copies records into each
 * player's frame (`frame`), so a crowd costs memcpy, not JSON per player. Frames go uncompressed: quantised
 * numbers barely deflate, and deflate per player was the biggest cost of a crowded room.
 *
 * Frame:  TAG, kind (1 delta · 2 full · 3 events only), flags (1 views · 2 out · 4 whole · 8 events), tick (varint),
 *         ms (f64), time (f64), n (varint) + n records, [out: n + agent ids], [whole: byte length + UTF-8 JSON array
 *         of agent objects], [events: n + n × (byte length + a Socket.IO packet as text, e.g. 2["chat:broadcast",{…}])]
 * Events are the room's messages about other players (chat, joins, looks…) that a crowded room holds until the
 * tick and sends inside this frame (server socket-outbox.js): one frame a tick instead of one per message. The
 * client hands them to Socket.IO before the snapshot, as if they had come one by one.
 * Record: id (varint), type·state byte (type 2 bits: PACK_TYPES; state 6 bits: STATES index, 63 = string
 *         follows), flags (1 extras · 2 age · 4 wide · 8 type string), [type string], [state string],
 *         x, z (cm: int16, int32 when wide), heading (u8, 256 steps a turn), vel (zigzag varint, 5 cm/s),
 *         [age ms (varint)], [extras: byte length + UTF-8 JSON of { act, carry, posture, link }]
 * Strings are varint byte length + UTF-8. Decoded agents look like protocol `unpackAgent` objects (x, z to the
 * cm, h to 1.4°, vel to 5 cm/s); agents of the whole section are full agent objects (name, look…) marked
 * `whole: true`.
 */
export const WIRE = 2;
export const TAG = 0xb5;
const KIND_DELTA = 1, KIND_FULL = 2, KIND_EVENTS = 3;
const F_VIEWS = 1, F_OUT = 2, F_WHOLE = 4, F_EVENTS = 8;
const R_EXTRAS = 1, R_AGE = 2, R_WIDE = 4, R_TYPE = 8;
const TYPES: string[] = ['player', 'npc', 'animal', 'vendor'];
export const STATES: string[] = ['stand', 'walk', 'run', 'idle', 'wander', 'graze', 'rest', 'sit', 'swim', 'go', 'fall', 'hop', 'happy',
  'care', 'called', 'patrol', 'chase', 'peck', 'celebrate', 'moment', 'held', 'eat', 'sleep', 'dance', 'wave', 'jump'];
const STATE_STR = 63;
const EXTRAS: string[] = ['act', 'carry', 'posture', 'link'];
const TURN = Math.PI * 2;

export interface FrameHead { kind?: 'delta' | 'full' | 'events'; tick?: number; ms?: number; time?: number; views?: boolean }
export interface WireSnapshot { tick: number; ms: number; time: number; agents: any[]; out?: number[]; full?: boolean; views?: boolean; events?: string[]; eventsOnly?: boolean }

const enc = new TextEncoder(), dec = new TextDecoder();

interface Writer { b: Uint8Array; dv: DataView | null; n: number }

/** A growing byte buffer. */
function writer(size = 64): Writer { return { b: new Uint8Array(size), dv: null, n: 0 }; }
function room(w: Writer, k: number): void {
  if (w.n + k <= w.b.length) return;
  const b = new Uint8Array(Math.max(w.b.length * 2, w.n + k));
  b.set(w.b.subarray(0, w.n)); w.b = b; w.dv = null;
}
function u8(w: Writer, v: number): void { room(w, 1); w.b[w.n++] = v & 255; }
function varint(w: Writer, v: number): void {
  room(w, 8);
  v = Math.max(0, Math.floor(v));
  while (v >= 128) { w.b[w.n++] = (v % 128) | 128; v = Math.floor(v / 128); }
  w.b[w.n++] = v;
}
const zig = (v: number): number => (v >= 0 ? v * 2 : -v * 2 - 1);
const unzig = (v: number): number => (v % 2 === 0 ? v / 2 : -(v + 1) / 2);
function view(w: Writer): DataView { return w.dv || (w.dv = new DataView(w.b.buffer, w.b.byteOffset, w.b.byteLength)); }
function i16(w: Writer, v: number): void { room(w, 2); view(w).setInt16(w.n, v, true); w.n += 2; }
function i32(w: Writer, v: number): void { room(w, 4); view(w).setInt32(w.n, v, true); w.n += 4; }
function f64(w: Writer, v: number): void { room(w, 8); view(w).setFloat64(w.n, v, true); w.n += 8; }
function bytes(w: Writer, a: Uint8Array): void { room(w, a.length); w.b.set(a, w.n); w.n += a.length; }
function str(w: Writer, s: unknown): void { const a = enc.encode(String(s)); varint(w, a.length); bytes(w, a); }
const done = (w: Writer): Uint8Array => w.b.subarray(0, w.n);

/** Heading to a byte (256 steps a turn) and back, in (-π, π]. */
export const headingByte = (h: number | undefined): number => Math.round(((h || 0) % TURN) / TURN * 256) & 255;
export const byteHeading = (q: number): number => { const h = q * TURN / 256; return h > Math.PI ? h - TURN : h; };

/** One agent's record (protocol `packAgent` fields, `age` from `reportAge`). */
export function encodeRecord(a: any, age = 0): Uint8Array {
  const w = writer(24);
  varint(w, a.id);
  let t = TYPES.indexOf(a.type);
  let s = !a.state ? 0 : STATES.indexOf(a.state);
  if (s < 0) s = STATE_STR;
  const x = Math.round(a.x * 100), z = Math.round(a.z * 100);
  const wide = x < -32768 || x > 32767 || z < -32768 || z > 32767;
  let ex: Record<string, unknown> | null = null;
  for (const k of EXTRAS) if (a[k]) (ex || (ex = {}))[k] = a[k];
  const flags = (ex ? R_EXTRAS : 0) | (age ? R_AGE : 0) | (wide ? R_WIDE : 0) | (t < 0 ? R_TYPE : 0);
  u8(w, ((t < 0 ? 0 : t) << 6) | s);
  u8(w, flags);
  if (t < 0) str(w, a.type);
  if (s === STATE_STR) str(w, a.state);
  if (wide) { i32(w, x); i32(w, z); } else { i16(w, x); i16(w, z); }
  u8(w, headingByte(a.heading));
  varint(w, zig(Math.round((a.vel || 0) * 20)));
  if (age) varint(w, age);
  if (ex) str(w, JSON.stringify(ex));
  return done(w);
}

/**
 * One player's frame. head = { kind: 'delta' | 'full', tick, ms, time, views? }; records = byte arrays from
 * `encodeRecord` (shared by every player who gets them); out = agent ids now out of view; whole = agent objects
 * sent whole, or a ready UTF-8 JSON array of them (Uint8Array); events = Socket.IO packets as UTF-8 text.
 */
export function frame(head: FrameHead, records: Uint8Array[], out?: number[] | null, whole?: unknown[] | Uint8Array | null, events?: Uint8Array[] | null): Uint8Array {
  let size = 32;
  for (const r of records) size += r.length;
  const wholeBytes = whole && whole.length ? (whole instanceof Uint8Array ? whole : enc.encode(JSON.stringify(whole))) : null;
  if (out) size += out.length * 4 + 4;
  if (wholeBytes) size += wholeBytes.length + 4;
  if (events) for (const e of events) size += e.length + 4;
  const w = writer(size);
  u8(w, TAG);
  u8(w, head.kind === 'full' ? KIND_FULL : head.kind === 'events' ? KIND_EVENTS : KIND_DELTA);
  u8(w, (head.views ? F_VIEWS : 0) | (out && out.length ? F_OUT : 0) | (wholeBytes ? F_WHOLE : 0) | (events && events.length ? F_EVENTS : 0));
  varint(w, head.tick || 0);
  f64(w, head.ms || 0);
  f64(w, head.time || 0);
  varint(w, records.length);
  for (const r of records) bytes(w, r);
  if (out && out.length) { varint(w, out.length); for (const id of out) varint(w, id); }
  if (wholeBytes) { varint(w, wholeBytes.length); bytes(w, wholeBytes); }
  if (events && events.length) { varint(w, events.length); for (const e of events) { varint(w, e.length); bytes(w, e); } }
  return done(w);
}

/** Bytes of a received message (Buffer, ArrayBuffer, typed array), or null. */
function asBytes(data: any): Uint8Array | null {
  if (data instanceof Uint8Array) return data;
  if (data instanceof ArrayBuffer) return new Uint8Array(data);
  if (data && ArrayBuffer.isView(data)) return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
  return null;
}

/** True for a wire-2 frame (any other binary message belongs to Socket.IO). */
export function isFrame(data: unknown): boolean { const b = asBytes(data); return !!b && b.length > 2 && b[0] === TAG; }

/** A frame back to { tick, ms, time, agents, out?, full?, views?, events?, eventsOnly? }. Throws on a broken frame. */
export function decodeFrame(data: unknown): WireSnapshot {
  const b = asBytes(data);
  if (!b || b[0] !== TAG) throw new Error('not a wire frame');
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let p = 1;
  const need = (k: number): void => { if (p + k > b.length) throw new Error('short wire frame'); };
  const rd = (): number => {
    let v = 0, m = 1, c;
    do { need(1); c = b[p++]; v += (c & 127) * m; m *= 128; } while (c & 128);
    return v;
  };
  const rs = (): string => { const n = rd(); need(n); const s = dec.decode(b.subarray(p, p + n)); p += n; return s; };
  need(2);
  const kind = b[p++], flags = b[p++];
  const tick = rd();
  need(16);
  const ms = dv.getFloat64(p, true), time = dv.getFloat64(p + 8, true); p += 16;
  const n = rd(), agents: any[] = new Array(n);
  for (let i = 0; i < n; i++) {
    const id = rd();
    need(2);
    const ts = b[p++], rf = b[p++];
    const type = rf & R_TYPE ? rs() : TYPES[ts >> 6];
    const sc = ts & 63;
    const state = sc === STATE_STR ? rs() : STATES[sc] || 'stand';
    let x: number, z: number;
    if (rf & R_WIDE) { need(8); x = dv.getInt32(p, true); z = dv.getInt32(p + 4, true); p += 8; }
    else { need(4); x = dv.getInt16(p, true); z = dv.getInt16(p + 2, true); p += 4; }
    need(1);
    const o: any = { id, type, x: x / 100, z: z / 100, h: byteHeading(b[p++]), state, vel: unzig(rd()) / 20 };
    if (rf & R_AGE) o.age = rd();
    if (rf & R_EXTRAS) Object.assign(o, JSON.parse(rs()));
    agents[i] = o;
  }
  const res: WireSnapshot = { tick, ms, time, agents };
  if (flags & F_OUT) { const k = rd(); const out: number[] = new Array(k); for (let i = 0; i < k; i++) out[i] = rd(); res.out = out; }
  if (flags & F_WHOLE) for (const o of JSON.parse(rs())) { o.whole = true; agents.push(o); }
  if (flags & F_EVENTS) { const k = rd(); const ev: string[] = new Array(k); for (let i = 0; i < k; i++) ev[i] = rs(); res.events = ev; }
  if (kind === KIND_EVENTS) res.eventsOnly = true;
  if (kind === KIND_FULL) res.full = true;
  if (flags & F_VIEWS) res.views = true;
  return res;
}

/**
 * Teach a Socket.IO client manager (`socket.io`) to read wire-2 frames: the events they carry come out first, as
 * if sent one by one, then the usual 'snapshot' / 'full_snapshot' event with `agents` already decoded. Every
 * other message goes on as before.
 */
export function attachWire(manager: any): boolean {
  const d = manager && manager.decoder;
  if (!d || d.__wire) return false;
  const add = d.add.bind(d);
  d.add = (obj: unknown) => {
    if (typeof obj !== 'string' && !d.reconstructor && isFrame(obj)) {
      const snap = decodeFrame(obj);
      if (snap.events) for (const e of snap.events) add(e);
      if (snap.eventsOnly) return;
      const packet = { type: 2, nsp: '/', data: [snap.full ? 'full_snapshot' : 'snapshot', snap] }; // 2: Socket.IO EVENT
      if (typeof d.emitReserved === 'function') d.emitReserved('decoded', packet); else d.emit('decoded', packet);
      return;
    }
    add(obj);
  };
  d.__wire = true;
  return true;
}

