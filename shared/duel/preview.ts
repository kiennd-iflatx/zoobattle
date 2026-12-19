/**
 * The hunt preview (luat-bai.md B-xem trước): what the hunter can say about a fight before it begins, from what it sees only.
 * A card face down (or a trap) is unknown ('?'); a face-up beast is worked out with the engine's own `duelOf`: the hunter strikes first.
 * Pure: the screen shows it and works nothing out.
 */
import { duelOf, type View } from './engine.ts';
import type { DuelData, Hidden, Side, Unit } from './types.ts';

export interface Preview {
  /** 'unknown': a card face down or a trap lies there */
  result: 'win' | 'lose' | 'close' | 'unknown';
  /** the share of its health the hunter keeps when it wins; 0 when it loses (null: unknown) */
  hpLeftPct: number | null;
  /** may the killing blow's surplus spill over (`overkill`: the surplus, `mult`: the turn's blast multiplier now) */
  chain: { possible: boolean; overkill: number; mult: number };
  /** the hunter is a fed Linh Thú that may stand up once at 1 HP if it loses */
  grit: boolean;
}
/** `ctx.mercy`: does this card have a meal to stay up with (the server's; the screen's own side only). `side`: the hunter's side. */
export function previewHunt(view: View, attacker: Unit, target: Unit | Hidden | null, ctx: { data: DuelData; counters: Record<string, string>; mercy?: (c: Unit) => boolean }, side: Side = 0): Preview {
  const none = { possible: false, overkill: 0, mult: view.mult };
  const t = target as Unit | null;
  if (!t || (target as unknown as Hidden).hid || t.kind !== 'beast' || !t.up) return { result: 'unknown', hpLeftPct: null, chain: none, grit: false };
  const f = duelOf({ data: ctx.data, rules: { counters: ctx.counters } }, attacker, t, 0), close = ctx.data.preview.close;
  if (f.loser === 1) {
    const left = f.hp[0] / (attacker.hp || 1), kill = f.blows.find(b => b.by === 0 && b.hp <= 0), over = (kill && kill.over) || 0;
    const others = view.players[side === 0 ? 1 : 0].slots.filter(u => u && u !== (target as unknown)).length;
    return { result: left <= close ? 'close' : 'win', hpLeftPct: Math.round(left * 100), chain: { possible: over > 0 && others > 0 && view.gained[side] < view.cap, overkill: over, mult: view.mult }, grit: false };
  }
  const theirs = f.hp[1] / (t.hp || 1);
  return { result: theirs <= close ? 'close' : 'lose', hpLeftPct: 0, chain: none, grit: !!ctx.mercy && !attacker.gritted && ctx.mercy(attacker) };
}
