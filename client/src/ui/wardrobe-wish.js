/**
 * What was tapped in the wardrobe and the server has not confirmed yet (pure: no DOM, no network; unit tested). A tap
 * shows at once; the server hears one thing at a time, always the last one tapped for that place, so quick taps never
 * end on an earlier one. A refusal (or no answer in `patience` ms) gives back what is really worn.
 *
 * A place is 'character' or a wearing place ('hat', 'body'…); its value an id, null = nothing.
 * @param {{ actual: (place: string) => string|null, send: (place: string, value: string|null) => void,
 *           changed: () => void, patience?: number }} o
 */
export function createWish({ actual, send, changed, patience = 4000 }) {
  const want = new Map();  // place → the value tapped
  const asked = new Map(); // place → the value the server was last asked for
  let waiting = null;      // { place, timer }: the one question on its way

  const value = place => (want.has(place) ? want.get(place) : actual(place));
  const drop = place => { want.delete(place); asked.delete(place); };

  function pump() {
    if (waiting) return;
    for (const [place, v] of want) {
      if (asked.has(place) && asked.get(place) === v) continue; // asked already: its news is on the way
      asked.set(place, v);
      waiting = { place, timer: setTimeout(() => answer(false), patience) };
      send(place, v);
      return;
    }
  }
  /** The server answered the question on its way. */
  function answer(ok) {
    if (!waiting) return;
    const { place, timer } = waiting;
    clearTimeout(timer);
    waiting = null;
    if (!ok && asked.get(place) === want.get(place)) drop(place);
    settle();
  }
  /** What is really worn changed (or may have): forget the wishes it fulfils. */
  function settle() {
    // (only once the server was asked for exactly that: until its earlier answer is in, `actual` may still show the old piece)
    for (const [place, v] of [...want]) if (actual(place) === v && asked.get(place) === v && !(waiting && waiting.place === place)) drop(place);
    pump();
    changed();
  }
  return {
    value, answer, settle,
    get waitingFor() { return waiting ? waiting.place : null; },
    tap(place, v) {
      if (value(place) === v) return false;
      want.set(place, v);
      pump();
      changed();
      return true;
    },
  };
}
