/**
 * The lesson, what to do next (pure): read from the state of the match, never from a clock, so whatever the player does
 * there is a right next thing. lesson.js shows it. The lesson is a made table (server/src/duel/scenes.js lesson): her Linh Thú
 * and two of her element, a face-down beast of the foe's, a drum. The steps, in the order the table brings them:
 *   ambush (hunt the face-down one: it strikes first, her Linh Thú is the stronger) · end · summon (the three are one: call the Thần Thú) ·
 *   drum (the blast grows) · blast (one kill, the surplus spills along the row) · end · finish (the last capture)
 *
 * @param {{ view: object, legal: object[], goal?: number }} s view / legal: the server's; goal: how many to carry to win
 * @returns {{ id: string, acts: object[] } | null} acts: what may be done, nothing else (the way it can never be lost)
 */
export function lessonStep({ view, legal, goal = 5 }) {
  if (!view || !view.mine || view.over) return null;
  const me = view.players[0], foe = view.players[1], of = new Map(me.hand.map(c => [c.uid, c])), carried = me.carried.length;
  const only = (id, acts) => ({ id, acts });
  const call = legal.filter(a => a.do === 'call');
  if (call.length) return only('summon', call);
  const hunter = me.slots.reduce((best, u, i) => (u && u.kind === 'beast' && (best < 0 || (u.hp || 0) > (me.slots[best].hp || 0)) ? i : best), -1);
  const drums = legal.filter(a => a.do === 'use' && a.slot === hunter && (of.get(a.uid) || {}).id === 'drum');
  if (drums.length && me.called.length > 0 && !me.slots.some(u => u && u.boostBy === 'drum')) return only('drum', drums);
  const hunts = legal.filter(a => a.do === 'hunt' && a.to >= 0), by = hunts.filter(a => a.from === hunter), from = by.length ? by : hunts;
  if (from.length) {
    const hidden = from.filter(a => !(foe.slots[a.to] || {}).up), first = from.filter(a => a.to === Math.min(...from.map(b => b.to)));
    if (!carried) return only('ambush', hidden.length ? hidden : from);
    return only(carried >= goal - 1 ? 'finish' : 'blast', first);
  }
  return only('end', legal.filter(a => a.do === 'end'));
}

/**
 * The best next thing of a match, for the soft pulse after a long pause (nudge.js): a hunt, an animal to put down, else the
 * end of the turn. @returns {object | null} an action
 */
export function bestNext(view, legal) {
  if (!view || !view.mine || view.over || !legal.length) return null;
  const hand = new Map(view.players[0].hand.map(c => [c.uid, c]));
  return legal.find(a => a.do === 'hunt') || legal.find(a => a.do === 'play' && a.up) || legal.find(a => a.do === 'play' && (hand.get(a.uid) || {}).kind === 'trick') || legal.find(a => a.do === 'end') || null;
}
