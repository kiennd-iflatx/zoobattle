/**
 * A returning tab checks its socket. A phone that was in the background keeps a WebSocket the system
 * killed without a word: Socket.IO still reports "connected" until its ping times out (30 s), and
 * until then every message of the room (a lobby opening, the 🎮 card, the notice) is lost, while a
 * reload makes a fresh socket. So when the page comes back, ask the server something with an ack: no
 * answer within `timeoutMs` = the socket is dead, drop it and let the usual reconnect rejoin the room
 * (which sends every game's state again). The answer also carries the server's clock.
 * Pure over a socket-like object (unit tested).
 */
export const PROBE_MS = 3000;

/**
 * @param {{ connected?: boolean, timeout: (ms: number) => { emit: Function }, disconnect: Function, connect: Function }} socket
 * @param {{ event: string, timeoutMs?: number, onClock?: (serverNow: number) => void, onDead?: () => void }} o
 * @returns {'probing'|'reconnecting'} what was done now
 */
export function probeSocket(socket, { event, timeoutMs = PROBE_MS, onClock, onDead }) {
  if (!socket.connected) { socket.connect(); return 'reconnecting'; } // between two tries: do not wait for the next one
  socket.timeout(timeoutMs).emit(event, {}, (err, res) => {
    if (err) { // no answer
      if (onDead) onDead();
      socket.disconnect();
      socket.connect();
      return;
    }
    if (onClock && res && typeof res.now === 'number') onClock(res.now);
  });
  return 'probing';
}
