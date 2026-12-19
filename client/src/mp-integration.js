/**
 * Multiplayer Integration — hooks after main game modules loaded.
 * Wires online button, room list, badge, and frame-loop hook.
 */
import { Network } from './network.js';
import { devLog } from './dev-log.js';
import { Multiplayer } from './multiplayer.js';
import { Auth } from './auth.js';
import { Portal } from './portal/index.js';
import { onSessionSlow, firstLoadRetry, startRoute, troubleRoute, retryMessageKey } from './instant-play.js';
import { showPortalRetry } from './ui/portal-retry.js';
import { PortalRooms } from './game/portal-rooms.js';
import { app } from './game/player.js';
import * as Hooks from './game/feature-hooks.js';
import { getEngine } from './game/state.js';
import { UI } from './ui/hud.js';
import { roomsData, onlineText } from './ui/room-list.js';
import { pixelIcon } from './ui/icons.js';
import { createStartCard } from './ui/startcard-glue.js';
import gameData from '@shared/game-data';
import { PLAYER_NAME_MAX } from '@shared/config';
import { takeLinkCode, keepCode, forgetCode, cleanCode, validCode } from './game/invite-link.js';
import { t, textOf } from './i18n.js';

export function initMultiplayer() {
  Multiplayer.init();

  const $ = id => document.getElementById(id);
  const setup = $('setup');
  // The start card (ui/startcard-glue.js draws it through the pure view): every callback is the handler the old button had.
  // The wrappers are read when a button is pressed, after everything below is defined.
  const card = createStartCard({
    parent: setup,
    play: () => onPlay(),
    openLogin: () => openAuth('login'),
    openRegister: () => openAuth('register'),
    google: () => onGoogle(),
    logout: () => onLogout(),
    name: (value) => onNameTyped(value),
    dice: () => onDice(),
    joinRoom: (id) => requestJoin(id),
  });

  // ── Name and character ──────────────────────────────────────
  let account = null;      // user from /auth/me (signed in, or this device's account: `device`), null for guests
  let nameTouched = false; // the player typed or rolled a name on this page: never replace it
  let checkTimer = 0;      // debounce for the "is this name free" check
  let checkSeq = 0;        // drops answers to older checks

  const GUEST_NAME_KEY = 'voxelZoo.playerName';
  const GUEST_CHAR_KEY = 'voxelZoo.character'; // the guest's last character; the first visit rolls one (instant play)
  const NAME_MAX = PLAYER_NAME_MAX;
  let typed = ''; // what the name box holds (the card's box reports every keystroke; the dice and an account's name write it)
  const cleanTyped = () => typed.replace(/[\u0000-\u001f<>[\]]/g, '').replace(/\s+/g, ' ').trim();
  function savedGuestName() {
    try { return localStorage.getItem(GUEST_NAME_KEY) || ''; } catch { return ''; }
  }

  let linkCodeSeen = false;
  let guestCharacterSet = false; // the last (or the starting) character is picked once; later picks are the player's
  // Everyone starts as the first character of game-data (Nana); another one is worn from the wardrobe
  const startCharacter = () => gameData.characters[0];
  app.character = startCharacter(); // (an account that still has to fix its character, with no card to pick on, fixes this one)

  // The account's name was longer than the box and got cut: say so under every hint until the player edits it
  let cutNote = '';
  let hintText = '', hintOk = false; // the line under the name box (what the check or the limit says)
  function hint(text, kind = '') {
    hintText = text;
    hintOk = kind === 'ok';
    paint();
  }
  function shakeName(text) {
    hint(text);
    card.shake();
  }

  /** Signed in (Google / username), not just this device's account (auth.js ensureDevice). */
  const signedIn = () => !!account && !account.device;
  /** What an account still has to fix before it can play. A device account picks like a guest: the server fixes
   *  the typed name (numbered when taken) and the character on its first join. */
  const needsName = () => signedIn() && !account.nickname;
  const needsCharacter = () => signedIn() && !account.character;
  const needsLock = () => needsName() || needsCharacter();

  /** The menu card follows the account: guest, account with something left to fix, ready account. */
  function renderIdentity() {
    const hasName = !!(account && account.nickname);
    const hasCharacter = !!(account && account.character);
    if (hasName) typed = account.nickname;
    UI.pickCharacter(hasCharacter ? account.character : app.character);
    hintText = ''; hintOk = false;
    if (needsName() && cleanTyped()) scheduleCheck();
    paint();
  }

  /** Account without a name: tell them early whether the typed name is free. */
  function scheduleCheck() {
    clearTimeout(checkTimer);
    const seq = ++checkSeq;
    checkTimer = setTimeout(async () => {
      const name = cleanTyped();
      // Something typed, all of it left out (brackets, < >): say that, not "type a name" over a box with text in it
      if (!name) { hint(typed.trim() ? t('menu.nameBad') : t('menu.nameEnter')); return; }
      try {
        const res = await fetch('/auth/name/check?name=' + encodeURIComponent(name), { credentials: 'same-origin' });
        const data = await res.json();
        if (seq !== checkSeq || !needsName()) return;
        hint(data.ok ? t('menu.nameOk', { name: data.name }) : textOf(data), data.ok ? 'ok' : '');
      } catch { /* offline: the claim itself will tell */ }
    }, 350);
  }

  function onNameEdited() {
    nameTouched = true;
    cutNote = '';
    checkSeq++; // an answer about the old text must not show under the new one
    // At the box's limit the next letters are dropped: say so instead of cutting the name in silence
    hint(NAME_MAX && typed.length >= NAME_MAX ? t('menu.nameMax', { max: NAME_MAX }) : '');
    if (needsName()) scheduleCheck();
  }
  const onNameTyped = (value) => { typed = value; onNameEdited(); };
  const onDice = () => { typed = UI.randomName(); onNameEdited(); };

  // ── Play button ─────────────────────────────────────────────
  let server = 'loading'; // does /api/rooms answer: 'loading' | 'up' | 'down'
  let joining = false;    // a join is on its way: no second one
  let joinTimer = 0;
  let statusHeld = false; // the line under the button tells an error: the player count waits
  let roomKey;            // the one public world, when there is just one
  let firstTries = 0;     // failed first requests (portal build retries them with a backoff)
  let missed = 0;         // failed polls in a row: one lost request is not "server down"

  let statusText = t('menu.opening'); // the line under the button (menu.opening until the gate answers)
  function setStatus(text, held = false) {
    statusHeld = held;
    statusText = text;
    paint();
  }

  // The play button's icons are the game's pixel icons, one node each (the card keeps the node it was given)
  const playIcons = {};
  const playIcon = (key) => playIcons[key] || (playIcons[key] = pixelIcon(key));
  // The avatar of a signed-in account (a picture of the account's own), one node per address
  let faceUrl = '', faceNode = null;
  const faceOf = (url) => {
    if (!url) return null;
    if (url !== faceUrl) {
      faceUrl = url;
      faceNode = document.createElement('img');
      faceNode.alt = '';
      faceNode.width = 28; faceNode.height = 28;
      faceNode.src = url;
    }
    return faceNode;
  };
  let rooms = []; // the public worlds, when there is more than one (ui/room-list.js roomsData)

  /** The whole card as the view wants it, from the state kept here (words already translated). */
  function cardData() {
    const down = server === 'down';
    const lock = needsLock();
    const signed = signedIn();
    const state = joining ? 'joining' : down ? 'retry' : server === 'loading' ? 'disabled' : 'ready';
    const [icon, label] = down ? ['⏳', t('menu.retry')]
      : joining ? ['paw', t('menu.joining')]
      : lock ? ['🔒', t('menu.lockAndPlay')]
      : ['paw', t('menu.play')];
    let lockText = '';
    if (lock && !down && !joining) {
      const what = [needsName() && t('menu.lockName'), needsCharacter() && t('menu.lockCharacter')].filter(Boolean).join(t('menu.lockJoin'));
      lockText = t('menu.lockOnce', { what });
    }
    return {
      play: { label, state, icon: playIcon(icon) },
      status: { text: statusText, kind: statusHeld ? 'error' : 'normal' },
      // Several worlds to pick from: their rows are the way in, the button only retries and locks
      rooms: down || lock ? [] : rooms,
      lock: lockText,
      nameField: account && account.nickname ? null : {
        prefix: signed ? '' : t('menu.guestPrefix'),
        value: typed,
        maxLength: NAME_MAX, // shared/config (game-data limits)
        hint: { text: [hintText, cutNote].filter(Boolean).join(' · '), kind: hintOk ? 'ok' : 'error' },
        diceTitle: t('menu.randomName'),
      },
      account: signed ? 'signed' : 'guest',
      accountName: signed ? (account.displayName || account.email || '') : '',
      accountAvatar: signed ? faceOf(account.avatarUrl) : null,
      // A device account keeps its progress here already: the sign-in offer says what it adds (other devices)
      guestHint: signed ? '' : t(account && account.device ? 'menu.deviceHint' : 'menu.guestHint'),
      aboutLink: { label: t('menu.about'), href: t('menu.aboutHref') },
    };
  }
  /** Draw the card from the state (the view writes only what changed). */
  function paint() { card.update(cardData()); }

  function setJoining(on) {
    joining = on;
    clearTimeout(joinTimer);
    if (on) {
      joinTimer = setTimeout(() => {
        pendingJoin = null;
        setStatus(t('menu.waitLong'), true);
        setJoining(false);
      }, 12000);
    }
    paint();
  }

  async function post(url, body) {
    const res = await fetch(url, {
      method: 'POST', credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    return { status: res.status, data: await res.json() };
  }

  /** Fix the account's name, then its character. Returns true when both are fixed. */
  async function lockIdentity() {
    try {
      if (needsName()) {
        const { status, data } = await post('/auth/name', { name: cleanTyped() });
        // 409 with the code nameLocked: already named in another tab
        if (data.ok || (data.name && status === 409 && data.code === 'server.nameLocked')) account.nickname = data.name;
        else { shakeName(textOf(data) || t('menu.lockNameFail')); return false; }
      }
      if (needsCharacter()) {
        const { data } = await post('/auth/character', { characterId: app.character });
        if (data.character) account.character = data.character; // fixed now, or already in another tab
        else { renderIdentity(); setStatus(textOf(data) || t('menu.lockCharFail'), true); return false; }
      }
      renderIdentity();
      return true;
    } catch {
      renderIdentity();
      setStatus(t('menu.noServer'), true);
      return false;
    }
  }

  let pendingJoin = null; // retried once the socket connects
  Network.on('onConnect', () => {
    if (!pendingJoin) return;
    const join = pendingJoin;
    pendingJoin = null;
    join();
  });
  Network.on('onJoined', () => {
    setStatus('');
    setJoining(false);
    // A device account's first join fixed its name and character: the menu shows them when the player comes back
    if (account && account.device && !account.nickname) Auth.checkSession().then(u => { if (u) showAuthState(u); });
  });
  // The account started playing on another device: this one is back at the menu (multiplayer.js), the card says why
  Network.on('onKick', (data) => {
    if (data && data.replaced) { setStatus(t('menu.replaced', { reason: textOf(data) }), true); setJoining(false); }
  });
  Network.on('onError', (data) => {
    setStatus(t('menu.error', { reason: textOf(data) || t('menu.errorNoConnect') }), true);
    setJoining(false);
    // The server refused the account name (taken meanwhile, or named elsewhere): reload it
    if (data.name) Auth.checkSession().then(user => { showAuthState(user); if (needsName()) shakeName(textOf(data)); });
  });

  /** @param {string} [group] room group key; omitted = let the server pick */
  async function requestJoin(group) {
    if (joining) return;
    const cleaned = cleanTyped();
    if (!(account && account.nickname) && !cleaned) { shakeName(typed.trim() ? t('menu.nameBad') : t('menu.nameFirst')); return; }

    // An account fixes its name and character for good (the note under the button says so): one press locks it
    if (needsLock() && !Portal.active()) { // the portal build has no card to confirm on: it locks at once (below)
      if (needsName() && [...cleaned].length < 2) { shakeName(t('menu.nameMin')); return; }
      setJoining(true);
      const locked = await lockIdentity();
      if (!locked || !joining) { setJoining(false); return; }
    }

    if (needsLock()) { // portal only (see above)
      setJoining(true);
      if (!(await lockIdentity()) || !joining) { setJoining(false); return; }
    }
    const name = account && account.nickname ? account.nickname : cleaned;
    if (!signedIn()) {
      try { localStorage.setItem(GUEST_NAME_KEY, name); localStorage.setItem(GUEST_CHAR_KEY, app.character || ''); } catch { /* private mode */ }
    }
    // A guest's first Chơi on this device makes its device account, so a reload keeps the progress (too many from
    // this address, or the server busy: a plain guest as before). The open socket reconnects to carry it.
    let madeDevice = false;
    if (!account) {
      setJoining(true);
      madeDevice = await Auth.ensureDevice();
      if (madeDevice) account = Auth.getUser();
      if (!joining) return;
    }
    // What the player typed; the server answers with the shown name ("[Khách] Nam 2")
    app.playerName = name;
    app.requestedName = name;
    const join = () => {
      setStatus(t('menu.entering'));
      PortalRooms.plan(); // portal build: an invite's place / instant multiplayer decides the first join (once)
      Multiplayer.joinRoom(name, app.character || 'hero', group, PortalRooms.takeStartRoom());
    };
    setJoining(true);
    if ((madeDevice || Auth.takePortalSwitch()) && Network.reauth()) { setStatus(t('menu.connecting')); pendingJoin = join; return; }
    if (Network.connected) { join(); return; }
    setStatus(t('menu.connecting'));
    pendingJoin = join;
    Network.reopen(); // the server closed this device's connection (the account played elsewhere): open it again
  }
  /** Chơi ngay (and "Thử lại" when the gate is down, which asks for the rooms again). */
  function onPlay() {
    if (server !== 'down') { requestJoin(roomKey); return; }
    server = 'loading';
    setStatus(t('menu.opening'));
    fetchRooms();
  }

  // ── Room list ───────────────────────────────────────────────
  async function fetchRooms() {
    try {
      const res = await fetch('/api/rooms', AbortSignal.timeout ? { signal: AbortSignal.timeout(8000) } : {});
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const groups = await res.json();
      const wasDown = server === 'down';
      missed = 0;
      server = 'up';
      roomKey = groups.length === 1 ? groups[0].key : undefined;
      rooms = roomsData(groups);
      if (!joining && (wasDown || !statusHeld)) setStatus(onlineText(groups));
    } catch {
      const wait = server === 'loading' ? firstLoadRetry(Portal.active(), firstTries++) : null;
      if (wait !== null) { setTimeout(fetchRooms, wait); return; } // portal first load: a hiccup is not "server down"
      missed++;
      if (server !== 'up' || missed >= 2) {
        server = 'down';
        if (!joining) setStatus(t('menu.gateDown'), true);
      }
    }
    paint();
  }
  fetchRooms();

  // ── Account ─────────────────────────────────────────────────
  /** The account's own name is only a suggestion: when it is not a valid, free character name, the dice's name takes its place. */
  async function suggestIfUnfit(user) {
    try {
      const res = await fetch('/auth/name/check?name=' + encodeURIComponent(cleanTyped()), { credentials: 'same-origin' });
      const data = await res.json();
      if (data.ok || nameTouched || account !== user || !needsName()) return;
      typed = UI.randomName();
      cutNote = '';
      paint();
      scheduleCheck();
    } catch { /* offline: the claim itself will tell */ }
  }
  function showAuthState(user) {
    account = user || null;
    if (signedIn()) {
      // Start from the account's own name; the player can change it before fixing it
      if (!user.nickname && !nameTouched) {
        const full = (user.displayName || '').replace(/[[\]<>]/g, '');
        typed = full.slice(0, NAME_MAX);
        cutNote = full.length > NAME_MAX ? t('menu.nameCut', { max: NAME_MAX }) : '';
        suggestIfUnfit(user);
      }
    } else {
      // A guest gets the last guest name back, or a random one, so Chơi ngay always works.
      // Never the account's name.
      if (!nameTouched) typed = savedGuestName().slice(0, NAME_MAX) || UI.randomName();
      if (!guestCharacterSet) { guestCharacterSet = true; UI.pickCharacter(startCharacter()); }
      if (!user) { app.playerName = ''; app.requestedName = ''; } // a device account may be refreshed while in game
    }
    renderIdentity();
  }

  // A rename / character card was used in game: the main screen shows the new name and character
  window.addEventListener('zoo:identity', (e) => {
    if (!account) return;
    if (e.detail.name) account.nickname = e.detail.name;
    if (e.detail.character) account.character = e.detail.character;
    renderIdentity();
  });

  // Back from the Google page: what was typed there as a guest
  try {
    const guestName = sessionStorage.getItem('zoo_guest_name');
    if (guestName) { typed = guestName; nameTouched = true; }
    sessionStorage.removeItem('zoo_guest_name');
    sessionStorage.removeItem('zoo_guest_character');
  } catch { /* ignore */ }

  // Check session on load. The card stays hidden until then, so a logged-in player does not see
  // the name and character pickers flash before their own card (a stuck request gives up after 3 s)
  const portal = Portal.active();
  /** The start screen is up: `?menu` has done its job, so it leaves the address (a reload or a saved link plays on); other params stay. */
  const dropMenuParam = () => {
    try {
      const u = new URL(location.href);
      if (!u.searchParams.has('menu')) return;
      u.searchParams.delete('menu');
      history.replaceState(history.state, '', u.pathname + u.search + u.hash);
    } catch { /* an address that cannot be rewritten stays as it is */ }
  };
  // The ONLY place the card is shown: never on the portal. The page's loading strip (auth-pending on #setup) goes once the card
  // has its look, so there is never a gap or a bare card between the two.
  const revealMenu = () => {
    if (portal) return;
    card.reveal().then(() => setup.classList.remove('auth-pending'));
    dropMenuParam();
  };
  /** Trouble before or while joining: the menu comes back with its message, on the portal a retry overlay (no menu there). */
  function trouble(kind, data) {
    if (troubleRoute(portal) === 'menu') { revealMenu(); return; }
    const reason = (data && textOf(data)) || t('menu.errorNoConnect');
    showPortalRetry(t(retryMessageKey(kind), { reason }), retryPortal);
  }
  /** The overlay's Retry: ask the rooms again and go. */
  function retryPortal() {
    pendingJoin = null; setJoining(false);
    server = 'loading'; missed = 0; firstTries = 0;
    autoPlayDone = false;
    fetchRooms();
    autoPlayWhenReady();
  }
  // A slow check (a slow machine in the portal's frame) never stops instant play: the portal build goes in as a guest
  // and the account links when the check ends (below). Elsewhere the menu shows, as a cookie account may be waiting.
  let sessionSlow = false;
  const revealTimer = setTimeout(() => {
    sessionSlow = true;
    showAuthState(null);
    if (onSessionSlow(portal) === 'guest-join') { autoPlayWhenReady(); return; }
    autoPlayDone = true; revealMenu();
  }, 3000);

  // ── Instant play ─────────────────────────────────────────────
  // The first page load walks straight into the zoo: a guest with the last (or a rolled) name and character,
  // an account that already has both. No tap is needed (sound and fullscreen wake on the first touch in game).
  // The menu stays for what needs the player: an account still fixing its name/character, an invite link
  // (?r=), ?menu, a closed gate; and it is where "Về menu" goes back to.
  let autoPlayDone = false;
  let trying = false, joinGuard = 0, watching = false; // the first join is on its way (its failure shows the menu / retry overlay)
  const wantsMenu = () => /[?&]menu\b/.test(location.search) || linkCodeSeen;
  function autoPlay() {
    if (autoPlayDone) return;
    autoPlayDone = true;
    // A resident of the live channel (game/live-view) goes straight in: no start card; with no character fixed yet she is Nana
    const resident = !!Hooks.call('live.resident', false);
    if (resident && account && !account.character) app.character = startCharacter();
    const route = startRoute({ portal, wantsMenu: wantsMenu(), needsLock: needsLock() && !resident, serverDown: server === 'down', firstVisit: !account && !Auth.deviceToken() });
    if (route !== 'join') { if (portal) trouble('down'); else revealMenu(); return; }
    // A join that fails (or hangs) brings the menu back with its message (the portal: the retry overlay)
    clearTimeout(joinGuard);
    trying = true;
    joinGuard = setTimeout(() => { if (trying) trouble('slow'); }, 15000);
    if (!watching) {
      watching = true;
      Network.on('onJoined', () => { trying = false; clearTimeout(joinGuard); });
      Network.on('onError', (data) => { if (portal && !trying) return; trying = false; clearTimeout(joinGuard); trouble('error', data); });
      Network.on('onKick', (data) => { trying = false; clearTimeout(joinGuard); trouble(data && data.replaced ? 'replaced' : 'kicked', data); });
    }
    requestJoin(roomKey);
  }
  /** Rooms known (or the gate known closed), then go. */
  function autoPlayWhenReady() {
    if (autoPlayDone) return;
    if (server === 'loading') { setTimeout(autoPlayWhenReady, 150); return; }
    autoPlay();
  }
  Auth.watchPortal(); // CrazyGames build: a login / logout in the portal while playing relinks and reloads
  Auth.checkSession().then(user => {
    // The wait ran out first: the guest is playing (or the menu shows). A portal account that linked meanwhile waits: its secret
    // is kept and the portalSwitched flag stays, so the next join from the menu re-auths the socket onto it (no reload here)
    if (sessionSlow) return;
    if (autoPlayDone) return;
    clearTimeout(revealTimer); showAuthState(user);
    // Signed in to an account that already played: the progress made here without signing in waits on this device
    if (Auth.takeDeviceNote()) UI.toast(t('menu.deviceKept'), 6000);
    autoPlayWhenReady();
  });
  // Back from a Google login that did not finish (cancel returns silently)
  const loginNote = Auth.takeLoginNote();
  if (loginNote) UI.toast(loginNote, 4000);

  // ── Login / register dialog ─────────────────────────────────
  // Two Google buttons: the one on the start card (view callback `google`) and the full one in the dialog
  // a code typed in the register form goes along the Google page and back (kept on the device)
  const onGoogle = () => { const ic = cleanCode($('laInvite').value); if (validCode(ic)) keepCode(ic); Auth.loginGoogle(typed.trim()); };
  $('btnGoogleLogin').addEventListener('click', onGoogle);

  // Local login/register for kids: one form in two modes. "Tạo tài khoản" adds a proof against bots:
  // Cloudflare Turnstile when the server has its keys (usually nothing to do, at most one tick), else a
  // small sum; both ask only for the login name and the password.
  const dialog = $('localAuth');
  const laUser = $('laUser'), laPass = $('laPass'), laPass2 = $('laPass2'), laCaptchaIn = $('laCaptcha');
  const laMsg = $('laMsg');
  const btnShowPass = $('btnShowPass');
  let captchaId = null;
  let authMode = 'login';
  // Which proof the server wants: null until asked, then 'sum' or 'turnstile'
  let proofKind = null, turnstileToken = '', tsWidget = null, tsScript = null;
  const setMsg = (text, ok) => { laMsg.textContent = text || ''; laMsg.classList.toggle('ok', !!ok); };
  function showProofRow() {
    const register = authMode === 'register';
    $('laCaptchaRow').hidden = !register || proofKind !== 'sum';
    $('laHumanRow').hidden = !register || proofKind !== 'turnstile';
  }
  function loadTurnstileScript() {
    if (!tsScript) tsScript = new Promise((resolve, reject) => {
      const el = document.createElement('script');
      el.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      el.async = true;
      el.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new Error('no turnstile')));
      el.onerror = () => { tsScript = null; el.remove(); reject(new Error('turnstile script')); };
      document.head.append(el);
    });
    return tsScript;
  }
  async function showTurnstile(sitekey) {
    turnstileToken = '';
    try {
      const ts = await loadTurnstileScript();
      if (tsWidget != null) { ts.reset(tsWidget); return; }
      tsWidget = ts.render($('laTurnstile'), {
        sitekey, theme: 'light', size: 'flexible',
        callback: t => { turnstileToken = t; },
        'expired-callback': () => { turnstileToken = ''; },
        'error-callback': () => { turnstileToken = ''; setMsg(t('auth.widgetError'), false); },
      });
    } catch (e) {
      setMsg(t('auth.widgetLoadFail'), false);
    }
  }
  async function loadCaptcha() {
    const c = await Auth.fetchCaptcha();
    proofKind = c && c.turnstile ? 'turnstile' : 'sum';
    showProofRow();
    if (proofKind === 'turnstile') { captchaId = null; showTurnstile(c.turnstile); return; }
    captchaId = c && c.id || null;
    $('laCaptchaQ').textContent = c ? c.question : '…';
    laCaptchaIn.value = '';
  }
  function showPassword(on) {
    laPass.type = laPass2.type = on ? 'text' : 'password';
    btnShowPass.textContent = on ? t('auth.hide') : t('auth.show');
    btnShowPass.setAttribute('aria-pressed', String(on));
  }
  btnShowPass.addEventListener('click', () => showPassword(laPass.type === 'password'));
  function setAuthMode(mode) {
    authMode = mode;
    const register = mode === 'register';
    const label = register ? t('menu.register') : t('menu.login');
    $('laTitle').textContent = label;
    $('btnLocalAuth').textContent = label;
    $('btnAuthSwitch').textContent = register ? t('auth.toLogin') : t('auth.toRegister');
    dialog.classList.toggle('register', register);
    dialog.querySelectorAll('[data-register]').forEach(n => { n.hidden = !register; });
    showProofRow();
    laPass2.value = '';
    laPass.autocomplete = register ? 'new-password' : 'current-password';
    showPassword(false);
    setMsg('');
    if (register) {
      loadCaptcha();
    }
  }
  // Older Safari (before 15.4, old iPads) has no <dialog> API: show it as a plain open box there
  const openDialog = () => { if (typeof dialog.showModal === 'function') dialog.showModal(); else dialog.setAttribute('open', ''); };
  const closeDialog = () => { if (typeof dialog.close === 'function') dialog.close(); else dialog.removeAttribute('open'); };
  // A modal <dialog>: the browser keeps the focus inside, closes it on Esc and gives the focus back
  // ── Invite link (?r=CODE): kept on the device until an account takes it (game/invite-link.js) ──
  const laInvite = $('laInvite');
  laInvite.maxLength = gameData.referral.codeLength;
  laInvite.addEventListener('input', () => { laInvite.value = cleanCode(laInvite.value); });
  const linkCode = takeLinkCode();
  linkCodeSeen = !!linkCode;
  // (The invite note and "Có mã mời?" are off in this game, as before: the code is only kept and put in the register form; the
  // view can draw both when `invite`, `inviteRegister`, `inviteTry` and `haveCode` are given to it.)
  if (linkCode) {
    laInvite.value = linkCode;
    fetch(`/api/invite/${linkCode}`).then(r => (r.ok ? r.json() : null)).then((inv) => {
      if (!inv) { forgetCode(); laInvite.value = ''; }
    }).catch(() => { /* offline: the code is still kept */ });
  }

  function openAuth(mode) {
    setAuthMode(mode);
    if (!dialog.open) openDialog();
    laUser.focus({ preventScroll: true });
  }
  let authBusy = false;
  async function doAuth() {
    if (authBusy) return;
    const u = laUser.value.trim();
    const p = laPass.value;
    // A typo in a password nobody can see would lock the child out of the new account
    // Checked here too, before anything is sent: says what is wrong, spends no try of the 3-second limit
    if (authMode === 'register' && !/^[a-zA-Z0-9_]{3,16}$/.test(u)) {
      setMsg(t(/\s/.test(u) ? 'auth.userSpace' : /[^\x00-\x7F]/.test(u) ? 'auth.userAscii' : 'auth.userRule'), false);
      laUser.focus({ preventScroll: true });
      return;
    }
    if (authMode === 'register' && laPass2.value !== p) {
      setMsg(t('auth.passMismatch'), false);
      laPass2.focus({ preventScroll: true });
      return;
    }
    if (authMode === 'register' && proofKind === 'turnstile' && !turnstileToken) {
      setMsg(t('auth.waitTick'), false);
      return;
    }
    authBusy = true;
    setMsg(t('auth.working'), true);
    try {
      const proof = proofKind === 'turnstile' ? { turnstileToken } : { captchaId, captchaAnswer: laCaptchaIn.value };
      const r = authMode === 'register'
        ? await Auth.registerLocal(u, p, proof)
        : await Auth.loginLocal(u, p);
      // a code typed here waits on the device like a link's, and the new account takes it in its first room
      if (r.ok) { const ic = cleanCode(laInvite.value); if (authMode === 'register' && validCode(ic)) keepCode(ic); setMsg(t('auth.success'), true); location.reload(); }
      // A new sum only when the sum itself was wrong (the one-use proof is spent): a typo elsewhere keeps it and its answer
      else { setMsg(r.error, false); if (authMode === 'register' && (r.captchaFailed || proofKind === 'turnstile')) loadCaptcha(); }
    } finally { authBusy = false; }
  }
  $('btnCloseAuth').addEventListener('click', () => closeDialog());
  // A press on the dialog element itself is on its padding or the backdrop; outside its box = the backdrop
  dialog.addEventListener('pointerdown', e => {
    if (e.target !== dialog) return;
    const r = dialog.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) closeDialog();
  });
  $('btnAuthSwitch').addEventListener('click', () => setAuthMode(authMode === 'register' ? 'login' : 'register'));
  $('btnLocalAuth').addEventListener('click', doAuth);
  for (const field of [laUser, laPass, laPass2, laCaptchaIn]) {
    field.addEventListener('keydown', e => {
      if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); doAuth(); }
    });
  }

  async function onLogout() {
    await Auth.logout();
    // Reload like login does: the socket re-does its handshake WITHOUT the cleared JWT cookie, so
    // a guest afterwards is a real guest (server was still treating the old socket as the account,
    // keeping the account name even when a guest name was typed).
    window.__zooReportIssue?.('reload', 'reload: logout', '');
    location.reload();
  }

  // Hook MP update into render
  const engine = getEngine();
  let _lastMpTime = performance.now();
  const origRender = engine.render;
  engine.render = function() {
    if (Multiplayer.enabled) {
      const now = performance.now();
      const dt = Math.min((now - _lastMpTime) / 1000, 0.1);
      _lastMpTime = now;
      Multiplayer.updateFrame(dt);
    }
    return origRender.call(this);
  };

  // Menu button also leaves room
  const menuBtn = document.getElementById('menu');
  if (menuBtn) {
    menuBtn.addEventListener('click', () => {
      if (Multiplayer.enabled) Multiplayer.leave();
    }, true);
  }

  devLog('\uD83E\uDD81 MadZoo Multiplayer ready');
}
