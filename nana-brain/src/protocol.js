// Bridge protocol v1 (game side: shared/resident-bridge.ts): parse game -> brain messages,
// build brain -> game commands. Everything from the game is untrusted data.

// The game server's v1 (shared/resident-bridge.ts, namespace /resident) -> the brain's own tab messages.
// hello -> { t:'hello' }; a `done` carries `err` where the brain reads `why`; 'replaced' (another brain took over) and
// anything unknown is dropped (null). state / visitor / left / chat pass through (parseTabMessage cleans them).
export function fromGame(msg) {
  if (!msg || typeof msg !== 'object') return null;
  if (msg.t === 'state') return msg;
  if (msg.t !== 'event') return null;
  if (msg.kind === 'hello') return { t: 'hello', who: 'nana', build: `game-v${msg.v ?? 1}`, lang: 'vi' };
  if (msg.kind === 'done') return { t: 'event', kind: 'done', id: msg.id, ok: !!msg.ok, why: msg.err ?? msg.why ?? null };
  if (EVENT_KINDS.includes(msg.kind)) return msg;
  return null;
}

export const TAB_TYPES = ['hello', 'state', 'event'];
export const EVENT_KINDS = ['chat', 'near', 'visitor', 'left', 'done', 'weather', 'khia'];
export const CMD_OPS = ['say', 'act', 'goto', 'face', 'activity', 'music', 'body', 'chatEcho'];
const MAX_TEXT = 500;

const str = (v, max = MAX_TEXT) => (typeof v === 'string' ? v.slice(0, max) : null);
const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

function who(v) {
  if (!v || typeof v !== 'object') return null;
  const id = v.id == null ? null : String(v.id).slice(0, 64);
  const name = str(v.name, 40) || (id ? `#${id}` : null);
  if (!id && !name) return null;
  return { id: id || name, name, bot: !!v.bot };
}

// Returns { ok:true, msg } with a cleaned copy, or { ok:false, why }.
export function parseTabMessage(raw) {
  let m;
  try { m = typeof raw === 'string' ? JSON.parse(raw) : raw; } catch { return { ok: false, why: 'bad json' }; }
  if (!m || typeof m !== 'object' || !TAB_TYPES.includes(m.t)) return { ok: false, why: 'unknown t' };
  if (m.t === 'hello') {
    return { ok: true, msg: { t: 'hello', who: str(m.who, 20), build: str(m.build, 40), lang: str(m.lang, 8) || 'vi' } };
  }
  if (m.t === 'state') {
    const people = Array.isArray(m.people) ? m.people.slice(0, 30).map((p) => {
      const w = who(p);
      return w ? { ...w, dist: num(p.dist) } : null;
    }).filter(Boolean) : [];
    return {
      ok: true,
      msg: {
        t: 'state', at: num(m.at), place: ['home', 'zoo', 'other'].includes(m.place) ? m.place : 'other',
        spot: str(m.spot, 40), x: num(m.x), z: num(m.z), act: str(m.act, 40), moving: !!m.moving, riding: !!m.riding,
        weather: str(m.weather, 30), hour: num(m.hour), night: !!m.night, people,
        khia: m.khia && typeof m.khia === 'object' ? { in: !!m.khia.in, side: str(m.khia.side, 20) } : null,
      },
    };
  }
  // event
  const kind = m.kind;
  if (!EVENT_KINDS.includes(kind)) return { ok: false, why: 'unknown event kind' };
  if (kind === 'chat') {
    const text = str(m.text);
    if (!text || !text.trim()) return { ok: false, why: 'empty chat' };
    return { ok: true, msg: { t: 'event', kind, from: str(m.from, 40) || 'ai đó', text: text.trim(), src: m.src === 'youtube' ? 'youtube' : 'dev' } };
  }
  if (kind === 'near' || kind === 'visitor' || kind === 'left') {
    const w = who(m.who);
    if (!w) return { ok: false, why: 'no who' };
    return { ok: true, msg: { t: 'event', kind, who: w } };
  }
  if (kind === 'done') {
    return { ok: true, msg: { t: 'event', kind, id: str(m.id, 40), ok: !!m.ok, why: str(m.why, 120) } };
  }
  if (kind === 'weather') {
    return { ok: true, msg: { t: 'event', kind, from: str(m.from, 30), to: str(m.to, 30) } };
  }
  // khia
  if (!['targeted', 'start', 'won', 'lost'].includes(m.what)) return { ok: false, why: 'bad khia what' };
  return { ok: true, msg: { t: 'event', kind, what: m.what, by: str(m.by, 40) } };
}

let seq = 0;
export function nextCmdId() { seq += 1; return `b${Date.now().toString(36)}${seq}`; }

// Builds one brain -> tab command. Fields are assumed already validated (commands.js).
export function makeCmd(op, fields = {}, id = nextCmdId()) {
  if (!CMD_OPS.includes(op)) throw new Error(`unknown op ${op}`);
  const c = { t: 'cmd', id, op };
  switch (op) {
    case 'say': c.text = String(fields.text); break;
    case 'act': c.name = String(fields.name); c.sec = fields.sec; break;
    case 'goto': c.spot = String(fields.spot); break;
    case 'face': c.name = String(fields.name); if (fields.sec != null) c.sec = fields.sec; break;
    case 'activity': c.text = String(fields.text); if (fields.cam) c.cam = String(fields.cam); if (fields.mood) c.mood = String(fields.mood); break;
    case 'music': c.url = fields.url ?? null; c.title = fields.title ?? null; c.volume = fields.volume ?? null; break;
    case 'body': c.on = !!fields.on; break;
    case 'chatEcho': c.name = String(fields.name); c.text = String(fields.text); break;
    default: break;
  }
  return c;
}
