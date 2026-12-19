// The scene layer's vocabulary: the contract with the game (SCENES-DEV §4). Only things the game really has:
// spots (homestead spots + what the game reports), acts (config acts + home_*), faces, held props, camera shots
// (the live view director's SHOTS ids) and scene moods (music + camera). Anything a plan asks for that the game
// lacks is mapped to the nearest real thing and written as a `wish` (what to add to the game, with a count).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { normalize } from '../util.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const HOME = JSON.parse(fs.readFileSync(path.join(HERE, 'homestead-spots.json'), 'utf8'));

// Camera shots of client/src/game/live-view/director/shots.js (EST, WIDE, MED, CLOSE, INSERT, OTS, FOLLOW).
export const CAM_IDS = ['EST', 'WIDE', 'MED', 'CLOSE', 'INSERT', 'OTS', 'FOLLOW'];
const CAM_ALIAS = {
  follow: 'FOLLOW', walk: 'FOLLOW', insert: 'INSERT', insert_hands: 'INSERT', hands: 'INSERT', detail: 'INSERT',
  close: 'CLOSE', closeup: 'CLOSE', close_up: 'CLOSE', face: 'CLOSE', medium: 'MED', med: 'MED', mid: 'MED',
  wide: 'WIDE', full: 'WIDE', est: 'EST', establishing: 'EST', establish: 'EST', ots: 'OTS', talk: 'OTS',
};
export function normCam(c) {
  if (c == null || c === '') return null;
  const s = String(c).trim();
  if (CAM_IDS.includes(s.toUpperCase())) return s.toUpperCase();
  return CAM_ALIAS[s.toLowerCase()] || null;
}

// Scene moods ("không khí"): pick the music tag and the director's mood hint (calm | happy | emotional).
export const SCENE_MOODS = {
  calm: { vi: 'êm', director: 'calm', music: 'calm' },
  rain: { vi: 'mưa', director: 'calm', music: 'rain' },
  night: { vi: 'đêm', director: 'calm', music: 'night' },
  bright: { vi: 'sáng vui', director: 'happy', music: 'bright' },
  focus: { vi: 'tập trung', director: 'calm', music: 'focus' },
  warm: { vi: 'ấm', director: 'happy', music: 'focus' },
  tender: { vi: 'xúc động', director: 'emotional', music: 'calm' },
};
const MOOD_ALIAS = { êm: 'calm', mưa: 'rain', đêm: 'night', vui: 'bright', 'sáng vui': 'bright', happy: 'bright', 'tập trung': 'focus', ấm: 'warm', cozy: 'warm', emotional: 'tender' };
export function normMood(m) {
  if (!m) return 'calm';
  const s = normalize(m).trim();
  if (SCENE_MOODS[s]) return s;
  return MOOD_ALIAS[s] || 'calm';
}

// Words a plan may use for a place -> the homestead spot.
const SPOT_ALIAS = {
  kitchen: 'stove', bep: 'stove', 'bếp': 'stove', oven: 'stove', 'lò': 'stove', stove: 'stove', pot: 'stove',
  table: 'teaNorth', 'bàn': 'teaNorth', tea: 'teaNorth', bed: 'bedSide', bedroom: 'bedSide', 'giường': 'bedSide',
  garden: 'vegRows', 'vườn': 'vegRows', pumpkin: 'bedPumpkin', 'bí': 'bedPumpkin', carrot: 'bedCarrot', cabbage: 'bedCabbage', beet: 'bedBeet',
  hens: 'coop', chickens: 'coop', 'gà': 'coop', eggs: 'coopNest', well: 'wellFront', 'giếng': 'wellFront',
  yard: 'spawn', 'sân': 'spawn', hill: 'hillTop', 'đồi': 'hillTop', river: 'jetty', lake: 'pond', 'ao': 'pond',
  door: 'doorInside', inside: 'doorInside', home: 'doorInside', outside: 'doorOutside', field: 'wheat', 'ruộng': 'wheat',
};

export function spotXZ(id) { return HOME.spots[id] || null; }
export function isIndoor(id) {
  const p = spotXZ(id);
  if (!p) return false;
  const [x0, z0, x1, z1] = HOME.cabin;
  return p[0] >= x0 && p[0] <= x1 && p[1] >= z0 && p[1] <= z1;
}
export const HOMESTEAD_SPOTS = Object.keys(HOME.spots);

// The acts the game has; extra acts a plan may name -> the nearest real one (and a wish).
const ACT_NEAREST = [
  [/whisk|beat|mix|knead|stir|khuấy|đánh|nhào|trộn/, 'life_stir'],
  [/bake|cook|fry|boil|roast|nướng|nấu|chiên|xào|luộc|pour|rót/, 'life_cook'],
  [/eat|taste|nếm|ăn|drink|uống|sip|tea|trà/, 'home_tea'],
  [/water|tưới/, 'life_water'],
  [/sweep|clean|wipe|dust|quét|lau|dọn/, 'life_sweep'],
  [/feed|thóc|cám|rắc/, 'life_feed_hens'],
  [/pick|harvest|gather|hái|nhặt|thu/, 'home_pick'],
  [/read|đọc/, 'life_read'],
  [/write|draw|knit|sew|paint|viết|vẽ|đan|may|ghi/, 'life_write'],
  [/dance|sing|múa|nhảy|hát/, 'life_dance'],
  [/hug|pet|cuddle|ôm|vuốt/, 'life_hug_pet'],
  [/wave|vẫy|chào/, 'life_wave'],
  [/cheer|yay|reo/, 'life_cheer'],
  [/clap|vỗ tay/, 'life_clap'],
  [/sleep|nap|ngủ/, 'home_sleep'],
  [/sit|rest|ngồi|nghỉ/, 'life_sit_porch'],
  [/look|watch|ngắm|nhìn|stargaz/, 'home_look'],
  [/stretch|duỗi|vươn/, 'home_stretch'],
];

// What each act puts in her hand (SCENES-DEV §4: props follow the act).
export const ACT_PROPS = {
  life_water: 'watering_can', home_water: 'watering_can', life_sweep: 'broom', life_stir: 'ladle', home_stir: 'ladle',
  life_cook: 'pan', life_read: 'book', life_write: 'diary_pen', life_feed_hens: 'feed_scoop', home_tea: 'teacup',
};
const PROP_ALIAS = { can: 'watering_can', 'bình tưới': 'watering_can', 'chổi': 'broom', 'muôi': 'ladle', spoon: 'ladle', pen: 'diary_pen', diary: 'diary_pen', 'sách': 'book', cup: 'teacup', 'tách': 'teacup' };

// Acts during which she can talk (the mouth is free); sleeping is not.
const SILENT_ACTS = new Set(['home_sleep', 'life_cover_face']);

const FACE_ALIAS = { focus: 'neutral', calm: 'neutral', tired: 'sleepy', excited: 'happy', proud: 'happy', joy: 'happy', worried: 'sad', surprised: 'scared', shock: 'scared', shy: 'love' };

export class Vocab {
  constructor(cfg, { seenSpots = new Set() } = {}) {
    this.cfg = cfg;
    this.seenSpots = seenSpots; // live set from the brain (state.spot / hello)
  }

  knownSpots() {
    const s = new Set([...(this.cfg.spots || []), ...this.seenSpots]);
    if (this.cfg.scenes?.homesteadSpots !== false) for (const k of HOMESTEAD_SPOTS) s.add(k);
    return s;
  }

  actOk(name) {
    return this.cfg.acts.includes(name) || (this.cfg.actPrefixes.some((p) => name.startsWith(p)) && /^[a-z0-9_]{2,40}$/.test(name));
  }

  // -> { act, wish|null }. An unknown act maps to the nearest real one.
  resolveAct(name) {
    if (!name) return { act: null, wish: null };
    const n = String(name).trim();
    if (this.actOk(n)) return { act: n, wish: null };
    const low = normalize(n);
    const hit = ACT_NEAREST.find(([re]) => re.test(low));
    const act = hit && this.actOk(hit[1]) ? hit[1] : (this.actOk('home_look') ? 'home_look' : this.cfg.acts[0]);
    return { act, wish: `động tác: ${n.slice(0, 40)}` };
  }

  // -> { spot, wish|null } or { spot:null }. failed = spots that just failed (skip them).
  resolveSpot(name, failed = new Set()) {
    if (!name) return { spot: null, wish: null };
    const known = this.knownSpots();
    const raw = String(name).trim();
    const ok = (s) => s && known.has(s) && !failed.has(s);
    if (ok(raw)) return { spot: raw, wish: null };
    const alias = SPOT_ALIAS[normalize(raw)] || SPOT_ALIAS[raw.toLowerCase()];
    if (ok(alias)) return { spot: alias, wish: null };
    const target = spotXZ(alias || raw) || (failed.size ? spotXZ([...failed][0]) : null);
    if (target) {
      const near = this.nearestSpot(target, (s) => ok(s));
      if (near) return { spot: near, wish: spotXZ(raw) || alias ? null : `chỗ: ${raw.slice(0, 40)}` };
    }
    return { spot: null, wish: `chỗ: ${raw.slice(0, 40)}` };
  }

  nearestSpot([x, z], pred) {
    let best = null; let bd = Infinity;
    for (const id of this.knownSpots()) {
      const p = spotXZ(id);
      if (!p || !pred(id)) continue;
      const d = (p[0] - x) ** 2 + (p[1] - z) ** 2;
      if (d < bd) { bd = d; best = id; }
    }
    return best;
  }

  // Another spot close to a spot that failed (goto done ok:false): never the failed ones.
  alternativeSpot(failedSpot, failed) {
    const p = spotXZ(failedSpot);
    if (!p) return null;
    return this.nearestSpot(p, (s) => s !== failedSpot && !failed.has(s));
  }

  face(name) {
    if (!name) return null;
    if (this.cfg.faces.includes(name)) return name;
    const a = FACE_ALIAS[normalize(name)];
    return a && this.cfg.faces.includes(a) ? a : null;
  }

  // -> { ok:boolean, wish|null }: is the prop in her hand during this act?
  prop(hold, act) {
    if (!hold) return { ok: true, wish: null };
    const h = PROP_ALIAS[normalize(hold)] || normalize(hold);
    if (act && ACT_PROPS[act] === h) return { ok: true, wish: null };
    return { ok: false, wish: `đồ: ${String(hold).slice(0, 40)}` };
  }

  talkable(act) { return !SILENT_ACTS.has(act); }

  // Short list for the planner prompt.
  promptText() {
    const acts = [...this.cfg.acts, 'home_tea', 'home_sleep', 'home_look', 'home_stretch', 'home_water', 'home_pick', 'home_stir', 'home_crank', 'home_ring'];
    return [
      `spots: ${[...this.knownSpots()].join(', ')} (indoors: ${[...this.knownSpots()].filter(isIndoor).join(', ')})`,
      `acts: ${[...new Set(acts)].join(', ')}`,
      `faces: ${this.cfg.faces.join(', ')}`,
      `props that come with acts: ${Object.entries(ACT_PROPS).map(([a, p]) => `${a}->${p}`).join(', ')}`,
      `cam: ${CAM_IDS.join(', ')} (INSERT = her hands / the object; CLOSE = a feeling; FOLLOW = walking; MED = a task; WIDE = the room)`,
      `moods: ${Object.entries(SCENE_MOODS).map(([k, v]) => `${k} (${v.vi})`).join(', ')}`,
    ].join('\n');
  }
}
