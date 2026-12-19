/**
 * Multiplayer — Integration layer between Network and the game engine.
 * Hooks into the existing game code to add multiplayer support.
 */
import { Perf } from './ui/perf-stats.js';
import { loadWaiting } from './load-bar.js'; // the first screen's "waiting for connection" line (public/load-bar.js)
import { updateCrowd, resetCrowd } from './game/crowd-lod.js';
import { updateImpostors } from './game/crowd-impostor.js';
import { updateInst } from './game/crowd-instanced.js';
const crowdOff = typeof location !== 'undefined' && /[?&]crowd=0/.test(location.search); // ?crowd=0: draw everyone (measuring)
import * as THREE from 'three';
import { Network } from './network.js';
import { makeYielder } from './engine/build-queue.js';
import { runKitSliced, disposeGeometries } from './engine/kit.js';
import { hudTouch } from './ui/screen.js';
import { devLog } from './dev-log.js';
import { zooMap } from './game/map-model.js';
import gameData from '@shared/game-data';
import { gameDay } from './text-ambient.js';
import { linkSpot } from '@shared/util';
import { Profile } from './game/profile-state.js';
import { Hunger } from './game/hunger.js';
import { multText, snackMult } from './game/buffs.js';
import * as Village from './game/player-zoo.js';
import { SpiritRide, setDuoDeps, resetDuo, showInvite, clearInvites, showLink, showPending, clearPending, clearPendingFor } from './home-doors.js'; // (loaded only when a feature is switched on)
import { applyOutfit, applyHair, applyAura, applyPet, applyPetGolden, clearCompanion } from './game/outfits.js';
import { wearFlair, dropFlair, clearFlair } from './game/flair/flair.js';
import { setMount } from './game/mounts.js';
import { reactToCare, reactToPet, reactCompanion, showFloatingReward, lastFedFood, nearestOf } from './game/animal-actions.js';
import { syncServerClock } from './game/ambience.js';
import { Auth } from './auth.js';
import { Portal } from './portal/index.js';
import { PortalRooms } from './game/portal-rooms.js';
import { TravelCover } from './ui/travel-cover.js'; // the cream card over every trip (zoo / home / a friend's)
import { Sound } from './audio/sound.js';
import { Social } from './game/social.js';
import * as Hooks from './game/feature-hooks.js';
import { Games, joinKind } from './game/games.js';
import { refreshConcealed } from './game/conceal.js';
import { reskinPerson } from './game/world.js';
import { outfitOf } from './game/wear.js';
import { updateFx, fxBusy, fxSparks } from './game/fx.js';
import { clearPixelFx, loadPixelFx } from './game/pixel-fx.js';
import { PIXEL_FX_IDS } from './game/pixel-fx-rules.js';
// The pixel effects the game plays by a short name load once the home is up (idle), so the first level / coin / hit has its film
const idle = window.requestIdleCallback || (f => setTimeout(f, 1500));
idle(() => loadPixelFx(PIXEL_FX_IDS).catch(() => {}), { timeout: 6000 });
import { Player } from './game/player.js';
import { updateSfxText, clearSfxText, rewardPop } from './ui/sfx-text.js';
import { onPetResult, setPetUI, resetStrokes } from './game/pet-strokes.js';
import { playFeedReaction } from './game/feed-react.js';
import { celebrateWish, resetWishes } from './game/feed-wish-view.js';
import { tossFed, tossRefused, resetToss, setTossDeps } from './game/feed-toss.js';
import { updateComedy, clearComedy, comedyBusy, setCoinEmitter } from './game/comedy/index.js';
import { remotePosture } from './game/ride-posture.js';
import { formatFull } from './ui/big-number.js';
import { t, textOf, shownName } from './i18n.js';
import { MatchMemory } from './game/match-memory.js';
import { CoinJuice, coinBurst } from './game/coin-juice.js';
import { PLAY, makeClock, clockSample, clockNow, clockDelay, makeTrack, trackReset, trackPush, trackFrame, trackDrawn, isJump, trackDelay } from './remote-interp.js';
// Gags that spill coins (a slap, a caught thief) drop real juice coins: they fly to the HUD counter like a reward
setCoinEmitter((x, y, z, amount) => { coinBurst({ x, y: y - 0.6, z }, amount); });

/** The friendship a feed or a pet gave, or a note when today's cap for the species was reached (coins still paid). */
function friendGainText(r, tail) {
  const g = r.friendGain === undefined ? r.gain : r.friendGain;
  return g > 0 ? `❤️ +${g}${tail}` : t('play.duThanThietHom');
}

/* Late-bound references */
let _UI = null;
let _Registry = null;
let _enterGame = null;
let _buildCustomZoo = null; // (map, characterId, meta, opts) => Promise<World | null>: builds over several frames
let joinSeq = 0; // each world build has its own number: a newer join or a cleanup overtakes an older build
let _app = null;
let _syncHeld = null;
let _getEngine = null;
let _returnToMenu = null;
// A small position correction eased out on screen (onPosCorrect / updateFrame): { x, z } offset at the start, t seconds
let slide = null;
const SLIDE_MAX_M = 1.5, SLIDE_SEC = 0.2;
const NEWCOMER_STIR_M = 16; // a newcomer's first frame: animals this near pick their first act at once

export function setDeps({ UI, Registry, enterGame, buildCustomZooAsync, app, syncHeld, getEngine, returnToMenu }) {
  _returnToMenu = returnToMenu || null;
  _getEngine = getEngine;
  _UI = UI;
  setPetUI(UI);
  _Registry = Registry;
  _enterGame = enterGame;
  _buildCustomZoo = buildCustomZooAsync;
  _app = app;
  _syncHeld = syncHeld;
}

let enabled = false;
let remoteAgents = new Map();
// Other players are played back from timed samples (remote-interp.js): the clock ties snapshots' server time to ours
let playClock = makeClock();
let gameWorld = null;
let localAgentId = null;
let currentRoomId = null;
let _currentGroup = null;        // which room group we are in
let _prevZooGroup = 'world';     // the zoo to return to when leaving the village
let _inVillage = false;          // true while inside the player-zoo "village" world
let localLinkTarget = null; // server position + link of the local player while carried / led

/** agentId -> person model (the local player included). */
function modelOf(agentId) {
  if (agentId === localAgentId) return _app && _app.player;
  const r = remoteAgents.get(agentId);
  return r ? r.model : null;
}


function wireSocialDeps() {
  setDuoDeps({ model: modelOf, me: () => localAgentId, UI: _UI, linkChanged: link => showLink(link) });
  PortalRooms.init({ me: () => { const u = Auth.getUser(); return u ? u.id : 0; }, travelRoom: switchRoom, build: import.meta.env.VITE_BUILD_TAG || '' }); // portal build only
  Games.setDeps({ model: modelOf, me: () => localAgentId, remotes: remoteModels, UI: _UI, travel: { roomId: () => currentRoomId, go: switchRoom } }); // booth games (game/games.js); travel: a game's invite to another room
  SpiritRide.setDeps({ me: () => localAgentId, remotes: remoteModels }); // Cưỡi Linh Thú (game/spirit-ride.js)
  setTossDeps({ model: modelOf }); // others' throws of food (game/feed-toss.js)
   // chaos event views that act on players (game/ghost-zap.js)
   // Hộp quà: someone near opens a box (game/boxes/box-show.js)
}

/** Person models of everyone else in the room. */
function remoteModels() {
  const list = [];
  for (const r of remoteAgents.values()) if (r.model) list.push(r.model);
  return list;
}

function init() {
  Network.connect();
  // The start waits for the connection: a quiet line on the first screen (it goes by itself once connected; after the world is up the bar ignores it)
  if (!Network.connected) loadWaiting(true);
  Network.on('onConnect', () => loadWaiting(false));
  Network.on('onJoined', () => loadWaiting(false));
  Network.on('onDisconnect', () => loadWaiting(true));
  wireSocialDeps();
  TravelCover.setToast(text => { if (_UI) _UI.toast(text); });

  Network.on('onConnect', () => {
    devLog('[MP] Connected to server');
  });

  Network.on('onReconnecting', () => {
    // One line for the connection: "Đã kết nối lại" (key 'net') rewrites it in place instead of stacking under it
    if (enabled && _UI) _UI.toast(t('net.reconnecting'), 8000, '', { key: 'net' });
  });

  Network.on('onJoined', (data) => {
    if (!(_buildCustomZoo && data.mapJSON)) TravelCover.cancel();
    // The server moved us out of the zoo into a world ("Đi đâu?", Về nhà): the zoo's state goes first. Only now, once
    // the server said yes: a world that is full or a guest without a home leaves us standing where we were
    // Leaving a world the games of that world reset all the same (joinKind: a raid the server forgot in a restart)
    const kind = joinKind(!!gameWorld, currentRoomId, data.roomId);
    if (kind === 'switch') { if (!_inVillage) cleanup(); else Games.reset(); }
    lastInputKey = ''; // the server has a fresh agent: send our state on the next frame
    // The socket dropped and came back into the room we are already standing in: keep the
    // world, only bring the state the server rebuilt (players, profile, chat, events) in line
    const rejoined = kind === 'rejoin';
    const previousAgentId = localAgentId;
    const building = !rejoined && !!(_buildCustomZoo && data.mapJSON);
    // Building (over several frames): the old world keeps nothing running for the new room until the new one stands
    if (!building) enabled = true;
    const mySeq = ++joinSeq;
    localAgentId = data.agentId;
    currentRoomId = data.roomId;
    // Track which world we are in, for the "village" portal toggle.
    _currentGroup = data.groupKey || null;
    _inVillage = !!(data.meta && data.meta.isVillage);
    if (!_inVillage && data.groupKey) _prevZooGroup = data.groupKey;
    const me = Auth.getUser();
    localLinkTarget = null;
    devLog('[MP] Joined room:', data.roomId, rejoined ? '(reconnected)' : '');
    syncServerClock(data.serverNow); // day/night and weather follow the server's clock

    // The server's new agent rides nothing: a rider asks again (game/spirit-ride.js)
    SpiritRide.reset();
    Portal.gameplay(true);
    PortalRooms.arrived(data); // portal build: report this room, follow an invite / instant multiplayer
    if (rejoined) { resyncAfterReconnect(data, previousAgentId); SpiritRide.enter(); return; }
    MatchMemory.check(kind => { if (_UI) _UI.toast(t(`net.matchEnded_${kind}`)); }); // (a reload in the middle of a duel or a race says it stopped)

    // The world is built over several frames: the answer is a promise, network.js lets the other handlers of onJoined
    // (the plug-ins) and the server's other messages wait for it
    if (building) return buildWorld(data, mySeq);
  });

  /** Build the joined world over several frames (game/build-queue.js), then put the player in it. */
  async function buildWorld(data, mySeq) {
    const alive = () => mySeq === joinSeq;
    pendingSpawns.clear(); // the crowd of the room I left
    const tick = makeYielder(); // the player-by-player parts below pause when their slice is used up
    {
      try {
        // a plug-in whose code the room's map needs (Sở Thú: its props) may hold the build until that code is in
        try { const ready = Hooks.call('join.prepare', null, data); if (ready) await ready; } catch (e) { console.error(e); }
        if (!alive()) return false;
        Profile.set(data.profile); // the world build below reads what was already found
        zooMap.load(data.mapJSON, { skipUnknown: true });
        // The server decides the character: an account's is fixed after its first join
        const me = data.snapshot && data.snapshot.agents && data.snapshot.agents.find(a => a.id === localAgentId);
        if (me && me.characterId && _Registry && _Registry.characters.get(me.characterId)) _app.character = me.characterId;
        const w = await _buildCustomZoo(zooMap, _app.character, data.meta, { online: true, alive });
        if (!w || !alive()) return false; // overtaken by a newer join (or a cleanup): this world is dropped, not entered
        // Player-zoo village: render parcels + enable the build HUD only inside it. Built before the world is shown (its
        // solids and its yard stand before anyone can walk), over several slices like the rest
        if (data.meta && data.meta.isVillage) {
          await runKitSliced(Village.initVillageSteps(w, data.meta, { app: _app, UI: _UI }), { alive });
          if (!alive()) return false;
        }
        enabled = true;
        gameWorld = w;

        // The server decides the shown name: the account's fixed name, or "[Khách] …" made unique
        const mine = data.snapshot && data.snapshot.agents && data.snapshot.agents.find(a => a.id === localAgentId);
        if (mine && mine.name) _app.playerName = mine.name;

        const hero = w.named[_app.character] || w.named.hero;
        // the first screen of the bare home (and of a newcomer) is the game, not a line about the room
        _enterGame(w, hero, '');

        // (a world that is not a village: nothing of one stays)
        if (!(data.meta && data.meta.isVillage)) Village.leaveVillage();

        if (_app.player && _app.player.g && data.snapshot && data.snapshot.agents) {
          const myAgent = data.snapshot.agents.find(a => a.id === localAgentId);
          if (myAgent) {
            _app.player.g.position.x = myAgent.x;
            _app.player.g.position.z = myAgent.z;
            // a newcomer appears facing its first pen (server newbie-spot.js)
            if (data.newcomer && Number.isFinite(myAgent.h)) { _app.player.heading = myAgent.h; _app.player.g.rotation.y = myAgent.h; }
            // and its first frame is already there, not a pan over from the world's default spot, with the animals
            // round it already about (a new world's animals all start idle for a few seconds)
            if (data.newcomer && _getEngine) {
              const { camera, controls } = _getEngine(), off = camera.position.clone().sub(controls.target), pg = _app.player.g.position;
              controls.target.set(pg.x, pg.y + 0.6, pg.z); camera.position.copy(controls.target).add(off); controls.update();
              for (const an of w.animals) if (an.state === 'idle' && !an.isPet && Math.hypot(an.g.position.x - pg.x, an.g.position.z - pg.z) < NEWCOMER_STIR_M) an.timer = 0;
            }
            applyBadge(_app.player, myAgent.league);
          }
        }

        if (_app.player && _app.player.g) {
          const pg = _app.player.g;
          pg.position.y += 1;
          _app.player._spawnDrop = { startY: pg.position.y, targetY: pg.position.y - 1, t: 0, dur: 0.25 };
        }
       
        applyLocalProfile(Profile.state);
        SpiritRide.enter(); // I rode here from another room: on again

        if (data.snapshot && data.snapshot.agents) {
          // the nearest few stand before the cover lifts; the rest of the crowd is drawn a few a frame after it, nearest first
          const mp = data.snapshot.agents.find(a => a.id === localAgentId) || { x: 0, z: 0 };
          const near = data.snapshot.agents.filter(a => a.id !== localAgentId && a.type === 'player')
            .sort((a, b) => Math.hypot((a.x || 0) - mp.x, (a.z || 0) - mp.z) - Math.hypot((b.x || 0) - mp.x, (b.z || 0) - mp.z));
          near.forEach((agentData, i) => { if (i >= FIRST_SPAWNS) spawnRemotePlayer(agentData); });
          for (const agentData of near.slice(0, FIRST_SPAWNS)) { spawnRemotePlayer(agentData, { now: true }); await tick(); if (!alive()) return false; }
        }
       
        if (_getEngine) { // the shaders of the scene as it now stands (people, their Linh Thú) are made under the cover, not on the first drawn frames
          try { const eng = _getEngine(); if (eng && eng.renderer && eng.renderer.compile) eng.renderer.compile(eng.scene, eng.camera); } catch (e) { console.error(e); }
        }
        TravelCover.ready(); // the world stands and the HUD is filled: lift once it has been drawn
      } catch (err) {
        TravelCover.cancel();
        enabled = true; // as when the build was one task: the room is joined, the world is not
        console.error('[MP] Failed to build world:', err);
        if (_UI) _UI.toast(t('play.loiKhiTaiBan'));
      }
    }
  }

  Network.on('onSnapshot', (snapshot) => {
    if (!enabled || !gameWorld) return;
    applySnapshot(snapshot);
  });

  Network.on('onPlayerJoin', (data) => {
    if (!enabled || !gameWorld) return;
    const existing = remoteAgents.get(data.id);
    if (existing) {
      // Already created from a full snapshot: only the name and extras may be newer
      existing.data = { ...existing.data, ...data };
      if (data.name) existing.model.name = data.name;
      applyRemoteExtras(existing.model, data);
    } else spawnRemotePlayer(data);
    // Only in a quiet room, and never for a reconnect: in a busy one arrivals would fill the toast column
  });

  Network.on('onPlayerLeave', (data) => {
    if (!enabled || !gameWorld) return;
    removeRemotePlayer(data.agentId || data.id);
  });

  // A home's chest: its use, and the lid opening for everyone
  Network.on('onZooResult', (d) => {
    if (!d) return;
    if (d.op === 'use' && d.usedStamp != null) Village.noteUsedUp(d.usedStamp); // a once-a-day item: its Space label turns grey
    if (!d.ok && d.reason && _UI) { _UI.toast(d.reason); return; }
    if (d.ok && d.op === 'use') Village.onUseResult(d);
  });
  Network.on('onZooStampUsed', (d) => Village.onStampUsed(d));

  Network.on('onInteractInvite', (data) => { if (enabled) showInvite(data); });
  Network.on('onInteractStart', (d) => clearPendingFor(d.members || [d.a, d.b])); // my invitation to them was accepted

  Network.on('onKick', (data) => {
    TravelCover.cancel();
    enabled = false;
    cleanup();
    // The same account started playing on another device (server one-session.js): back to the menu, which says
    // why (mp-integration.js); the server closed this connection and it does not reconnect by itself
    if (data && data.replaced && _returnToMenu) { _returnToMenu(); return; }
    if (_UI) _UI.toast(t('net.kicked', { reason: textOf(data) }));
  });




  // The one place the HUD learns of a purse, XP or look change (the profile chip, the coin counter and every panel read Profile).
  Network.on('onProfile', (data) => {
    if (!enabled || !data) return;
    Profile.set(data);
    applyLocalProfile(data);
  });
  Network.on('onGameResult', handleGameResult);
  Network.on('onGameState', (d) => { if (d && d.game) Games.state(d.game, d.state); }); // booth games (game/games.js)
  Network.on('onGameMsg', (d) => { if (d && typeof d.game === 'string') Games.message(d.game, d.type, d.payload); });
  Network.on('onResume', (d) => { if (d && typeof d.kind === 'string') { Games.resume(d.kind, d); if (d.ride) SpiritRide.resume(d.ride); } }); // a reload took a held seat back: the game restores its screen from the payload

  Network.on('onHunger', (data) => {
    if (!enabled || !data) return;
    const before = Hunger.fullness;
    Hunger.apply(data);
    if (before === null) return;
    if (data.hungry && before > 0) tellHungry();
    else if (!data.hungry && before > Hunger.warnAt && data.fullness <= Hunger.warnAt) { Sound.play('tummy'); sayToSelf(pickLine(PECKISH_LINES)); }
  });

  Network.on('onAgentProps', (data) => {
    if (!enabled || !gameWorld) return;
    // Cưỡi Linh Thú: on or off with a hop (or a fall), on every screen
    if (data.riding !== undefined) SpiritRide.set(modelOf(data.agentId), data.riding, { home: !!data.rideHome, off: data.rideOff, animate: true });
    if (data.said) { const m = modelOf(data.agentId); if (m && _UI) _UI.say(m, textOf(data.said)); return; } // a walker of Sở Thú answered (server/src/plaza/bot-play.js): a bubble over its head, as a person's
    if (data.rideSkill) { SpiritRide.skillSeen(modelOf(data.agentId), data.rideSkill); return; } // a rider's move (nét riêng theo dáng): nothing else rides on it
    if (data.agentId === localAgentId) { applyOwnIdentity(data); return; }
    const remote = remoteAgents.get(data.agentId);
    if (remote && remote.model) {
      applyRemoteExtras(remote.model, data);
      applyIdentity(remote.model, data);
      if (data.name) remote.data.name = data.name;
      if (data.characterId) remote.data.characterId = data.characterId;
    }
    else if (!remote && data.agent && data.agent.name) spawnRemotePlayer(data.agent); // hide and seek: a hider we never saw
  });

  Network.on('onPosCorrect', (data) => {
    if (!enabled || !_app || !_app.player) return;
    // Moved somewhere else (race start slot, hide and seek…): a walk, an action spot or a bench
    // would pull the player back toward where they were
    const pos = _app.player.g.position;
    // A small pull back (the server cut a step after the network stalled) slides out on screen instead of
    // snapping; a placement by the game (heading given), a long one or one mid-game still jumps at once
    const was = slideOffset(), d = Math.hypot(data.x - pos.x, data.z - pos.z);
    slide = typeof data.heading !== 'number' && d > 0.02 && d < SLIDE_MAX_M && !Games.playing()
      ? { x: pos.x + was.x - data.x, z: pos.z + was.z - data.z, t: 0 } : null;
    if (typeof data.heading === 'number' || Math.hypot(data.x - pos.x, data.z - pos.z) > 1) {
      Player.endBusyOf(_app.player);
      _app.player.busy = null; // no walk to the action's exit either
    }
    _app.player.g.position.x = data.x;
    _app.player.g.position.z = data.z;
    // Placed facing a way (the race start grid: everyone faces down the course)
    if (typeof data.heading === 'number') { _app.player.heading = data.heading; _app.player.g.rotation.y = data.heading; _app.player.vel = 0; }
    if (data.reason && _UI) _UI.toast(data.reason);
  });

  Network.on('onDisconnect', () => {
    Portal.gameplay(false); // not playing while the connection is down
    PortalRooms.left();
    TravelCover.cancel();
    if (enabled && _UI) _UI.toast(t('net.lostServer'));
  });

  Network.on('onError', (data) => {
    TravelCover.cancel(); // a refused trip (full world, a guest without a home): we stay where we were
    if (_UI) _UI.toast(textOf(data) || t('net.error'));
  });
}

/**
 * After a dropped socket rejoined the same room. The server cancelled our links, invites
 * and events for the old socket and the others removed our model, so start those from
 * the fresh ROOM_JOINED payload; the map and our own character stay as they are.
 * @param {number|null} previousAgentId the agent we had before the drop: a different one
 *   means the reconnect grace ran out and the server spawned us anew
 */
function resyncAfterReconnect(data, previousAgentId) {
   // an active event is sent again right after ROOM_JOINED
  resetDuo();
  clearSfxText();
  clearComedy();
  resetCrowd();
    // BOX_STATE comes again right after ROOM_JOINED
  CoinJuice.reset();  clearPixelFx();
  Games.reset(); // a game round still on (hide and seek, a race) is sent again right after ROOM_JOINED
  clearInvites();
  for (const [id] of remoteAgents) removeRemotePlayer(id);
  remoteAgents.clear();
  playClock = makeClock();

  Profile.set(data.profile);
  applyLocalProfile(Profile.state);

  const agents = (data.snapshot && data.snapshot.agents) || [];
  const mine = agents.find(a => a.id === localAgentId);
  if (mine && _app && _app.player) {
    if (mine.name) _app.playerName = mine.name;
    applyBadge(_app.player, mine.league);
    if (data.agentId !== previousAgentId && _app.player.g) {
      _app.player.g.position.x = mine.x;
      _app.player.g.position.z = mine.z;
    }
  }
  for (const a of agents) {
    if (a.id !== localAgentId && a.type === 'player') spawnRemotePlayer(a);
  }
  Social.sendSettings();
  if (_UI) _UI.toast(t(data.agentId === previousAgentId ? 'net.reconnected' : 'net.reconnectedMoved'), 2400, '', { key: 'net' });
}

/** Bring the local world and character in line with the latest profile. */
function applyLocalProfile(p) {
  if (!p || !gameWorld) return;
  const me = _app && _app.player;
  if (!me) return;
  applyHair(me, p.hair ? p.hair.worn : null); // before the clothes: both repaint the same body
  applyOutfit(me, outfitOf(p.equipped));
  applyPetGolden(me, !!p.goldenPet);
  applyPet(me, p.activeCompanion || null);
  if (me._pet) me._pet.tagName = p.companionName || '';
   // Linh Thú walking behind me (all of them)
  const title = p.activeTitle && gameData.species[p.activeTitle] ? t('play.banThanCua', { p0: gameData.species[p.activeTitle].name }) : '';
  applyAura(me, !!title);
  me.title = title;
  wearFlair(me, p.flair ? p.flair.worn : null);
}

/** What other players show: comes in snapshots. */
function applyRemoteExtras(model, data) {
  if (data.hair !== undefined) applyHair(model, data.hair); // before the clothes: both repaint the same body
  if (data.outfit) applyOutfit(model, data.outfit);
  if (data.outfit || data.tool !== undefined) model.toolItem = data.tool || null; // held tool: ai.js syncHeld draws it in the hand
  if (data.petGolden !== undefined) applyPetGolden(model, data.petGolden);
  if (data.pet !== undefined) applyPet(model, data.pet);
  if (data.petName !== undefined && model._pet) model._pet.tagName = data.petName || '';
  if (data.spirits !== undefined) {} // Linh Thú, up to the quality cap
  if (data.riding) SpiritRide.set(model, data.riding, { home: !!data.rideHome, animate: false }); // already riding when we met them
  if (data.title !== undefined) {
    model.title = data.title || '';
    applyAura(model, !!data.title);
  }
  if (data.league !== undefined) applyBadge(model, data.league);
  if (data.flair !== undefined) wearFlair(model, data.flair);
  if (data.together !== undefined) { // Cùng bạn 🤝 (server together.js): a burst of stars when it starts
    if (data.together && !model.together && model.g) fxSparks(model.g.position.x, 2.1, model.g.position.z, { count: 10, color: 0xffd23f, up: 2 });
    model.together = !!data.together;
  }
  Games.agentProps(model, data); // a game's own props (hide and seek: the disguise)
}

/**
 * A new name or character (rename / character card) on a model already in the world. The
 * name tag reads `model.name`; the body is rebuilt in place with a puff of smoke.
 */
function applyIdentity(model, data) {
  if (!model || !model.g) return false;
  if (data.name) model.name = data.name;
  const def = data.characterId && _Registry && _Registry.characters.get(data.characterId);
  if (!def || !def.look) return false;
  reskinPerson(model, def.look);
  if (!model.concealed) Games.lookPuff(model.g.position.x, model.g.position.z); // hide and seek's ninja smoke (Games.define lookPuff)
  return true;
}

/** The server confirmed our own new name or character (also for another tab of the account). */
function applyOwnIdentity(data) {
  const me = _app && _app.player;
  if (!data.name && !data.characterId) return;
  if (data.name) {
    _app.playerName = data.name;
    if (_UI && _UI.setGreeting) _UI.setGreeting(data.name);
  }
  if (data.characterId) _app.character = data.characterId; // a reconnect asks for this one
  if (me && applyIdentity(me, data)) Sound.play('transform');
  // The main screen shows the account's name and character: keep it in line
  window.dispatchEvent(new CustomEvent('zoo:identity', { detail: { name: data.name || null, character: data.characterId || null } }));
}

/** League tier badge and last week's trophy beside the name tag. */
function applyBadge(model, league) {
  model.leagueBadge = league ? league.badge : '';
  model.trophy = league ? (league.trophy || '') : '';
}

const cappedToday = new Set(); // 'YYYY-MM-DD:speciesId' already told that feeding pays no more today

/**
 * What a paying feed shows: the animal eats (`an` = the one a throw reached, else the nearest of the species), a
 * funny reaction now and then (a hand feed only: a throw has its own), the friendship over it, the wish dance, and
 * its coins springing from it into the counter.
 */
function feedShown(r, an) {
  const at = an || nearestOf(r.species);
  Sound.animal(r.species);
  reactToCare(r.species, { fed: true, foodItem: r.item || lastFedFood(), an });
  if (!r.wish && !r.toss) playFeedReaction(at); // about one feed in four: a funny reaction (game/feed-react.js)
  showFloatingReward(r.species, r.yard ? (r.favorite ? '❤️ 😍' : '❤️') : friendGainText(r, r.favorite ? ' 😍' : ''), an); // (a yard beast has no friendship to count)
  // Thú đòi món: the right food, a dance (game/feed-wish-view.js)
  if (r.wish) celebrateWish(r.species, r.wish, an);
  const extra = (r.wish && r.wish.coins) || 0;
  if (r.coins > 0 || r.xp > 0 || extra > 0) payPop({ coins: r.coins + extra, xp: r.xp + ((r.wish && r.wish.xp) || 0), from: at });
}

/**
 * Coins (and XP) of an answer that comes without its own MSG.REWARD: the pop over me (words: false when a toast
 * already says it), the coins from `from` (an animal, a button) or me, into the counter (game/coin-juice.js).
 */
function payPop({ coins = 0, xp = 0, from = null, words = true } = {}) {
  const me = _app && _app.player;
  if (!(coins > 0) && !(xp > 0)) return;
  if (words && me && me.g) { rewardPop(me, { coins, xp, from }); return; }
  if (coins > 0) coinBurst(from || me || null, coins);
}


/* Hunger talk: a speech bubble over the player's own head. `UI.say` only sets the local
   agent's `chat`, which the input message never carries, so nobody else sees it. */
// Hungry is good news now: a snack eaten hungry gives its treat (the hot dog's: rewards.buffs via
// snacks.items.hotdog.grants.buff, ×2 XP for a while), so the lines say so
const HOTDOG_XP = `${multText(snackMult('hotdog'))} XP`;
const PECKISH_LINES = [t('play.doiRoiAnHot', { HOTDOG_XP }), t('play.bungReoQuayHot'), t('play.ngheMuiHotDog')];
const HUNGRY_LINES = [t('play.doiMeoRoiHot'), t('play.bungReoUngUc', { HOTDOG_XP }), t('play.themMotCayKem'), t('play.gheQuaySnackBar')];
const HUNGRY_REPEAT_SEC = [60, 120]; // while still empty, say it again after a random wait in this range (it used to nag every few seconds)
const HUNGRY_SOUND_GAP_SEC = 45; // the tummy sound is rarer than the bubble, or it gets tiring
let lastTummy = -Infinity;
const HUNGRY_BUSY_RETRY_SEC = 3; // the player's own chat bubble is up: wait and try again, never cover it
let hungryTimer = null;
let lastLine = '';

const pickLine = lines => {
  const pool = lines.filter(l => l !== lastLine);
  lastLine = pool[Math.floor(Math.random() * pool.length)];
  return lastLine;
};

/** A bubble only this player sees; none in a game's focus mode (hide and seek), where the screen stays quiet. */
function sayToSelf(text) {
  if (!_UI || !_app || !_app.player || Games.focus()) return;
  _UI.say(_app.player, text);
}

/** The stomach is empty: grumble every few seconds until the player eats, but only while their own chat bubble is not showing. */
function tellHungry() {
  clearTimeout(hungryTimer);
  hungryTimer = null;
  if (!enabled || !Hunger.hungry) return;
  const me = _app && _app.player;
  if (me && me.chat && me.chat.until > performance.now() / 1000) {
    hungryTimer = setTimeout(tellHungry, HUNGRY_BUSY_RETRY_SEC * 1000);
    return;
  }
  const now = performance.now() / 1000;
  if (now - lastTummy >= HUNGRY_SOUND_GAP_SEC) { lastTummy = now; Sound.play('tummy'); }
  sayToSelf(pickLine(HUNGRY_LINES));
  const [lo, hi] = HUNGRY_REPEAT_SEC;
  hungryTimer = setTimeout(tellHungry, (lo + Math.random() * (hi - lo)) * 1000);
}

// Whatever made the player hungry (walking, joining a room already hungry, a profile reload),
// keep the grumble loop running while hungry and stop it once fed.
Hunger.on((fullness, hungry) => {
  if (hungry && !hungryTimer) hungryTimer = setTimeout(tellHungry, 1500);
  else if (!hungry && hungryTimer) { clearTimeout(hungryTimer); hungryTimer = null; }
});

let photoGuestHinted = false; // guests are told once per visit that the album needs an account

function handleGameResult(r) {
  if (!_UI) return;
  if (r.ok && r.soft && r.reason) { _UI.toast(r.reason); return; } // the soft daily rule: "Thưởng đầu ngày, còn N" / "Thưởng 60%" (server/src/soft-daily.js)
  if (!r.ok) {
    if (r.op === 'interact') clearPending(r.inviteId); // declined, expired, or could not start
    if (r.op === 'collect' && r.gone) {} // already picked up (another tab)
    if (r.op === 'buy' && r.capped) return; // not an error: the out-of-food card asks instead (ui/food-card.js)
    if (r.op === 'pet_start') onPetResult(r.op, r); // the stroke session did not open (game/pet-strokes.js)
    if (r.op === 'feed') tossRefused(r); // a thrown food bounces back (game/feed-toss.js; nothing when none is in the air)
    if (r.reason) { Sound.play('error'); _UI.toast(r.reason); }
    return;
  }
  const speciesName = r.species && gameData.species[r.species] ? gameData.species[r.species].name : '';
  switch (r.op) {
    case 'flair_buy': // ui/flair-panel.js puts it on
      break;    case 'hair_buy':    case 'feed': {
      // Ném đồ ăn (game/feed-toss.js): the same feed, shown when the food lands, on the animal it was thrown to
      if (!(r.toss && tossFed(r, an => feedShown(r, an)))) feedShown(r, null);
      // Past rewards.feedAnimal.dailyPerSpecies: friendship only; say so once per species a day
      const cappedKey = `${gameDay(Date.now(), gameData.homeQuest.resetUtcHour)}:${r.species}`;
      if (r.capped && !cappedToday.has(cappedKey)) {
        cappedToday.add(cappedKey);
        const sp = gameData.species[r.species];
        _UI.toast(t('play.homNayAnDu', { p0: sp ? sp.name : t('play.be') }));
      }
      break;
    }
    case 'crop_pick': // a crop picked at home: the words and the coins rise over me and fly into the chip
      payPop({ coins: r.coins, xp: r.xp });
      break;
    case 'pet_start': case 'pet_strokes':
      onPetResult(r.op, r);
      if (r.op === 'pet_strokes' && r.ok && r.strokes) { reactToPet(r.species); if (r.friendship != null) showFloatingReward(r.species, `❤️ +${gameData.rewards.friendship.pet}`); }
      break;
    case 'pet':
      Sound.animal(r.species);
      reactToPet(r.species);
      showFloatingReward(r.species, friendGainText(r, ''));
      break;
    case 'companion_feed':
      Sound.animal(r.species);
      reactCompanion({ fed: true, favorite: !!r.favorite });
      break;
    case 'companion_pet':
      Sound.animal(r.species);
      reactCompanion({ fed: false });
      break;
    case 'buy':
      Sound.play('coin');
      // Bought on the spot from the out-of-food card (ui/food-card.js): it feeds the animal at once
      if (r.quick || r.stall) { _UI.toast(t('play.daMua2', { p0: gameData.items[r.itemId].name.toLowerCase(), p1: formatFull(r.price) })); break; }
      break;
    case 'item_use':
      if (r.use === 'rename') { Sound.play('success'); _UI.toast(t('play.daDoiTenThanh', { name: r.name })); }
      else _UI.toast(t('play.daDoiNhanVat'));
      break;
    case 'snack': {
      Sound.play('coin');
      const name = gameData.snacks.items[r.item] ? gameData.snacks.items[r.item].name : r.item;
      // Bought on the spot (the meal card): it drops onto my head and I eat it at once
      if (r.quick) {
        break;
      }
      if (_app && _app.player && !_app.player.carry) { _app.player.carry = r.item; _app.player.paidSnack = true; }
      _UI.toast(t('play.daMua5', { name, p1: formatFull(r.price), p2: hudTouch() ? t('play.bamNutTronDe') : t('play.nhanSpaceDeAn') }));
      break;
    }
    case 'snack_eat': // the stomach fills only now; eaten hungry, the snack's treat starts (the belly shows its time)
    {
      const litter = _app && _app.player && _app.player.litter ? t('play.nhoBoVoVao') : ''; // a hot dog leaves its wrapper
      if (r.buff) {
        Sound.play('fanfare');
        _UI.toast(t('play.xpTrongPhut', { icon: r.buff.icon, name: r.buff.name, p2: multText(r.buff.mult), p3: Math.round(r.buff.sec / 60), litter }), 3600);
        sayToSelf(t('play.ngonDiKiemXp'));
      } else {
        _UI.toast(t('play.ngonQuaLanSau', { litter }), 3600);
      }
      break;
    }
    case 'interact_invite':
      showPending(r); // the waiting card is the feedback: who, what, countdown, Hủy
      break;
    case 'friend':
      Sound.play('success');
      if (r.accepted) _UI.toast(t('play.banVaDaLa', { name: shownName(r.name) }));
      else if (r.requested) _UI.toast(t('play.daGuiLoiMoi', { name: shownName(r.name) }));
      break;
    case 'companion':
      if (r.companion) _UI.toast(t('play.seDiCungBan', { p0: gameData.species[r.companion].name }));
      else if (r.mode === 'auto') _UI.toast(t('play.chuaKetThanLoai'), 3800);
      else _UI.toast(t('play.khongDatThuNua'));
      break;
    case 'companion_name':
      _UI.toast(t('play.daDatTenCho'));
      break;
    case 'title':
      _UI.toast(r.title ? t('play.danhHieuBanThan', { p0: gameData.species[r.title].name }) : t('play.daBoDanhHieu'));
      break;
    case 'collect':
      Sound.play('pop');
      _UI.toast(`${gameData.items[r.item].icon} ${r.first ? t('play.timDuoc') : t('play.nhatThem')} ${gameData.items[r.item].name}!${r.xp ? ` +${r.xp} XP` : ''}`);
      if (r.coins > 0) payPop({ coins: r.coins, words: false }); // the find's coins (the toast names the find)
      break;
    case 'sort':
      _UI.toast(r.same ? t('play.tuiDoDaGon') : t('play.daXepGonTui'));
      break;
    case 'item_consume': { // "Dùng" in the bag (a ticket or buff)
      Sound.play(r.buff ? 'fanfare' : 'success');
      if (r.snack) {
        _UI.toast(r.buff ? t('play.xpTrongPhut2', { icon: r.buff.icon, name: r.buff.name, p2: multText(r.buff.mult), p3: Math.round(r.buff.sec / 60) }) : t('play.ngonQuaLanSau2'), 3600);
      } else if (r.buff) {
        _UI.toast(t('play.conPhut', { icon: r.buff.icon, name: r.buff.name, p2: r.buff.affect === 'coins' ? 'Xu' : 'XP', p3: multText(r.buff.mult), p4: Math.round(r.buff.sec / 60) }), 3600);
      }
      break;
    }
    case 'photo':
      // The album keeps only a photo the server counted: say why when this one stays out of it
      if (!(r.gain > 0)) _UI.toast(t('play.vuaChupRoiCho', { p0: speciesName ? speciesName.toLowerCase() : t('play.banNay') }));
      else if (Profile.guest && !photoGuestHinted) { photoGuestHinted = true; _UI.toast(t('play.dangNhapDeLuu2')); }
      break;
    case 'photo_save':
      if (r.species === '_duo') break; // the polaroid card says it itself (game/duo-photo.js)
      _UI.toast(t('play.daLuuAnhVao'));
      break;
    default:
      break;
  }
}

const round2 = v => Math.round(v * 100) / 100; // 1 cm / 0.01 rad, the precision snapshots carry anyway
const INPUT_RESEND_MS = 1000; // an unchanged state still goes out this often: volatile emits can drop the last change
let lastInputKey = '';
let lastInputAt = 0;

/** Sends the local player's state; skips it while nothing changed (standing still costs ~nothing). */
function sendLocalInput(now) {
  if (!enabled || !_app || !_app.player) return;
  const me = _app.player;
  const p = me.g.position;
  const msg = {
    x: round2(p.x), z: round2(p.z),
    h: round2(me.heading || 0),
    vel: round2(me.vel || 0),
    state: me.state || 'stand',
  };
  const act = (me.overlay && me.overlay.act) || me.act;
  if (act) msg.act = act;
  if (me.posture) msg.posture = me.posture;
  if (me.carry || me.tempItem) msg.carry = me.carry || me.tempItem;
  const key = JSON.stringify(msg);
  if (key === lastInputKey && now - lastInputAt < INPUT_RESEND_MS) return;
  lastInputKey = key;
  lastInputAt = now;
  msg.t = Math.round(now); // when this position was true, on this page's clock (server input-clock.js: others draw the walk by it)
  Network.sendState(msg);
}

/**
 * Followers in a hand-in-hand / piggyback / train chain are drawn next to the one ahead
 * *as this screen shows them*, not where the server put them. Each side sees the other
 * one late (the leader sees the follower a round trip late, the follower sees the leader
 * through interpolation), so trusting server positions pulls the pair apart on the
 * leader's screen and squeezes them together on the follower's.
 */
function placeLinkedFollowers(dt) {
  if (!(_app && _app.link && _app.link.role === 'follow')) localLinkTarget = null;
  const placed = new Set();
  const followLinkOf = (m) => {
    if (m === (_app && _app.player)) {
      const link = _app.link;
      if (!link || link.role !== 'follow') return null;
      return localLinkTarget && localLinkTarget.link ? localLinkTarget.link : null;
    }
    return m.link && m.link.role === 'follow' ? m.link : null;
  };
  const place = (m, depth) => {
    if (!m || !m.g || placed.has(m) || depth > 8) return;
    placed.add(m);
    const link = followLinkOf(m);
    if (!link) { m._linkSnapped = false; return; }
    const ahead = modelOf(link.with);
    if (ahead && ahead.g) {
      place(ahead, depth + 1); // a train car follows the car already placed this frame
      const spot = linkSpot(link.kind, ahead.g.position.x, ahead.g.position.z, ahead.heading);
      putAt(m, spot.x, spot.z, ahead.heading, ahead.vel || 0, dt);
    } else if (m === _app.player && localLinkTarget) {
      const t = localLinkTarget;
      putAt(m, t.x, t.z, t.h, t.vel, dt);
    }
    if (m.isRemotePlayer && _syncHeld) _syncHeld(m);
  };
  if (_app && _app.player) place(_app.player, 0);
  for (const r of remoteAgents.values()) place(r.model, 0);
}

/** Glide to the spot when the link starts, then stay glued to it. */
function putAt(m, x, z, h, vel, dt) {
  const g = m.g;
  if (!m._linkSnapped && Math.hypot(x - g.position.x, z - g.position.z) < 0.08) m._linkSnapped = true;
  const k = m._linkSnapped ? 1 : 1 - Math.exp(-12 * dt);
  g.position.x += (x - g.position.x) * k;
  g.position.z += (z - g.position.z) * k;
  let dh = h - m.heading;
  while (dh > Math.PI) dh -= Math.PI * 2;
  while (dh < -Math.PI) dh += Math.PI * 2;
  m.heading += dh * k;
  g.rotation.y = m.heading;
  if (m === _app.player) { if (_app.link) _app.link.vel = vel; }
  else m.vel = vel;
}

/** ?stats: the time spent building other players' models (`spawn`, inside `net` or `player`). */
function spawnRemotePlayer(data, { now = false } = {}) {
  if (!now) { // a crowd arriving is built a few per frame, the nearest first (never all in one frame)
    if (remoteAgents.has(data.id)) return;
    pendingSpawns.set(data.id, { ...(pendingSpawns.get(data.id) || {}), ...data });
    return;
  }
  pendingSpawns.delete(data.id);
  const t0 = Perf.now();
  try { spawnRemotePlayerNow(data); } finally { Perf.addExtra('spawn', t0); }
}

const pendingSpawns = new Map(); // id -> latest data of a player waiting to be drawn
const FIRST_SPAWNS = 6;           // under the travel cover
const SPAWN_SLICE_MS = 5;        // per frame: a person and their squad are one piece of work, at least one a frame
/** Per frame: draw the waiting players, nearest to me first, until the slice is used. */
function drainSpawns() {
  if (!pendingSpawns.size) return;
  if (!gameWorld) { pendingSpawns.clear(); return; }
  const me = _app && _app.player && _app.player.g && _app.player.g.position;
  const t0 = performance.now();
  while (pendingSpawns.size) {
    let best = null, bd = Infinity;
    for (const d of pendingSpawns.values()) {
      const dd = me ? Math.hypot((d.x || 0) - me.x, (d.z || 0) - me.z) : 0;
      if (dd < bd) { bd = dd; best = d; }
    }
    spawnRemotePlayer(best, { now: true });
    if (performance.now() - t0 > SPAWN_SLICE_MS) break;
  }
}

function spawnRemotePlayerNow(data) {
  if (!gameWorld) return;
  if (remoteAgents.has(data.id)) return;
  // One name = one player (accounts and guests have unique names): an older model under another id is
  // that player's earlier agent, still drawn here (it left while this page missed the news)
  if (data.name) for (const [id, r] of remoteAgents) if (r.model && r.model.name === data.name) removeRemotePlayer(id);
  let look = data.look || { shirt: 0x6f8fd8, pants: 0x2f5ea8, hair: 0x4a2a12 };
  if (data.characterId && _Registry && _Registry.characters) {
    const charDef = _Registry.characters.get(data.characterId);
    if (charDef && charDef.look) look = charDef.look;
  }
  let sp = gameWorld.spaces[0];
  if (!sp && gameWorld.walk && gameWorld.walk.length > 0) {
    const w = gameWorld.walk[0];
    sp = { x1: w.x1, z1: w.z1, x2: w.x2, z2: w.z2, y: 0, obst: [], agents: [] };
  }
  if (sp) {
    const agent = gameWorld.spawnPerson(
      sp, data.x || (sp.x1 + sp.x2) / 2, data.z || (sp.z1 + sp.z2) / 2,
      look, 'plaza', { name: data.name || t('play.nguoiChoi') }
    );
    if (agent) {
      agent.remoteId = data.id;
      agent.isRemotePlayer = true;
      agent.isBot = !!data.bot; // a Thú máy of the arena: no player menu
      agent.name = data.name || t('play.nguoiChoi');
      agent.g.position.y += 1;
      agent._spawnDrop = { startY: agent.g.position.y, targetY: agent.g.position.y - 1, t: 0, dur: 0.25 };
      applyRemoteExtras(agent, data);
      remoteAgents.set(data.id, {
        model: agent, data: data,
        lastX: data.x || agent.g.position.x,
        lastZ: data.z || agent.g.position.z,
        lastH: data.h || 0,
      });
    }
  }
}

const leaveParticles = [];
function spawnLeaveEffect(pos) {
  if (!gameWorld) return;
  const count = 12;
  const geo = new THREE.BufferGeometry();
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    positions[i * 3] = pos.x;
    positions[i * 3 + 1] = pos.y + 1;
    positions[i * 3 + 2] = pos.z;
  }
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const mat = new THREE.PointsMaterial({ color: 0xffd23f, size: 0.18, transparent: true, opacity: 1, depthWrite: false });
  const mesh = new THREE.Points(geo, mat);
  gameWorld.dynamicRoot.add(mesh);
  const particles = [];
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2;
    const speed = 1.5 + Math.random() * 2;
    particles.push({
      vx: Math.cos(angle) * speed * (0.6 + Math.random() * 0.4),
      vy: 2 + Math.random() * 3,
      vz: Math.sin(angle) * speed * (0.6 + Math.random() * 0.4)
    });
  }
  leaveParticles.push({ mesh, geo, mat, particles, t: 0, dur: 0.7 });
}

/** `quiet`: no leave effect (a player dropped out of view, not one leaving the room). */
function removeRemotePlayer(agentId, quiet = false) {
  pendingSpawns.delete(agentId);
  const remote = remoteAgents.get(agentId);
  if (!remote || !gameWorld) return;
  if (remote.model && remote.model.g) {
    clearCompanion(remote.model);
    dropFlair(remote.model);
    // A mount lives in the world's dynamicRoot, not under its rider: a rider who leaves still riding
    // (a bot removed at the end of an arena match, a racer who quits) would leave it standing there
    if (remote.model._mount) setMount(remote.model, null);
    if (!quiet) spawnLeaveEffect(remote.model.g.position);
    if (remote.model.g.parent) remote.model.g.parent.remove(remote.model.g);
    disposeGeometries(remote.model.g); // (a walker who left: his own geometries would stay on the GPU)
  }
  const idx = gameWorld.people.indexOf(remote.model);
  if (idx >= 0) gameWorld.people.splice(idx, 1);
  remoteAgents.delete(agentId);
}

/** In or out of this player's view in a crowded room (server snapshot-view.js): hidden, kept, shown again in place. */
/**
 * A player sent whole (wire 2: back in my view in a crowded room): whatever changed while they were out of
 * sight. Looks come through applyRemoteExtras; here what it only adds: a ride that ended, a new name or body.
 */
function applyWhole(remote, d) {
  const m = remote.model;
  if (!d.riding && m._spiritRide && m._spiritRide.phase !== 'off') SpiritRide.set(m, null, { animate: false });
  const renamed = d.name && d.name !== remote.data.name, reskinned = d.characterId && d.characterId !== remote.data.characterId;
  if (reskinned) applyIdentity(m, d);
  else if (renamed) m.name = d.name;
  if (renamed) remote.data.name = d.name;
  if (reskinned) remote.data.characterId = d.characterId;
}

function setFarOff(m, off) {
  if (!m || !!m._farOff === off) return;
  m._farOff = off;
  if (off) m._farOffAt = performance.now();
  if (!off) m._snapNext = true; // back in view: appear where the server says, no glide across the map
  refreshConcealed(m);
}

function applySnapshot(snapshot) {
  // Crowded room: players who left this player's view are hidden until the server sends them again
  if (snapshot.out) for (const id of snapshot.out) { const r = remoteAgents.get(id); if (r) setFarOff(r.model, true); }
  // A full snapshot of a room that is not crowded (any more): everybody is in view
  if (snapshot.full && !snapshot.views) for (const r of remoteAgents.values()) setFarOff(r.model, false);
  if (!snapshot.agents) return;
  const now = performance.now();
  // The server's clock of this tick (an older server sends none: its arrival stands in)
  const serverMs = typeof snapshot.ms === 'number' ? snapshot.ms : now;
  clockSample(playClock, now, serverMs);
  for (const agentData of snapshot.agents) {
    if (agentData.id === localAgentId) {
      if (agentData.link && agentData.link.role === 'follow') localLinkTarget = { x: agentData.x, z: agentData.z, h: agentData.h, vel: agentData.vel || 0, link: agentData.link };
      if (agentData.league !== undefined && _app && _app.player) applyBadge(_app.player, agentData.league);
      continue;
    }
    if (agentData.type === 'player') {
      const remote = remoteAgents.get(agentData.id);
      if (remote && remote.model) {
        if (!snapshot.full) setFarOff(remote.model, false); // a delta only carries players in this player's view
        remote.targetX = agentData.x;
        remote.targetZ = agentData.z;
        // Its place in time: when its own report was true (`age`, server input-clock.js), else this tick
        const smp = { t: serverMs - (agentData.age || 0), x: agentData.x, z: agentData.z, h: agentData.h || 0, vel: agentData.vel || 0 };
        // A jump no walker or rider makes in the time since its last sample: the server moved them, show them there
        if (remote.track && remote.model.g && isJump(remote.track, smp)) remote.model._snapNext = true;
        const m = remote.model;
        if (!remote.track) { remote.track = makeTrack(); trackReset(remote.track, smp); }
        else if (m._snapNext) trackReset(remote.track, smp);
        else trackPush(remote.track, smp);
        if (m._snapNext && m.g) {
          // Back in sight after hiding: appear where they are, no glide across the map
          m._snapNext = false;
          m.g.position.x = agentData.x;
          m.g.position.z = agentData.z;
          m.heading = agentData.h || 0;
        }
        m.state = agentData.state || 'stand';
        m.act = agentData.act || null;
        m.posture = remotePosture(agentData.posture, !!m._mount); // a rider stays seated between frames (arena bots report none)
        m.carry = agentData.carry || null;
        m.link = agentData.link || null;
        applyRemoteExtras(m, agentData);
        if (agentData.whole) applyWhole(remote, agentData);
      } else if (!remote && agentData.name) {
        // Delta snapshots carry no name or look: wait for player:join or a full snapshot
        spawnRemotePlayer(agentData);
      }
    }
    if (agentData.type === 'npc' && gameWorld) {
      const npc = findLocalNPC(agentData.id);
      if (npc) {
        npc._serverTarget = { x: agentData.x, z: agentData.z, h: agentData.h, vel: agentData.vel || 0 };
        npc.state = agentData.state || 'stand';
        if (agentData.act !== undefined) npc.act = agentData.act;
        if (agentData.posture !== undefined) npc.posture = agentData.posture;
      }
    }
  }
}

const npcIdMap = new Map();
function findLocalNPC(serverAgentId) {
  if (npcIdMap.has(serverAgentId)) return npcIdMap.get(serverAgentId);
  if (!gameWorld) return null;
  const localNPCs = gameWorld.people.filter(p => !p.controlled && !p.isRemotePlayer);
  const mappedIds = new Set(npcIdMap.values());
  const unmapped = localNPCs.filter(n => !mappedIds.has(n));
  if (unmapped.length > 0) {
    npcIdMap.set(serverAgentId, unmapped[0]);
    return unmapped[0];
  }
  return null;
}

/**
 * A crowded room: a player out of my view this long is dropped (model, Linh Thú, companion, flair). Only hiding
 * them kept every player ever met on the page: walking through a crowd of a thousand built a thousand models and
 * every frame still went over them. The server sends them whole when they come back into view (snapshot-send.js).
 */
const FAR_DROP_MS = 20000;
let lastDropAt = 0;
function dropFarOff(now) {
  for (const [id, r] of remoteAgents) if (r.model && r.model._farOff && now - (r.model._farOffAt || now) > FAR_DROP_MS) removeRemotePlayer(id, true);
}

function updateFrame(dt) {
  if (!enabled) return;
  drainSpawns();
  Village.updateVillage(); // move the claim ghost to the player, when claiming
  const now = performance.now();
  if (now - lastDropAt > 1000) { lastDropAt = now; dropFarOff(now); }
  // Animate spawn drop-in for local player
  if (_app && _app.player && _app.player._spawnDrop) {
    const sd = _app.player._spawnDrop;
    sd.t += dt;
    const p = Math.min(sd.t / sd.dur, 1);
    _app.player.g.position.y = sd.startY + (sd.targetY - sd.startY) * (p * p);
    if (p >= 1) { _app.player.g.position.y = sd.targetY; _app.player._spawnDrop = null; }
  }

  for (const [id, remote] of remoteAgents) {
    const m = remote.model;
    if (m && m._spawnDrop) {
      const sd = m._spawnDrop;
      sd.t += dt;
      const p = Math.min(sd.t / sd.dur, 1);
      m.g.position.y = p < 1 ? sd.startY + (sd.targetY - sd.startY) * (p * p) : sd.targetY;
      if (p >= 1) { m.g.position.y = sd.targetY; m._spawnDrop = null; }
    }
  }

  // Leave particles
  for (let i = leaveParticles.length - 1; i >= 0; i--) {
    const fx = leaveParticles[i];
    fx.t += dt;
    const p = fx.t / fx.dur;
    if (p >= 1) {
      fx.mesh.parent.remove(fx.mesh);
      fx.geo.dispose(); fx.mat.dispose();
      leaveParticles.splice(i, 1);
      continue;
    }
    fx.mat.opacity = 1 - p;
    const pos = fx.geo.attributes.position.array;
    for (let j = 0; j < fx.particles.length; j++) {
      const pp = fx.particles[j];
      pos[j * 3] += pp.vx * dt;
      pos[j * 3 + 1] += pp.vy * dt;
      pos[j * 3 + 2] += pp.vz * dt;
      pp.vy -= 6 * dt;
    }
    fx.geo.attributes.position.needsUpdate = true;
  }

  // Remote players: played back from their timed samples (remote-interp.js), one smooth clock for all, read
  // at the frame's own time (app.js frameAt: even steps, whatever work this frame did before)
  const frameAt = _app && typeof _app.frameAt === 'number' ? _app.frameAt : now;
  const playDt = updateFrame._at ? Math.max(0, Math.min(100, frameAt - updateFrame._at)) : dt * 1000;
  updateFrame._at = frameAt;
  const playNow = clockNow(playClock, frameAt), playDelay = clockDelay(playClock);
  for (const [id, remote] of remoteAgents) {
    // A game drew this one off its smoothed spot last frame (model.visualOffset: a rival knocked on my screen): take that off first
    const vo = remote.model && remote.model.g && remote.model.visualOffset;
    if (vo) { remote.model.g.position.x -= vo.x; remote.model.g.position.z -= vo.z; remote.model.visualOffset = null; }
    if (!remote.model || !remote.model.g || !remote.track || playNow === null) continue;
    // A game may play this one back sooner ({ delay, extrap } ms, `clamp`): the arena, whose blows are judged on server positions
    const play = Games.ahead(id, remote);
    const m = remote.model, g = m.g;
    // Default playback: this one's own delay (further back for a crowd's far players, sent less often)
    const p = trackFrame(remote.track, playNow, play && typeof play.delay === 'number' ? play.delay : trackDelay(remote.track, playDelay, playDt),
      play && typeof play.extrap === 'number' ? play.extrap : PLAY.extrapMs, playDt,
      { x: g.position.x, z: g.position.z, h: m.heading || 0 });
    let x = p.x, z = p.z;
    if (play && play.clamp) { const c = play.clamp(x, z); x = c.x; z = c.z; trackDrawn(remote.track, x, z); }
    g.position.x = x; g.position.z = z;
    // (the duo photo pins the pose: a partner with no screen of its own, a bot, would turn back to the server's heading each frame)
    m.heading = typeof m._shotHeading === 'number' ? m._shotHeading : p.h;
    g.rotation.y = m.heading;
    // A drawn spot that does not move while the samples say 'walking' (the server sends nothing for one it did not see change, a
    // blocked walker, a sample that ran out): not the walk cycle in place, a standing person
    const sp = playDt > 0 ? Math.hypot(x - (remote._drawX ?? x), z - (remote._drawZ ?? z)) / (playDt / 1000) : p.vel;
    remote._drawX = x; remote._drawZ = z;
    remote._stuckMs = p.vel > 0.3 && sp < 0.05 ? (remote._stuckMs || 0) + playDt : 0;
    m.vel = remote._stuckMs > 300 ? 0 : p.vel;
    if (_syncHeld) _syncHeld(m);
  }

  // A crowd: the nearest drawn in full, the next ones plain, the farthest not drawn (game/crowd-lod.js); my linked
  // partner and whoever plays my booth game with me stay
  if (!crowdOff) updateCrowd(remoteAgents, _app && _app.player, (id, m) => !!m.link || Games.joined());
  placeLinkedFollowers(dt);
  Games.update(dt);
  SpiritRide.update(dt); // Linh Thú riders: after the booth games, whose riders win (mounts.js claimRiders)
   // Hộp quà: my own opening in the world, and the short version of others' near me
   // Linh Thú: summon / hatch ceremonies, the Ổ ấp's eggs and board
   // Người mới: the newcomer's egg and its false start
   // Chuỗi việc người mới: Vẹt Lắm Mồm, idle / lost lines
  if (!crowdOff) updateImpostors(dt); // far players of a crowd as pictures (game/crowd-impostor.js): after the riders and games moved them
  updateSfxText(); // comic words and reward pops follow their models (any game or event may show one)
  if (fxBusy()) updateFx(dt); // the shared toon hit / ring / puff effects and the pixel ones (game/fx.js, game/pixel-fx.js)
  CoinJuice.update(dt); // coins flying into the HUD counter (game/coin-juice.js)
   // Xa Xỉ unlock fireworks (game/flair/luxe-moments.js)
  if (comedyBusy()) updateComedy(dt); // comedy gags (game/comedy): after the remote smoothing, so their poses win
  if (!crowdOff) updateInst(dt); // the batched players of a crowd (game/crowd-instanced.js): after everything that poses or moves them

  // Server NPCs
  if (gameWorld) {
    for (const [serverId, npc] of npcIdMap) {
      if (!npc || !npc.g || !npc._serverTarget) continue;
      const t = npc._serverTarget;
      const k = 1 - Math.exp(-6 * dt);
      npc.g.position.x += (t.x - npc.g.position.x) * k;
      npc.g.position.z += (t.z - npc.g.position.z) * k;
      if (t.h !== undefined) {
        let dh = t.h - npc.heading;
        while (dh > Math.PI) dh -= Math.PI * 2;
        while (dh < -Math.PI) dh += Math.PI * 2;
        npc.heading += dh * k;
        npc.g.rotation.y = npc.heading;
      }
      npc.vel = t.vel || 0;
    }
  }


  // Input at ~20Hz while something changes: twice the server tick, so every tick has a fresh position
  if (!updateFrame._lastSend || now - updateFrame._lastSend > 50) {
    updateFrame._lastSend = now;
    sendLocalInput(now);
  }

  // A small correction slides out (onPosCorrect): the body is drawn off its real spot for this render only,
  // after the input went out, and put back right after the render, so nothing else ever sees the offset
  if (slide && _app && _app.player) {
    slide.t += dt;
    const o = slideOffset();
    if (!o.x && !o.z) slide = null;
    else {
      const p = _app.player.g.position;
      p.x += o.x; p.z += o.z;
      _getEngine().afterRender(() => { p.x -= o.x; p.z -= o.z; });
    }
  }
}

/** How far the body is drawn off its real spot now by the correction sliding out (eases to 0 in SLIDE_SEC). */
function slideOffset() {
  if (!slide) return { x: 0, z: 0 };
  const k = Math.max(0, 1 - slide.t / SLIDE_SEC), e = k * k;
  return { x: slide.x * e, z: slide.z * e };
}

/** Chơi on the menu: a signed-in player comes back to the place and spot they left (server room-manager.js). */
function joinRoom(name, characterId, group, roomId) {
  Network.joinRoom(name, characterId, group, roomId || undefined, roomId ? {} : { comeBack: true }); // roomId: a portal invite's room
}

/** "Đến chỗ bạn": leave this room and join the friend's, same name and character. */
function switchRoom(roomId) {
  if (!roomId || roomId === currentRoomId) return;
  TravelCover.start('room');
  const name = _app ? (_app.requestedName || _app.playerName) : '';
  const character = _app ? _app.character : undefined;
  Network.leaveRoom();
  cleanup();
  Network.joinRoom(name, character, undefined, roomId);
}


function leave() {
  Network.leaveRoom();
  cleanup();
}

function cleanup() {
  joinSeq++; // a world still being built is dropped
  SpiritRide.reset(); // first: it still sees every rider (and remembers mine for the next room)
  resetStrokes();
  resetWishes(); resetToss();
  slide = null;
  Village.leaveVillage(); // back to the menu from the village: no build toolbar, ghost or key handler left behind
  resetDuo();
  clearSfxText();
  CoinJuice.reset();  clearPixelFx();
  clearComedy();
         // Hộp quà, Quà hôm nay: nothing of it stays
  Games.reset();
  clearInvites();
  localLinkTarget = null;
  currentRoomId = null;
  for (const [id] of remoteAgents) removeRemotePlayer(id);
  remoteAgents.clear();
  playClock = makeClock();
  if (_app && _app.player) { clearCompanion(_app.player);  }
  clearFlair();
  gameWorld = null;
  localAgentId = null;
  enabled = false;
  Profile.set(null);
}

export const Multiplayer = {
  init,
  joinRoom,
  leave,
  updateFrame,
  /** Send the local player's state now (auto-walk in a hidden tab, where no frame runs). */
  sendInputNow: () => sendLocalInput(performance.now()),
  get enabled() { return enabled; },
  get remoteAgents() { return remoteAgents; },
  get localAgentId() { return localAgentId; },
  modelOf,
  switchRoom,
  /** Move into a world from anywhere (e.g. a friend's "Đi thăm"): `go()` sends the move (MSG.ZOO_ENTER_WORLD);
      the zoo's state is cleared when the server's answer arrives (onJoined). */
  toVillage(go) { go(); },
};
