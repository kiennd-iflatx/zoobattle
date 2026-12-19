// A fake game server for the brain's link (joins nothing, no browser): socket.io namespace /resident with the key check,
// hello + state on connect, a chat line, `done` for every command, and the same v1 JSON the real server speaks.
// Usage: RESIDENT_BRIDGE_KEY=k node scripts/fake-game.js [port=3600] ["chat text"]   (then run the brain with the same key
//   and --game http://127.0.0.1:<port>; exits 0 with PASS once a "say" came back after the chat)
import http from 'node:http';
import { fileURLToPath } from 'node:url';
import { Server } from 'socket.io';

const STATE = { t: 'state', at: 0, place: 'home', room: 'fake', visitors: 1, present: true, body: true, spot: 'porch', x: 1, z: 2, act: null, moving: false, doing: 'stand', activity: '', people: [{ id: 'p1', name: 'Bin', bot: false, dist: 3 }] };

// Starts the fake. Returns { url, got (every message from the brain), send(msg), sockets(), close() }.
export async function startFakeGame({ port = 0, key, autoDone = true, doneDelayMs = 20 } = {}) {
  const server = http.createServer();
  const io = new Server(server);
  const got = [];
  const nsp = io.of('/resident');
  nsp.use((s, next) => (key && s.handshake.auth?.key === key ? next() : next(new Error('unauthorized'))));
  nsp.on('connection', (s) => {
    s.emit('resident', { t: 'event', kind: 'hello', v: 1 });
    s.emit('resident', { ...STATE, at: Date.now() });
    s.on('resident', (m) => {
      got.push(m);
      if (autoDone && m && m.t === 'cmd') setTimeout(() => s.emit('resident', { t: 'event', kind: 'done', id: m.id, ok: true }), doneDelayMs);
    });
  });
  await new Promise((r) => server.listen(port, '127.0.0.1', r));
  return {
    url: `http://127.0.0.1:${server.address().port}`, got, nsp,
    send: (m) => nsp.emit('resident', m),
    close: () => new Promise((r) => { io.close(() => r()); }),
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.argv[2]) || 3600;
  const chat = process.argv[3] || 'chào Nana, hôm nay Nana làm gì đó?';
  const f = await startFakeGame({ port, key: process.env.RESIDENT_BRIDGE_KEY });
  console.log(`fake game on ${f.url}/resident (waiting for the brain)`);
  const t0 = Date.now();
  let chatAt = null;
  const timer = setTimeout(() => { console.log('FAIL: no say after the chat within 60 s'); process.exit(1); }, 60_000);
  f.nsp.on('connection', (s) => {
    console.log('brain connected');
    setTimeout(() => { chatAt = Date.now(); s.emit('resident', { t: 'event', kind: 'chat', from: 'Bin', text: chat, src: 'dev' }); console.log(`chat sent: ${chat}`); }, 10_000);
    s.on('resident', (m) => {
      console.log(`${((Date.now() - t0) / 1000).toFixed(1)}s ${JSON.stringify(m)}`);
      if (m.op === 'say' && chatAt && Date.now() > chatAt) {
        console.log(`PASS: hello -> chat -> say after ${((Date.now() - chatAt) / 1000).toFixed(1)} s`);
        clearTimeout(timer);
        setTimeout(() => process.exit(0), 1500);
      }
    });
  });
}
