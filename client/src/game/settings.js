/**
 * Settings — the player's preferences, kept in localStorage (per browser, not per account).
 * Modules read Settings.get(key) and subscribe with Settings.on(fn) to react to changes.
 */

const STORE_KEY = 'zoo.settings';
const COARSE = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;

/** Default per device: phones and tablets start at low graphics (weak GPU, battery). */
const DEFAULTS = {
  lang: 'auto',                      // 'auto' | 'vi' | 'en' | any language with a folder in shared/i18n: read once at start (i18n-load.js), changing it reloads the page
  quality: COARSE ? 'medium' : 'high',  // 'low' | 'medium' | 'high' (phones and tablets start at Vừa; Thấp is for an old one)
  cameraType: 'ortho',               // 'ortho' (flat, no depth) | 'perspective' (near things larger)
  viewZoom: 0.92,                   // how near the free-walk camera looks: a factor on the usual zoom (game/view-zoom.js), kept between visits
  master: 0.8,                       // volumes 0..1
  music: 0.5,
  sfx: 0.8,
  ambient: 0.6,
  muted: false,
  sfxRecorded: true,                  // recorded sound effects instead of the synth where audio/sfx-manifest.js has one
  notifyEvents: true,                // chaos events starting
  notifyQuests: true,                // quest completed, weekly challenge
  notifyWorld: true,                 // day phase and weather changes
  notifyLearn: true,                 // "Bạn có biết?" fun fact on meeting a new species
  colorblind: false,                 // UI colours that do not rely on red vs green
  reduceMotion: false,               // fewer particles, no screen flash
  noChallenges: false,               // Sở Thú: nobody there may challenge me to a duel (game/plaza tells the server)
  screenShake: true,                 // a short camera shake on a hard blow (game/screen-shake.js; off with reduceMotion too)
  invites: 'all',                    // two-player interaction invites: 'all' | 'friends' | 'none'
  gameInvites: 'all',                // minigame lobbies: 'all' (notice) | 'dot' (🎮 button only) | 'off'
  notifyFriends: true,               // a friend comes online
  notifyBoxes: true,                 // someone in the room opened a Hộp Cầu Vồng (game/boxes/box-show.js, ui/notice-rules.js)
  tips: true,                        // new-player tips: thoughts over the player's head + the button glow (game/tips.js)
  batterySaver: false,               // "Tiết kiệm pin": draw at most 30 frames a second instead of 60 (game/frame-pacer.js)
  cutScene: 'full',                  // a skill's cut-in in a duel: 'full' | 'short' | 'off' (game/skill-show/cut-rules.js)
  hideOthersBeasts: false,           // Sở Thú and friends' homes: other players' Linh Thú and companions are not drawn (game/crowd-lod.js); never mine, a duel's, a Thú Hoang fight's or a race mount
  duelMute: false,                   // the other side's stickers in a card duel are not shown (game/duel/stickers.js: a tap on their face)
  duelHints: 0,                      // card duels in which the portrait wiggled to say it can be tapped (the same file)
  duelKeepAsked: false,              // a player not signed in was offered the sign-up before a first beast caught (game/duel/keep-card.js)
  showWhisperText: true,             // typed text in whispers; off shows a placeholder and hides the text box
};

/**
 * What each graphics level turns on. Read through Settings.qualityProfile().
 * shadows: shadow map size; pixelRatio: cap;
 * shadowEvery: render the shadow map every n frames (shadows 0 = no shadows at all); viewFar: how far the perspective
 * camera sees (metres, the haze closing in before it; null = the usual 400); zoomOut / zoomIn: how far the player may zoom out / in, as a factor on the usual zoom (game/view-zoom.js); scenery: trees outside the wall;
 * waterAnim: the water caustics drift and wobble (off = still water, nothing per frame);
 * spirits: Linh Thú drawn behind each OTHER player (your own team is always drawn whole);
 * pixelFx: pixel-effect blocks drawn at once over every effect (game/pixel-fx.js);
 * vfx: share of the pieces a code-name effect draws (skill-fx/vfx-play.js), its films and 3D blocks only from medium up.
 */
const QUALITY = {
  // Thấp: made for a 2015 iPad (A9X) to hold 30 fps: no shadow pass (a third of the draw calls), 1 pixel per CSS
  // pixel, the perspective camera seeing 150 m
  low:    { shadows: 0, shadowEvery: 1, pixelRatio: 1, viewFar: 150, zoomOut: 0.62, zoomIn: 2.2, bubbles: 20, scenery: 45, waterAnim: false, spirits: 1, pixelFx: 1500, vfx: 0.35 },
  medium: { shadows: 1024, shadowEvery: 1, pixelRatio: 1.5, zoomOut: 0.5, zoomIn: 2.2, bubbles: 35, scenery: 70, waterAnim: false, spirits: 3, pixelFx: 3500, vfx: 0.75 },
  high:   { shadows: 2048, shadowEvery: 1, pixelRatio: 2, zoomOut: 0.5, zoomIn: 2.2, bubbles: 50, scenery: 90, waterAnim: true, spirits: 5, pixelFx: 7000, vfx: 1 },
};

let values = { ...DEFAULTS };
let storedQuality = false; // the player (or an earlier pick) saved a level: game/graphics-pick.js leaves it alone
try {
  const saved = JSON.parse(localStorage.getItem(STORE_KEY) || 'null');
  if (saved && typeof saved === 'object') {
    for (const k of Object.keys(DEFAULTS)) if (typeof saved[k] === typeof DEFAULTS[k]) values[k] = saved[k];
    storedQuality = typeof saved.quality === 'string' && !!QUALITY[saved.quality];
    if (!QUALITY[values.quality]) values.quality = DEFAULTS.quality;
    if (values.cameraType !== 'ortho' && values.cameraType !== 'perspective') values.cameraType = DEFAULTS.cameraType;
  }
} catch (_) { /* private mode or broken JSON: defaults */ }

const listeners = new Set();

export const Settings = {
  DEFAULTS,
  get(key) { return values[key]; },
  /** A valid graphics level was in localStorage when the page loaded (never true when storage is blocked). */
  hasStoredQuality() { return storedQuality; },
  all() { return { ...values }; },
  set(key, value) {
    if (!(key in DEFAULTS) || values[key] === value) return;
    values[key] = value;
    Settings.save();
    for (const fn of listeners) fn(key, value);
  },
  /** Write every value to localStorage (blocked storage: kept in memory only). */
  save() { try { localStorage.setItem(STORE_KEY, JSON.stringify(values)); } catch (_) { /* not saved, still applied */ } },
  /** @param {(key: string, value: any) => void} fn */
  on(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  qualityProfile() { return QUALITY[values.quality]; },
};
