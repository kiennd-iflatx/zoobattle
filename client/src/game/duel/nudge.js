/** The player has done nothing for a while (a match after the lesson): a soft pulse on the best next thing, once; longer still, the other side has a word about it. */
import './lesson.css';
import { el } from '../../ui/dom.js';
import gameData from '@shared/game-data';
import { bestNext } from './lesson-steps.js';
import { feel } from './moods.js';

const IDLE_MS = 8000, PULSE_MS = 1700;

/** @param play play.js Play @returns the function that ends it */
export function nudge(show, play) {
  let timer = 0, late = 0, ring = null;
  const away = () => { if (ring) ring.remove(); ring = null; };
  const stop = () => { clearTimeout(timer); clearTimeout(late); away(); };
  const at = a => {
    const mid = pts => { const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]); return { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2, r: (Math.max(...xs) - Math.min(...xs)) * 0.62 }; };
    if (a.do === 'hunt') return mid(play.corners(0, a.from));
    const c = a.do === 'play' && show.handsOf[0].find(x => x.uid === a.uid);
    if (c) return mid(play.ofObject(c));
    const r = play.end.getBoundingClientRect(), o = show.hud.root.getBoundingClientRect();
    return { x: r.left - o.left + r.width / 2, y: r.top - o.top + r.height / 2, r: r.width * 0.62 };
  };
  const pulse = () => {
    const a = play.on && !play.pick ? bestNext(play.view, play.legal) : null;
    if (!a) return;
    const p = at(a);
    ring = el('i', 'ls-pulse');
    Object.assign(ring.style, { left: `${p.x - p.r}px`, top: `${p.y - p.r}px`, width: `${p.r * 2}px`, height: `${p.r * 2}px` });
    show.hud.root.append(ring);
    timer = setTimeout(away, PULSE_MS);
  };
  const again = () => { stop(); if (!play.on) return; timer = setTimeout(pulse, IDLE_MS); late = setTimeout(() => { if (play.on) feel(show, 'slow', 1); }, gameData.duelMoods.slow.after); };
  play.onDress = again;
  show.hud.root.addEventListener('pointerdown', again);
  return () => { stop(); play.onDress = null; show.hud.root.removeEventListener('pointerdown', again); };
}
