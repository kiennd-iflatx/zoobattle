/**
 * Young animals of the home (def.follows: chick → chicken, piglet → pig, duckling → duck) keep near an adult of
 * their kind (ai.js reads `a.follow`), as levels.js does for built maps: an adult in the same space first, else the
 * nearest one in the home; the young are shared out in turn so one hen does not lead every chick.
 */
export function linkYoung(animals) {
  const led = new Map(); // adult → how many young it leads
  for (const a of animals) {
    const kind = a.def && a.def.follows;
    if (!kind || a.follow) continue;
    const adults = animals.filter(b => b.type === kind);
    if (!adults.length) continue;
    const same = adults.filter(b => b.sp === a.sp), pool = same.length ? same : adults;
    const p = a.g.position, d = b => Math.hypot(b.g.position.x - p.x, b.g.position.z - p.z);
    const best = pool.slice().sort((u, v) => (led.get(u) || 0) - (led.get(v) || 0) || d(u) - d(v))[0];
    a.follow = best;
    led.set(best, (led.get(best) || 0) + 1);
  }
}
