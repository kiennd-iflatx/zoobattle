/// <reference types="vite/client" />
/**
 * main.ts — Vite entry point.
 * Imports all modules in dependency order and wires up late-bound references.
 */

// Styles: one entry, linked from index.html (styles/index.css). The screen classes and the HUD frame
// first, so the HUD is laid out for this screen from its first frame
import { loadStep } from './load-bar.js'; // the first screen's loading bar (boot.ts started it)
import { feel } from './ui/feeling-bubbles.js';
import { SpiritRide } from './home-doors.js'; // the old game behind the feature switches (shared/config.ts)
import './engine/look.js'; // three draws as r128 did (colours, lights): before anything makes a colour
import './error-report.js';
import { Perf } from './ui/perf-stats.js';
import { PenPanel } from './game/linh-pen/panel-door.js'; // (window.__qa below)
import { Carry } from './game/homestead/carry.js'; // (window.__qa below)
import gameData from '@shared/game-data'; // (window.__qa below)
import { Produce } from './game/homestead/actions.js'; // (window.__qa below: a QA run can say the egg is in its wait, so the guide goes to the cow)
import * as Hooks from './game/feature-hooks.js'; // (window.__qa below: a QA run taps the quick-food way, hook home.food)
import { initPerfBeacon, gpuOf } from './perf-beacon.js'; // uncaught errors on players' devices → one server log line (old Safari debugging)
import { pickOnFirstRun, lastPick } from './game/graphics-pick.js';
import './ui/screen.js';
import './ui/zoom-guard.js'; // the page never zooms (iOS ignores maximum-scale for pinches): undo a stuck zoom
import './ui/hud-frame.js';

// Canvas text (signs, zone names) is drawn once and cached: fetch the font with its Vietnamese
// glyphs now, long before the world is built, so the textures are not painted with a fallback
if (document.fonts) document.fonts.load('800 16px Nunito', 'Sở Thú ặữ').catch(() => {});

// Engine (must init first)
import { createEngine, createGameEngine } from './engine/engine.js';
import { gpuWanted, pageGpuFacts } from './engine/renderer-choice.js';
import { setEngine, getWorld } from './game/state.js';

// Game modules (order matters: leaf deps first)
import './game/config.js';
import './game/util.js';
import './engine/kit.js';
import { Registry } from './engine/registry.js';
import './game/builders.js';
import './game/world.js';
import './game/frame-budget.js'; // a device that cannot keep up draws fewer pixels by itself
import './game/nav.js';
import { PersonAI } from './game/ai.js';
import { app, input } from './game/player.js';
import { zooMap } from './game/map-model.js';

// Content registration (defines all animals, props, actions, characters, etc.)
import './game/content.js';
import './game/species.js';
import './game/species-voxel.js'; // the chosen voxel models of the zoo species (replaces their model only)
import { animalBatchStats } from './game/animal-batch.js';
import './game/species-extra.js';
import './game/species-redbook.js'; // Red List species: only in the Chuồng Quý (raid.species)
import './game/world-chest.js'; // the free Rương Bạn Bè of a home
import { setUI as setZonesUI } from './game/zones.js';
import { socialIntent, playerPosition } from './game/animal-actions.js';
import './ui/settings-panel.js';
import './ui/home-chip.js'; // the bare home: level, XP bar and coins, top left
import './ui/bag.js'; // the bag: what she picked
import './ui/wardrobe-door.js'; // the wardrobe: a character and clothes, all free
import './game/homequest/plugin.js'; // the home game's quests: the one line, its panel, the first Linh Thú (server: server/src/homequest/plugin.js)
import './game/duel/plugin.js'; // Đấu Linh Thú, the card duel (a plug-in of the bare home too; server: server/src/duel/plugin.js)
import './game/home-friends/plugin.js'; // friends in the home game (server: server/src/home-friends/plugin.js)
import './game/album/plugin.js'; // the photo album: no button, opened by the photo on the wall of my home and the duo card (server: the handlers in server/src/player-actions.js)
import './game/plaza/plugin.js'; // Sở Thú: the gate out to the public zoo; the zoo itself is a chunk downloaded at the gate (server: server/src/plaza/plugin.js)
import './game/linh-pen/plugin.js'; // Chuồng Linh Thú: the old Chuồng Quý on the home's plot, its panel, the egg nest (server: server/src/linh-pen/plugin.js)
import './game/trophy/plugin.js'; // The yard's trophies and the fence slippers: placed anywhere in the home yard, a tap does a small show (server: server/src/trophy/plugin.js)
import './game/linh-ride/plugin.js'; // Cưỡi Linh Thú in the home game: Space by one of my ★3 Linh Thú; the old ride comes down when first needed (server: server/src/linh-ride/plugin.js)
import './game/lane-race/zoo-door.js'; // Đua Mây at Sở Thú on demand: the old lane race and its block of the 🎮 booth's games card, downloaded in the zoo (server: server/src/lane-race/zoo.js)
import './game/race/zoo-door.js'; // Đua Thú at Sở Thú: the old animal race and its block of the 🎮 booth's games card, downloaded in the zoo (server: server/src/race/zoo.js)
import './game/moment/plugin.js'; // Sở Thú moments: a penguin parade, monkeys' banana peels, the elephant's spray, a firefly swarm, one every 6-8 minutes (server: server/src/moment/plugin.js)
import './game/wild-beast/plugin.js'; // Thú Hoang: a giant wild Linh Thú at Sở Thú's stage on its hours, the room's raid boss (server: server/src/wild-beast/plugin.js)
import './game/ca-khia/plugin.js'; // Cà khịa at Sở Thú: the Tương tác card's button, the squads' brawl, bandages, titles, help (server: server/src/ca-khia/plugin.js)
import './game/home-social/plugin.js'; // two players together (greet, hug, dance, photo, hold hands, piggyback): the old actions, downloaded once the page is up (server: the old server/src/interactions.js)
import './game/live-view/plugin.js'; // the AI live channel's view: a resident account (or ?live=1 on a dev / QA build) sees the 16:9 stage, side column and calm camera (server: the resident skips in server/src/homequest, league.js)
import { HudBar } from './ui/hud-registry.js';
import { installMultiTouchTaps } from './ui/tap.js';
import { installTapTips } from './ui/tap-tip.js';
// Buttons pressed while the other thumb holds the joystick (phones drop that click)
installMultiTouchTaps();
// Touch screens: a tap on an icon that does nothing shows its title (mice see it on hover)
installTapTips();
// Phase 3a: two-player animations, invitations, player menu 
// Booth games (Game Registry, game/games.js): each game module registers itself. The plug-ins first, one manifest
// each (hide and seek, the animal race, Đua Mây làn, Đêm Nhạc, the arena: game, 🎮 block, lobby, HUD, result; Đột Nhập
// with Án Phạt, the Chuồng Quý and its panel), then the core's own entries (game-list.js: coins on the ground)
import { Games } from './game/games.js';
// Chaos events, each drawn by its own module (the chaos banner's defineChaosView): Hồn Ma Dùi Cui
import './game/flair/flair-effects.js'; // Phong cách: the effect class of every look (Flair.define)
import './game/flair/back-looks.js'; // Phong cách, second wave: Sau lưng (cánh bướm, dơi, rồng, áo choàng, ba lô tên lửa, đuôi cáo, mai rùa)
import './game/flair/feet-looks.js'; // … Dưới chân (hoa, vũng nước, dấu chân, mây, nốt nhạc, băng)
import './game/flair/head-looks.js'; // … Trên đầu (bóng đèn, chim choáng, tai thỏ, sừng kỳ lân, mây mưa)
import './game/flair/more-head.js'; // … third wave: Trên đầu (mầm cây, tai mèo, sừng tiểu quỷ, đĩa bay, cầu vồng, vương miện sao)
import './game/flair/more-back.js'; // … Sau lưng (bóng bay, chong chóng, cánh tiên, cánh phượng hoàng)
import './game/flair/more-aura.js'; // … Quanh người (đom đóm, tuyết, ma nhỏ, sao băng)
import './game/flair/more-feet.js'; // … Dưới chân (lá, sao, lửa, cầu vồng)
import './game/flair/aura-looks.js'; // … Viền người (lửa, điện, băng) and Quanh người (bướm, cá, ong, lá phong)
import './game/flair/invite-looks.js'; // … only by inviting friends (Vòng Tay Bạn Bè, Diều Bạn Bè)
import './game/flair/luxe-looks.js'; // … Xa Xỉ (mua bằng xu, giá cao nhất): Vương Miện Kim Cương, Cánh Vàng Ròng, Mưa Vàng, Thảm Đỏ Hoàng Gia
// Hộp Quà Bất Ổn: the gift button + shelf card + "Mở" pill, the Hồ sơ tab, the result card (the opening in the
// world, game/boxes/box-open.js, comes in with multiplayer.js)
import { AutoWalk } from './game/auto-walk.js';

// Levels (buildDefaultZoo, buildCustomZoo)
import { buildCustomZooAsync } from './game/levels.js';

// UI
import { UI } from './ui/hud.js';

// App (game loop, Minimap, enterGame, events)
import { wireEvents, frame, enterGame, returnToMenu, startDefault, setUI as setAppUI, setMultiplayer as setAppMultiplayer } from './game/app.js';

// Network / Multiplayer
import { Multiplayer, setDeps as setMpDeps } from './multiplayer.js';
import { initHome } from './mp-home.js';
import { Portal } from './portal/index.js';
import * as CrowdLod from './game/crowd-lod.js';
import './ui/net-status.js'; // the card that stays while the connection is down during play

// Wire late-bound references
import { setUI as setContentUI } from './game/content.js';
import { setUI as setPlayerUI } from './game/player.js';
import { setUI as setAiUI, setAnimalSocial } from './game/ai.js';
import { setMultiplayer as setHudMultiplayer } from './ui/hud.js';
import { setMultiplayer as setLevelsMultiplayer } from './game/levels.js';
import { setPersonAI } from './game/world.js';

/* ── Init engine ──────────────────────────────────────────────── */
// WebGPU where the browser has it and grants an adapter (renderer-choice.js; ?gpu=0 = classic): its start is the only
// wait here; every other device builds the classic engine at once, as before
const stageEl = document.getElementById('stage');
loadStep('code'); // (every module of the page has run)
const engine = (gpuWanted(pageGpuFacts()).want ? await createGameEngine(stageEl!) : createEngine(stageEl!))!;
setEngine(engine);
pickOnFirstRun(engine, gpuOf, () => (engine.backend === 'webgl' ? engine.renderer.getContext() : null)); // a first run only: the level from the device (game/graphics-pick.js)
// The player's own frame rate, once a minute while playing → one [client-perf] server log line (perf-beacon.js)
initPerfBeacon({
  calls: () => engine.drawStats().calls,
  players: () => Multiplayer.remoteAgents.size,
  quality: () => Settings.get('quality'),
  ratio: () => engine.renderer.getPixelRatio(),
  playing: () => app.screen === 'game',
  gl: () => (engine.backend === 'webgl' ? engine.renderer.getContext() : null),
  backend: () => engine.backend,
  gpuName: () => engine.gpuName,
  pick: () => lastPick(),
  stats: () => Perf.summary(), // ?stats only: where the frame goes (ui/perf-stats.js)
});

// The hidden features' modules, only when one is switched on: they register themselves before anything is wired

loadStep('world'); // (the engine is up, the home is next)

/* ── Wire late-bound references ───────────────────────────────── */
// UI → modules that need it
setContentUI(UI);
setZonesUI(UI);
setPlayerUI(UI);
setAiUI(UI);

setAppUI(UI);
setPersonAI(PersonAI);
setAnimalSocial({ socialIntent, playerPosition });

 // Xa Xỉ: the unlock card, the entrance, the looks' sounds





// Multiplayer deps
setMpDeps({
  UI,
  Registry,
  enterGame,
  buildCustomZooAsync,
  app,
  syncHeld: null, // will be set if needed
  getEngine: () => engine,
  returnToMenu, // the account started playing on another device: this one goes back to the menu
});
setAppMultiplayer(Multiplayer);
setHudMultiplayer(Multiplayer);
setLevelsMultiplayer(Multiplayer);

/* ── Wire events & start ──────────────────────────────────────── */
wireEvents();

// The bare home: every load joins the player's own home. With a feature on: the old start (online button, room list, badge)
// The web build keeps the start card (sign up, log in, Google, play as a guest; everyone is Nana): initMultiplayer. The portal build has
// no card at all: initHome.
if (Portal.active()) initHome();
else (await import('./mp-integration.js')).initMultiplayer();

// The system bar: every module has defined its button by now, so the bar is laid out
const $id = (id: string) => document.getElementById(id) as HTMLElement;
applyStaticIcons();

// Show menu and start frame loop
UI.showScreen('menu');
frame();

// Dev shortcut: http://localhost:5173/?offline (default zoo)
if (import.meta.env.DEV) {
  const q = location.search;
  if (/[?&]offline\b/.test(q)) startDefault();
}

// Debug API
import { Network } from './network.js';
import { applyStaticIcons } from './ui/icons.js';
import { Ambience, syncServerClock, worldNow } from './game/ambience.js';
import { Settings } from './game/settings.js';
import { homeStats } from './game/player-zoo.js';
import * as homesteadDev from './game/homestead/index.js';
import { CareHud } from './ui/care-hud.js'; // (the QA handle opens a care moment: scripts/qa/care-slot.mjs)
// The whole console API is dev-only: the production bundle has no window.__zoo at all
// (Vite replaces import.meta.env.DEV with false and drops this block).
// A QA build (VITE_QA=1 npm run build) gets a small handle for scripted checks (memory, bad-network runs): window.__qa.
if (!import.meta.env.DEV && import.meta.env.VITE_QA === '1') (window as any).__qa = { app, Network, getWorld, input, PenPanel, engine, Produce, Hooks, animalBatch: animalBatchStats, CareHud, autoWalk: AutoWalk, Carry, gameData, Games }; // (autoWalk: scripts/qa/smoke.mjs only sets a scene up with it)
if (import.meta.env.DEV) {
  (window as any).__zoo = {
    get world() { return getWorld(); },
    app,
    Registry,
    UI,
    engine,
    Network,
    // Developer entry points that used to be menu buttons
    dev: {
      offline: startDefault,
    },
    // Day/night and weather: __zoo.ambience.at(ms) shows the sky of any moment (for testing)
    ambience: { state: Ambience, at: (ms: number) => syncServerClock(ms), now: worldNow },
    Settings,
    // Crowd tiers (game/crowd-lod.js): __zoo.crowd.CROWD rows, .setInstOn(false), .crowdSeen() (measuring)
    crowd: CrowdLod,
    // A feeling sticker over a head: __zoo.feel('startled') over me, or over any model: __zoo.feel('cross', __zoo.world.people[0])
    feel: (name: string, who?: unknown, ms?: number) => feel((who || app.player) as never, name, ms),
    // Every booth game's dev handles (game/games.js `dev`): __zoo.hide / .hideFx / .race …
    ...Games.dev(),
    ride: SpiritRide, // __zoo.ride.ride('thanh_long') / .ride(null) / .toggle(): Cưỡi Linh Thú (game/spirit-ride.js)
    autoWalk: AutoWalk, // __zoo.autoWalk.pick(x, z); __zoo.autoWalk.go() (walks like the map's "Đi tới đây")
    input, // input.jx / input.jy drive the player like the touch joystick (scripted playtests)
    mp: Multiplayer,
    map: zooMap, // the loaded map: stamps, paths
    homestead: homesteadDev, // __zoo.homestead.attachHomestead / detachHomestead / homesteadState (scripts: rebuild the yard, measure)
    home: homeStats, // __zoo.home(): stamps still to draw, merged areas of the home I am in (scripts/qa enterWorld)
  };
}
