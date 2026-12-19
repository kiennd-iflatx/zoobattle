// The brain's two doors. (1) A socket.io CLIENT of the game server: namespace /resident of cfg.game.url (default
// http://127.0.0.1:3600), handshake auth { key } = RESIDENT_BRIDGE_KEY (never logged); messages are the v1 JSON of event
// 'resident' (see protocol.js fromGame); reconnects with a growing wait. (2) A small http server on cfg.host:cfg.port ONLY for
// /health and the mp3 files of the music folder at /music/<file> (Range support): the camera page plays those URLs.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { io as connect } from 'socket.io-client';
import { fromGame } from './protocol.js';

const MP3_RE = /^[A-Za-z0-9._-]+\.mp3$/;

export function startServer({ cfg, brain, log = () => {}, key = process.env.RESIDENT_BRIDGE_KEY, gameUrl = process.env.NANA_GAME_URL || cfg.game?.url }) {
  const musicDir = cfg.paths.music;
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://x');
    if (url.pathname === '/health') {
      res.writeHead(200, { 'content-type': 'application/json', 'access-control-allow-origin': '*' });
      res.end(JSON.stringify({ ok: true, link: !!brain.send, mind: brain.mind.kind, mood: brain.mood.snapshot(), costToday: Math.round(brain.cost.sum.usd * 1e4) / 1e4 }));
      return;
    }
    if (url.pathname.startsWith('/music/') && (req.method === 'GET' || req.method === 'HEAD')) {
      const name = decodeURIComponent(url.pathname.slice('/music/'.length));
      if (!MP3_RE.test(name)) { res.writeHead(404); res.end(); return; }
      const file = path.join(musicDir, name);
      let st;
      try { st = fs.statSync(file); } catch { res.writeHead(404); res.end(); return; }
      const headers = { 'content-type': 'audio/mpeg', 'accept-ranges': 'bytes', 'access-control-allow-origin': '*', 'cache-control': 'public, max-age=3600' };
      const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
      if (m && (m[1] || m[2])) {
        let start = m[1] ? Number(m[1]) : st.size - Number(m[2]);
        let end = m[1] && m[2] ? Number(m[2]) : st.size - 1;
        start = Math.max(0, start); end = Math.min(st.size - 1, end);
        if (start > end) { res.writeHead(416, { 'content-range': `bytes */${st.size}` }); res.end(); return; }
        res.writeHead(206, { ...headers, 'content-range': `bytes ${start}-${end}/${st.size}`, 'content-length': end - start + 1 });
        if (req.method === 'HEAD') { res.end(); return; }
        fs.createReadStream(file, { start, end }).pipe(res);
        return;
      }
      res.writeHead(200, { ...headers, 'content-length': st.size });
      if (req.method === 'HEAD') { res.end(); return; }
      fs.createReadStream(file).pipe(res);
      return;
    }
    res.writeHead(404); res.end();
  });

  // The link to the game server. No key = no connection (the namespace would refuse it anyway).
  let sock = null, closing = false;
  if (!gameUrl || !key) {
    log(!key ? 'RESIDENT_BRIDGE_KEY is not set: not connecting to the game server (set it in the environment or in the .env file)' : 'no game url: not connecting');
  } else {
    sock = connect(`${gameUrl.replace(/\/+$/, '')}/resident`, {
      auth: { key }, transports: ['websocket'], reconnection: true,
      reconnectionDelay: cfg.game?.reconnectMinMs ?? 1000, reconnectionDelayMax: cfg.game?.reconnectMaxMs ?? 15000, randomizationFactor: 0.3,
    });
    let refused = null, replaced = false, wait = cfg.game?.reconnectMinMs ?? 1000, retry = null;
    // socket.io retries a lost transport by itself, but not a refusal (wrong key) nor a drop by the game: we do, with a growing wait.
    // Not when another brain took over this body (that one is the live one; two brains would fight for it).
    const again = () => {
      if (sock.active || retry || replaced) return;
      retry = setTimeout(() => { retry = null; if (!sock.connected && !closing) sock.connect(); }, wait);
      wait = Math.min(wait * 2, cfg.game?.reconnectMaxMs ?? 15000);
    };
    sock.on('connect', () => {
      refused = null; replaced = false; wait = cfg.game?.reconnectMinMs ?? 1000;
      brain.attach((cmd) => { if (sock.connected) sock.emit('resident', cmd); });
      log(`connected to the game server ${gameUrl}`);
    });
    sock.on('resident', (msg) => {
      try {
        const m = fromGame(msg);
        if (m) brain.onMessage(m);
        else if (msg?.kind === 'replaced') { replaced = true; log('another brain took over this body: not reconnecting'); }
      } catch (err) { log(`message error: ${err.message}`); }
    });
    sock.on('disconnect', (why) => { brain.detach(); log(`disconnected from the game server (${why})`); again(); });
    sock.on('connect_error', (err) => {
      if (refused !== err.message) { refused = err.message; log(`cannot reach the game server ${gameUrl}: ${err.message} (trying again)`); }
      again();
    });
  }

  let stepping = false;
  const timer = setInterval(async () => {
    if (stepping) return;
    stepping = true;
    try { await brain.step(); } catch (err) { log(`step error: ${err.stack || err.message}`); } finally { stepping = false; }
  }, 250);

  return new Promise((resolve, reject) => {
    server.once('error', (err) => { clearInterval(timer); reject(err); });
    server.listen(cfg.port, cfg.host, () => {
      resolve({
        server, sock,
        port: server.address().port,
        close: () => new Promise((r) => { clearInterval(timer); closing = true; if (sock) sock.close(); server.closeAllConnections?.(); server.close(() => r()); }),
      });
    });
  });
}
