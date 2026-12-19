/**
 * Network — Socket.IO client wrapper for multiplayer.
 * Manages connection, room join/leave, input sending, state receiving.
 */
import { unpackAgent, MSG } from '@shared/protocol';
import gameData from '@shared/game-data';
import { applyServerSchedule } from '@shared/schedule-profile';
import { Perf } from './ui/perf-stats.js';
import { WIRE, attachWire } from '@shared/wire';
import { devLog } from './dev-log.js';
import { probeSocket } from './net-probe.js';
import { syncServerClock } from './game/server-clock.js';
import { newDevice, deviceId, automated } from './game/newbie-device.js';
import { sessionId } from './session-id.js';
import { localizeServerText, lang } from './i18n.js';
import { Auth } from './auth.js';
import { Portal } from './portal/index.js';
import { createNetTrace } from './qa-trace.js';

// qa:smoke --trace only (a QA build whose page exposes __qaTraceSink): counts what arrives and who handles it. Any other build: null, the module is dropped.
const qaTrace = typeof __QA_TRACE__ !== 'undefined' && __QA_TRACE__ ? createNetTrace(window) : null; // (__QA_TRACE__: vite.config define, true only when VITE_QA=1)
let replaying = false;

let authSent = '';   // the device secret the current handshake carried ('' = none)
let reauthing = false; // closing on purpose to open again with a new secret: not a lost connection
let socket = null;

/** The page came back (visible / restored from the back-forward cache / network back): is the socket alive? */
function checkAlive() {
  if (!socket || serverClosed || !roomId || (typeof document !== 'undefined' && document.hidden)) return;
  probeSocket(socket, { event: 'net:ping', onClock: syncServerClock, onDead: () => devLog('[Network] No answer after the tab came back: reconnecting') });
}
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', checkAlive);
  window.addEventListener('pageshow', checkAlive);
  window.addEventListener('online', checkAlive);
}
let roomId = null;
let myAgentId = null;
let connected = false;
let serverClosed = false; // the server closed the connection (one device per account): no automatic reconnect
// This page's id, sent with every room:join: the server tells this very page coming back (its old connection may
// still look alive there) from another device of the same account (server one-session.js)
const TAB = sessionId;
/** The last room:join we sent, so a socket that reconnects can send it again. */
let lastJoin = null;
/** Set while a rejoin after a dropped connection is in flight: 'exact' (same room) → 'group' fallback. */
let rejoin = null;
/** Several server processes: the room:move being followed ({ w, join, ticket }), until the new connection is up. */
let moving = null;

const snapshotBuffer = [];
const MAX_SNAPSHOTS = 3;

const handlers = {
  onJoined: [],
  onSnapshot: [],
  onPlayerJoin: [],
  onPlayerLeave: [],
  onZooResult: [],
  onZooStampUsed: [],
  onWorldSocial: [], // zoo:social_info — hearts, guestbook, away card (game/world-social.js)
  onLadderInfo: [], // ladder:info — Hồ sơ loài: { type: 'mine', owned } (game/profile-state.js)
  onSpiritEvent: [], // spirit:event — Linh Thú: an egg falls, one hatches, rolls given (game/spirit-summon.js, game/spirit-nest.js)
  onSpiritNest: [],  // spirit:nest — the Ổ ấp of the world I am in (game/spirit-nest.js)
  onTravel: [],      // a trip into a world was asked (zoo:enter_world sent): the travel cover goes up (ui/travel-cover.js)
  onKick: [],
  onError: [],
  onDisconnect: [],
  onConnect: [],
  onReconnecting: [],
  onPosCorrect: [],
  onHunger: [],
  onCollectSpawn: [],
  onProfile: [],
  onReward: [],
  onGameResult: [],
  onPhotoAlbum: [],
  onGameState: [],
  onGameMsg: [],
  onAgentProps: [],
  onLeagueState: [],
  onLeaguePoints: [],
  onLeagueResult: [],
  onInteractInvite: [],
  onInteractStart: [],
  onInteractEnd: [],
  onFriendList: [],
  onFriendRequest: [],
  onReferralInfo: [],
  onReferralNews: [],
  onRaceState: [],
  onRaceStart: [],
  onRaceTick: [],
  onRaceStop: [],
  onRaceFinish: [],
  onRaceResult: [],
  onRaceSkill: [],
  onQuizQuestion: [],
  onFeedToss: [],
  onDuel: [], // duel — Đấu Linh Thú (game/duel)
  onHomeFriends: [], // home:friends — friends in the home game (game/home-friends)
  onHomeQuest: [], // home:quest — the home game's quests (game/homequest)
  onPlaza: [], // plaza — Sở Thú, the public zoo out of the home's gate (game/plaza)
  onCropState: [], // crop:state — the picked plants still growing back at one's own home (game/homestead/crops.js)
  onHomePen: [], // home:pen — Chuồng Linh Thú (game/linh-pen)
  onHomeTrophy: [], // home:trophy — the yard's trophies and the fence slippers (game/trophy)
  onMoment: [], // moment — a Sở Thú moment (game/moment)
  onResume: [], // resume — a held seat taken back after a reload / reconnect (server/src/seats.js; multiplayer.js → Games.resume)
  onWild: [], // wild — Thú Hoang at Sở Thú's stage (game/wild-beast)
  onKhia: [], // khia — Cà khịa at Sở Thú (game/ca-khia)
};


// A world being built over several frames (multiplayer.js onJoined): what the server says in the meantime waits
// here and is handled, in order, once the world stands (as it did when the build was one long task).
let holdDepth = 0;
const held = [];
const NOT_HELD = new Set(['onJoined', 'onConnect', 'onDisconnect', 'onReconnecting', 'onError']);
function hold() { holdDepth++; }
function release() {
  if (holdDepth > 0) holdDepth--;
  if (holdDepth) return;
  while (held.length && !holdDepth) { const [event, data] = held.shift(); replaying = true; try { _emit(event, data); } finally { replaying = false; } }
}

/**
 * 'onJoined' goes to its handlers in the order they were registered (multiplayer.js first: it builds the world, the rest
 * - the plug-ins - read it). A handler that answers a promise (the world is built over several frames) is waited for:
 * the handlers after it get the event once it settled, and the server's other messages wait with them (hold).
 * A promise that settles `false`: that join was overtaken (a newer one, a cleanup), the rest never hear of it.
 */
let joinGen = 0, joining = 0;
const afterJoin = [];
/**
 * Run `fn` once the join being handled has finished (every handler done, the world built): a handler that loads a
 * module and then acts on the new world uses it instead of `setTimeout(…, 0)`. No join under way: next task.
 */
function whenJoined(fn) { if (joining) afterJoin.push(fn); else setTimeout(fn, 0); }
function joinDone() {
  joining = 0;
  for (const fn of afterJoin.splice(0)) setTimeout(fn, 0); // (a task later, as the old setTimeout(…, 0) was)
}
function emitJoined(data) {
  const gen = ++joinGen, list = (handlers.onJoined || []).slice();
  let i = 0;
  hold(); joining = gen;
  const step = () => {
    try {
      while (i < list.length) {
        const r = list[i++](data);
        if (r && typeof r.then === 'function') {
          r.then(ok => { if (ok === false || gen !== joinGen) release(); else step(); }, err => { console.error(err); if (gen !== joinGen) release(); else step(); });
          return;
        }
      }
    } catch (err) { release(); throw err; }
    joinDone();
    release();
  };
  step();
}

function _emit(event, data) {
  if (holdDepth && !NOT_HELD.has(event)) { held.push([event, data]); return; }
  if (handlers[event]) {
    if (qaTrace) qaTrace.handled(event, handlers[event], replaying);
    for (const fn of handlers[event]) fn(data);
  }
}

function connect(serverUrl) {
  if (socket) socket.disconnect();
  // io is loaded from socket.io CDN or bundled
  const io = window.io;
  socket = io(serverUrl || Portal.serverUrl() || window.location.origin, { // the portal build is served from another origin than the game server
    transports: ['websocket', 'polling'],
    reconnection: true,
    // Never give up: a phone locked for minutes or a long server restart must come back by itself
    // (ui/net-status.js shows the wait and offers a reload)
    reconnectionAttempts: Infinity,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 4000,
    withCredentials: !Portal.active(), // portal build: token auth (auth.device), no cookies, so no credentialed CORS
    // This device's account (auth.js), read again at every (re)connect: no cookie needed inside an iframe
    auth: (cb) => { const device = Auth.deviceToken(); authSent = device || ''; cb(device ? { device } : {}); },
    // Snapshots as binary frames (shared/wire): smaller, and the server writes them without JSON or deflate
    query: { wire: String(WIRE) },
  });
  attachWire(socket.io); // a binary snapshot comes out as the usual 'snapshot' / 'full_snapshot' event
  // ?stats: every message handler timed under `net` (work between the frames), a slow one named
  if (Perf.enabled) { const on = socket.on.bind(socket); socket.on = (ev, fn) => on(ev, Perf.timed('net', ev, fn)); }

  // a server message with a `code` reads in this language wherever it ends up (see i18n.js localizeServerText)
  if (qaTrace) socket.onAny(ch => qaTrace.recv(ch));
  socket.prependAny((event, ...args) => { if (event !== 'snapshot' && event !== 'full_snapshot') for (const a of args) localizeServerText(a); });

  socket.on('connect', () => {
    // The device's secret changed while this handshake was on its way (a guest's account made during a slow connect):
    // this socket is still the guest's. Open it again with the secret, once the handshake is done (a reconnect in the
    // middle of one sends CONNECT twice and the server closes the socket)
    if ((Auth.deviceToken() || '') !== authSent) { reauthing = true; socket.disconnect(); socket.connect(); return; }
    reauthing = false;
    connected = true;
    devLog('[Network] Connected:', socket.id);
    // Arrived at the server process a room:move named: ask for the room there, carrying the ticket
    if (moving) {
      const m = moving;
      moving = null;
      socket.emit('room:join', { ...lastJoin, ...m.join, ticket: m.ticket, tab: TAB });
      return;
    }
    // Socket.IO reconnected with a new socket: the server only knows players who sent
    // room:join on *this* socket, so ask for the same room back (the agent is kept
    // for the reconnect grace, so it comes back where it was)
    if (roomId && lastJoin) {
      rejoin = 'exact';
      devLog('[Network] Rejoining room', roomId);
      _emit('onReconnecting');
      socket.emit('room:join', { ...lastJoin, roomId, resume: true }); // back by itself: gives way to another device in play
      return;
    }
    _emit('onConnect');
  });

  socket.io.on('reconnect_failed', () => {
    rejoin = null;
    _emit('onError', { code: 'net.failedReload' });
  });

  socket.on('disconnect', (reason) => {
    connected = false;
    // Closed by the server (the account started playing on another device): no automatic reconnect, reopen() does it
    serverClosed = reason === 'io server disconnect';
    devLog('[Network] Disconnected:', reason);
    if (!moving && !reauthing) _emit('onDisconnect', reason);
  });

  // Several server processes (server/src/cluster): the room asked for is held by another one. Reconnect
  // there (the gateway routes by `w`); the connect handler then sends the join again. A single-process
  // server never sends this.
  socket.on('room:move', (m) => {
    if (!m || !m.w) return;
    moving = m;
    socket.io.opts.query = { ...(socket.io.opts.query || {}), w: m.w };
    socket.disconnect();
    socket.connect();
  });

  // The server's clock of the timed events (shows, boss windows) replaces the bundled one: changing times is a server deploy only
  socket.on(MSG.SCHEDULE, (data) => { applyServerSchedule(gameData, data); });

  socket.on('room:joined', (data) => {
    rejoin = null;
    roomId = data.roomId;
    myAgentId = data.agentId;
    snapshotBuffer.length = 0;
    devLog('[Network] Joined room:', roomId, 'agentId:', myAgentId);
    emitJoined(data);
  });

  socket.on('snapshot', (snapshot) => {
    // Deltas come packed (shared/protocol packAgent); the rest of the client reads objects
    if (snapshot.d) { snapshot.agents = snapshot.d.map(unpackAgent); delete snapshot.d; }
    snapshotBuffer.push({ ...snapshot, receivedAt: performance.now() });
    if (snapshotBuffer.length > MAX_SNAPSHOTS) snapshotBuffer.shift();
    _emit('onSnapshot', snapshot);
  });

  socket.on('full_snapshot', (snapshot) => {
    snapshot.full = true; // every agent, in view or not (multiplayer.js applySnapshot)
    snapshotBuffer.length = 0;
    snapshotBuffer.push({ ...snapshot, receivedAt: performance.now() });
    _emit('onSnapshot', snapshot);
  });

  socket.on('player:join', (data) => {
    devLog('[Network] Player joined:', data.name);
    _emit('onPlayerJoin', data);
  });

  socket.on('player:leave', (data) => {
    devLog('[Network] Player left:', data.agentId);
    _emit('onPlayerLeave', data);
  });

  socket.on('player:reconnect', (data) => {
    devLog('[Network] Player reconnected:', data.id);
    _emit('onPlayerJoin', { ...data, reconnected: true });
  });

  socket.on('action:ack', (data) => {
    // Action acknowledged by server
  });

  socket.on('pos:correct', (data) => { _emit('onPosCorrect', data); });
  socket.on('player:hunger', (data) => { _emit('onHunger', data); });
  socket.on('collect:spawn', (data) => { _emit('onCollectSpawn', data); });
  socket.on('zoo:result',         (data) => { _emit('onZooResult', data); });
  socket.on('zoo:stamp_used',     (data) => { _emit('onZooStampUsed', data); });
  socket.on('profile:update', (data) => { _emit('onProfile', data); });
  socket.on('reward', (data) => { _emit('onReward', data); });
  socket.on('game:result', (data) => { _emit('onGameResult', data); });
  socket.on(MSG.PHOTO_ALBUM, (data) => { _emit('onPhotoAlbum', data); });
  // A booth game's room state (envelope { game, state }): handed to that game by the Game Registry
  socket.on('game:state', (data) => { _emit('onGameState', data); });
  socket.on('agent:props', (data) => { _emit('onAgentProps', data); });

  // Phase 2b events

  // Phase 3a
  socket.on('league:result', (data) => { _emit('onLeagueResult', data); });
  socket.on('interact:invite', (data) => { _emit('onInteractInvite', data); });
  socket.on('interact:start', (data) => { _emit('onInteractStart', data); });
  socket.on('interact:end', (data) => { _emit('onInteractEnd', data); });
  socket.on('friend:list', (data) => { _emit('onFriendList', data); });
  socket.on('referral:info', (data) => { _emit('onReferralInfo', data); }); // the invite screen (game/home-friends/invite-screen.js)

  // Phase 3b: hide and seek

  // Phase 3b: animal race
  socket.on('race:state', (data) => { _emit('onRaceState', data); });
  socket.on('race:start', (data) => { _emit('onRaceStart', data); });
  socket.on('race:tick', (data) => { _emit('onRaceTick', data); });
  socket.on('race:stop', (data) => { _emit('onRaceStop', data); });
  socket.on('race:finish', (data) => { _emit('onRaceFinish', data); });
  socket.on('race:result', (data) => { _emit('onRaceResult', data); });
  socket.on('race:skill', (data) => { _emit('onRaceSkill', data); });

  // Booth games (server/src/games emitGame): a game's event { game, type, payload } (its state comes as game:state)
  socket.on('game', (data) => { _emit('onGameMsg', data); });

  // Animal quiz (only the asker gets it)

  socket.on('feed:toss', (data) => { _emit('onFeedToss', data); }); // Ném đồ ăn seen (game/feed-toss.js)
  socket.on('home:quest', (data) => { _emit('onHomeQuest', data); }); // the home game's quests (game/homequest)
  socket.on('duel', (data) => { _emit('onDuel', data); }); // Đấu Linh Thú (game/duel)
  socket.on('home:friends', (data) => { _emit('onHomeFriends', data); }); // friends in the home game (game/home-friends)
  socket.on('plaza', (data) => { _emit('onPlaza', data); }); // Sở Thú (game/plaza)
  socket.on('crop:state', (data) => { _emit('onCropState', data); }); // the garden's regrowth (game/homestead/crops.js)
  socket.on('home:pen', (data) => { _emit('onHomePen', data); }); // Chuồng Linh Thú (game/linh-pen)
  socket.on('home:trophy', (data) => { _emit('onHomeTrophy', data); }); // the yard's trophies (game/trophy)
  socket.on('moment', (data) => { _emit('onMoment', data); }); // Sở Thú moments (game/moment)
  socket.on('wild', (data) => { _emit('onWild', data); }); // Thú Hoang (game/wild-beast)
  socket.on('khia', (data) => { _emit('onKhia', data); }); // Cà khịa (game/ca-khia)
  socket.on('resume', (data) => { _emit('onResume', data); }); // (held while the world is built, like every message: not in NOT_HELD)

  socket.on('kick', (data) => {
    console.warn('[Network] Kicked:', data.reason);
    // Out of the room for good: the next connect is a fresh press of Chơi, not a rejoin of this room
    roomId = null; lastJoin = null; rejoin = null;
    _emit('onKick', data);
  });

  socket.on('room:error', (data) => {
    console.error('[Network] Room error:', data.reason);
    // The exact room closed while we were away (an overflow room that emptied): any room of the group
    if (rejoin === 'exact' && lastJoin) {
      rejoin = 'group';
      socket.emit('room:join', { ...lastJoin, roomId: undefined, resume: true });
      return;
    }
    rejoin = null;
    _emit('onError', data);
  });

  socket.on('room:full', (data) => {
    _emit('onError', { code: 'server.roomFull', ...data });
  });
}

/** @param {string} [group] room group key @param {string} [roomIdToJoin] an exact room (a friend's) */
/** @param {{ comeBack?: boolean }} [opts] comeBack: the menu's Chơi (back to where the account left off), not a trip in the game */
function joinRoom(name, characterId, group, roomIdToJoin, opts = {}) {
  if (!socket || !connected) {
    console.warn('[Network] Not connected');
    return;
  }
  lastJoin = { name, characterId, group: group || undefined, roomId: roomIdToJoin || undefined, tab: TAB, newbie: newDevice() || undefined, device: deviceId(), webdriver: automated() || undefined, lang: lang() };
  rejoin = null;
  socket.emit('room:join', opts.comeBack ? { ...lastJoin, comeBack: true } : lastJoin);
}

function leaveRoom() {
  if (!socket) return;
  socket.emit('room:leave');
  lastJoin = null;
  rejoin = null;
  roomId = null;
  myAgentId = null;
  snapshotBuffer.length = 0;
}

function sendState(msg) {
  if (!socket || !connected || !roomId) return;
  socket.volatile.emit('input', msg);
}


/** Send a game action to the room the player is in. */
function send(event, data) {
  if (!socket || !connected || !roomId) return;
  if (event === 'zoo:enter_world') _emit('onTravel', data);
  socket.emit(event, data);
}

function on(event, handler) {
  if (event in handlers) { handlers[event].push(handler); if (qaTrace) qaTrace.reg(event, handler); }
}


/**
 * Connect again when the socket is down: the server closed it (Chơi pressed on the device the account
 * left) or retries stopped. Safe while Socket.IO is still retrying: connect() then leaves it alone.
 */
function reopen() {
  // socket.active = connecting or retrying: a second connect() now would send CONNECT twice on the open transport
  // (the server closes the socket for it: the slow-network first join never got in)
  if (!socket || connected || socket.active) return false;
  serverClosed = false;
  socket.connect();
  return true;
}

/**
 * The device account was just made (auth.js ensureDevice) while the socket was open as a guest: connect again so the
 * handshake carries it. Only between rooms (the menu). onConnect follows as on any first connect.
 */
function reauth() {
  if (!socket || roomId) return false;
  // still connecting: the connect handler sees the secret changed and opens it again itself (never mid-handshake)
  if (!socket.connected) return true;
  socket.disconnect();
  socket.connect();
  return true;
}

function disconnect() {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
  connected = false;
  lastJoin = null;
  rejoin = null;
  roomId = null;
  myAgentId = null;
}

export const Network = {
  connect,
  hold,
  whenJoined,
  release,
  reopen,
  reauth,
  joinRoom,
  leaveRoom,
  sendState,
  send,
  disconnect,
  on,
  get connected() { return connected; },
  get roomId() { return roomId; },
  get myAgentId() { return myAgentId; },
  get snapshotBuffer() { return snapshotBuffer; },
};
