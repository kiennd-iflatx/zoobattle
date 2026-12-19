/**
 * `ring(radius, colour)` in a stylesheet value: an even outline made of 16 text-shadows around the glyphs.
 * Never a CSS text stroke (with paint-order): Safari/WebKit paints that stroke over the fill, so accents and
 * overlapping contours eat the colour (two-tone text). Radius = half of the stroke width it replaces; em, px,
 * calc() all work (the value stays a CSS length, so em follows the element's font-size). Used as a PostCSS step
 * (client/vite.config.ts). Example: `text-shadow: ring(2px, var(--edge)), 0 4px 0 var(--edge);`
 */
const STEPS = 16;
const POINTS = Array.from({ length: STEPS }, (_, i) => {
  const a = (i / STEPS) * Math.PI * 2;
  return [Math.cos(a), Math.sin(a)].map((n) => (Math.abs(n) < 1e-9 ? 0 : +n.toFixed(3)));
});

/** Index of the `)` that closes the `(` at `open`. */
function close(s: string, open: number): number {
  let d = 0;
  for (let i = open; i < s.length; i++) {
    if (s[i] === '(') d++;
    else if (s[i] === ')' && --d === 0) return i;
  }
  return -1;
}

/** Top-level comma split (colours like var(--edge, #4a3320) hold commas inside parentheses). */
function split(s: string): string[] {
  const out: string[] = [];
  let d = 0, from = 0;
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '(') d++;
    else if (s[i] === ')') d--;
    else if (s[i] === ',' && d === 0) { out.push(s.slice(from, i).trim()); from = i + 1; }
  }
  out.push(s.slice(from).trim());
  return out;
}

export function expandRing(value: string): string {
  let at = value.indexOf('ring(');
  while (at >= 0) {
    if (at > 0 && /[\w-]/.test(value[at - 1])) { at = value.indexOf('ring(', at + 1); continue; } // e.g. a name ending in "ring"
    const end = close(value, at + 4);
    if (end < 0) break;
    const [r, colour] = split(value.slice(at + 5, end));
    const list = POINTS.map(([x, y]) => `calc(${r} * ${x}) calc(${r} * ${y}) 0 ${colour}`).join(', ');
    value = value.slice(0, at) + list + value.slice(end + 1);
    at = value.indexOf('ring(', at + list.length);
  }
  return value;
}

export const ringCss = {
  postcssPlugin: 'ring-css',
  Declaration(decl: any) {
    if (decl.prop === 'text-shadow' && decl.value.includes('ring(')) decl.value = expandRing(decl.value);
  },
};
