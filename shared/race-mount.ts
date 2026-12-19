/**
 * The mount a racer rides in Đua Thú, one rule for both sides: a zoo animal is game-data race.mounts.<id>; a player's own Linh Thú
 * (free, only if they own it) is made from race.spiritMount and its creature card's race speed (creatures.<id>.race.speed, the
 * number Đua Mây uses), so the fast ones are a little quicker and none beats the best free zoo mount.
 */
function spiritMountDef(G: any, id: string) {
  const S = G.race.spiritMount, sp = G.spirits && G.spirits.species && G.spirits.species[id];
  if (!S || !sp) return null;
  const cr = G.creatures && G.creatures[id], V = G.cloudRace.spirits.speed.range;
  const k = cr && cr.race && Number.isFinite(cr.race.speed) ? Math.max(0, Math.min(1, (cr.race.speed - V[0]) / (V[1] - V[0]))) : 0.5;
  const B = S.bodyR, len = sp.rideLen || sp.len || 2;
  const bodyR = Math.round(Math.max(B.min, Math.min(B.max, B.base + B.perLen * len)) * 100) / 100;
  return { free: true, own: true, load: S.load, speed: Math.round((S.speed[0] + (S.speed[1] - S.speed[0]) * k) * 1000) / 1000, bodyR, skill: S.skill };
}
/** The mount definition of an id: a zoo mount, else a Linh Thú's, else null. */
export function mountDef(G: any, id: string) {
  if (typeof id !== 'string') return null;
  const m = Object.prototype.hasOwnProperty.call(G.race.mounts, id) ? G.race.mounts[id] : null;
  return m || spiritMountDef(G, id);
}
