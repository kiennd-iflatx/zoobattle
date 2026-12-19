/**
 * The words shared modules show players (the one source: text.js only re-exports it for require). `tx(key, params)` reads the `play-b-shared` area:
 * Vietnamese by default (the server never sets a translator), and the client sets its own once with
 * setTx((k, p) => t(k, p)) so the same lines come out in the player's language.
 */
import { interpolate } from './i18n-core.ts';
import VI from './i18n/vi/play-b-shared.json' with { type: 'json' };

type Params = Record<string, unknown>;
let custom: ((key: string, params?: Params) => string) | null = null;

/** The client's translator: `fn('play-b-shared.key', params)`; null puts Vietnamese back. */
export function setTx(fn: ((key: string, params?: Params) => string) | null): void { custom = typeof fn === 'function' ? fn : null; }

/** A line of the shared area by its short key. */
export function tx(key: string, params?: Params): string {
  if (custom) return custom('play-b-shared.' + key, params);
  const raw = (VI as Record<string, string>)[key];
  return raw === undefined ? key : interpolate(raw, params);
}
