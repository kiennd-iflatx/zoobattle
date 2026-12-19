/**
 * A scripted player for the filmed demo (?play=crush): each wave as soon as it opens, the tank first on the edge of a
 * standing post, the rest dropped in a quick run right on top of the guards that come out; then bolts on the guards in
 * the thickest fight. A finger mark shows on the screen at each tap, so a viewer sees what was pressed.
 */
export function createBot({ game, hasOpen, units, posts, tap, pick, screenOf, el }) {
  const finger = document.createElement('div');
  finger.className = 'bt-finger';
  el.appendChild(finger);
  const plan = [];
  let next = 0, boltAt = 0;
  const guards = () => units.units.filter(g => g.side === 'def' && units.alive(g) && g.state !== 'dizzy');
  function press(p) {
    const s = screenOf(p);
    finger.style.left = `${s.x}px`; finger.style.top = `${s.y}px`;
    finger.classList.remove('go'); void finger.offsetWidth; finger.classList.add('go');
    return tap(p);
  }
  function burst(at) {
    const post = posts.find(q => !q.taken) || posts[0];
    const l = Math.hypot(post.x, post.z);
    const edge = { x: post.x + post.x / l * 4.8, z: post.z + post.z / l * 4.8 };
    pick('tank');
    for (let k = 0; k < 10; k++) plan.push({ at: at + k * 0.16, fn: () => {
      if (!hasOpen()) return false;
      const gs = guards().filter(g => { const d = Math.hypot(g.x - post.x, g.z - post.z); return d > 4.3 && d < 7; });
      const g = gs[k % Math.max(1, gs.length)];
      return press(g && k > 0 ? { x: g.x, z: g.z } : { x: edge.x + (Math.random() - 0.5), z: edge.z + (Math.random() - 0.5) });
    } });
  }
  return {
    step() {
      if (game.over) return;
      for (const [i, at] of [[0, 0.6], [1, 14.5], [2, 28.5]]) if (next === i && game.t >= at) { next++; burst(game.t); }
      for (let i = plan.length - 1; i >= 0; i--) if (game.t >= plan[i].at) { const p = plan.splice(i, 1)[0]; p.fn(); }
      if (game.t > 3 && game.bolts > 0 && game.t >= boltAt) {
        boltAt = game.t + 0.5;
        let best = null, bn = 0;
        for (const g of guards()) {
          const c = units.units.filter(u => u.side === 'atk' && units.alive(u) && Math.hypot(u.x - g.x, u.z - g.z) < 3.2).length;
          if (c > bn && Math.hypot(g.x, g.z) > 7.6) { bn = c; best = g; }
        }
        if (best && bn >= 2) { press({ x: best.x, z: best.z }); boltAt = game.t + 1.6; }
      }
    },
  };
}
