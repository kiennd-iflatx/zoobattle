/**
 * Hồ sơ loài, the pure rules (unit tested): which rungs a page shows, what its one "Bước tiếp theo" button does
 * for each kind of step, and the lines about the animals I keep. The page itself is species-profile.js.
 * The step and the rungs come from shared/species-ladder, the same rules the server's market gate uses.
 */
import { rungsOf, nextStep, isPrecious } from '@shared/species-ladder';
import { t, tn } from '../i18n.js';

const RUNG_ICON = { met: 'eye', friend: 'heart', own: 'house', quy: 'treasure' };

/** The rungs of a species for the track: [{ id, name, icon, done, next }]; Quý only for a Red List species. */
export function rungTrack(view, id, data) {
  const r = rungsOf(view, id, data);
  const step = nextStep(view, id, data);
  return data.ladder.rungs
    .filter(g => g.id !== 'quy' || isPrecious(data, id))
    .map(g => ({ id: g.id, name: g.name, icon: RUNG_ICON[g.id] || g.icon, done: !!r[g.id], next: !!step && step.rung === g.id }));
}

/**
 * What the one button of the next-step card does, or null when the line says it all (nothing to press).
 * env: { penHere: it has a pen in this area, home: I stand in my own world, account: I have an account }.
 * act: 'walkPen' | 'boxes' | 'market' | 'goHome' | 'raid'.
 */
export function actionFor(step, env) {
  if (!step) return null;
  switch (step.kind) {
    case 'walk': return env.penHere ? { act: 'walkPen', label: t('encyc.prof_btnFind') } : null;
    case 'feed': return env.penHere ? { act: 'walkPen', label: t('encyc.prof_btnPen') } : null;
    case 'box': return env.account ? { act: 'boxes', label: t('encyc.prof_btnBoxes') } : null;
    case 'buy':
      if (!env.account) return null;
      return env.home ? { act: 'market', label: t('encyc.prof_btnMarket') } : { act: 'goHome', label: t('encyc.prof_btnAdopt') };
    case 'hatch': return env.account ? { act: 'raid', label: t('encyc.prof_btnRaid') } : null;
    default: return null;
  }
}

/** The lines about the animals I keep of a species: ['Ở thế giới: 2 con', 'Chuồng Quý: ★1, ★3'] (none = nothing shown). */
export function ownedLines(view, id) {
  const o = view.owned && view.owned[id];
  if (!o) return [];
  const out = [];
  if (o.world > 0) out.push(tn('encyc.prof_inWorld', o.world, { n: o.world }));
  if (o.pen && o.pen.length) out.push(t('encyc.prof_inPen', { list: [...o.pen].sort((a, b) => b - a).map(s => `★${s}`).join(', ') }));
  return out;
}

/** The Dấu ấn line of a page: what it opens, or null when the species has none and no way to open owning with it. */
export function stampLine(view, id, data) {
  const sp = data.species[id];
  const need = data.ladder.own.need[sp && sp.rarity];
  if (!need) return null;
  const stars = Math.max(0, Math.floor((view.cards && view.cards[id] && view.cards[id].stars) || 0));
  return stars >= need.marks
    ? t('encyc.prof_stampEnough', { n: stars, name: sp.name })
    : t('encyc.prof_stampNeed', { need: need.marks, name: sp.name, have: stars ? `★${stars}` : t('encyc.prof_stampNone') });
}

/**
 * The lock text of a market row (the server's `why`, or built here for a fallback list): two short lines,
 * the friendship way and the Dấu ấn way. null when the row is open.
 */
export function lockLines(m) {
  if (m.ok) return null;
  return { main: t('encyc.prof_lockMain', { have: m.have, need: m.need }), alt: t('encyc.prof_lockAlt', { n: m.needMarks }) };
}
