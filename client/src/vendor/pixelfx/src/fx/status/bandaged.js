// Ours (not upstream): the status of a beaten Linh Thú, made from the Stunned effect's ring: a little white bandage pad with a red
// cross bobs over the head, two stars and a bird circle it on a tilted ring (ducking behind, sweeping in front).
import { fit, hex, mix, rand, TAU } from "../../core/index.js";
import { icon, bitmap, shaped, starShape } from "./_lib.js";

export const meta = {
  name: "Bandaged",
  desc: "A beaten one: a white bandage pad with a red cross bobs over the head while two stars and a little bird circle it.",
  tags: ["status", "bandage", "hurt", "dizzy", "stars", "birds", "loop"],
  size: [60, 64],
  origin: [30, 56],
  duration: 2,
  loop: true,
  fps: 30,
  bg: "ground",
  actor: 2,
  options: {
    palette: ["#3a1e0c", "#8a4a12", "#d88a1c", "#f5c030", "#ffe36e", "#fff6c8", "#ffffff"],
    birds: ["#1a1422", "#6a7fae", "#b8c8e8", "#f4f8ff"],
    beak: "#ffae35",
    pad: ["#4a3320", "#b9b2a2", "#f4efe2", "#ffffff"],
    cross: "#d8342a",
    seed: 4,
  },
};

export const act = {
  onBody: true,
  poses: [
    [0, { turn: 1, x: -1, lean: -3, hx: -1 }],
    [1, { turn: 1, x: 1, lean: 3, hx: 1 }],
    [2, { turn: 1, x: -1, lean: -3, hx: -1 }],
  ],
};

const D = meta.duration, TURNS = 2, N = 3;
// the pad: white, a red cross (r), 9 wide
const PAD = [".#######.", "#########", "####r####", "####r####", "##rrrrr##", "####r####", "####r####", "#########", ".#######."];
const BIRD = [true, false].map((up) => (dx, dy) => {
  const x = dx + 0.5, y = dy + 0.5;
  if (dx === 3 && dy === -2) return "e";
  if ((dx === 5 || dx === 4) && dy === -1) return dx === 5 ? "b" : "#";
  const wing = up ? [[-1, -1], [-1, -2], [-2, -2], [-2, -3], [-3, -3], [-3, -4]] : [[-1, 1], [-1, 2], [-2, 2], [-2, 3], [0, 1]];
  if (wing.some(([a, b]) => a === dx && b === dy)) return "w";
  if ((x / 3.3) ** 2 + ((y - 0.6) / 1.9) ** 2 <= 1 || (x - 2.8) ** 2 + (y + 1.2) ** 2 <= 1.7 ** 2) return "#";
  if ((dx === -4 && (dy === -1 || dy === 0)) || (dx === -5 && dy === -1)) return "#";
  return "";
});
const STAR = shaped.bind(null, starShape(0.44));

// two stars (0, 2) and a bird (1) round the head
function ring(t, a) {
  const cy = a.y + 3, rx = a.w * 0.62, ry = 4.5;
  return Array.from({ length: N }, (_, i) => {
    const th = TAU * ((TURNS * t) / D + i / N), s = Math.sin(th);
    return { i, th, x: Math.cos(th) * rx, y: cy + s * ry, near: s >= 0, depth: 0.5 + 0.5 * s, bird: i === 1 };
  });
}

function draw1(p, t, o, layer) {
  const C = fit(o.palette, 7), Bd = fit(o.birds, 4), a = o.actor, far = layer === "back";
  const dim = (c) => (far ? mix(c, Bd[0], 0.3) : c);
  for (const it of ring(t, a)) {
    if (it.near === far) continue;
    if (it.bird) {
      const up = Math.floor(t * 8 + it.i * 0.5) % 2 === 0, bob = Math.sin((t / D) * TAU * 4 + it.i) * 0.7, flip = it.near;
      const f = BIRD[up ? 0 : 1], ins = flip ? (dx, dy) => f(-dx, dy) : f;
      icon(p, it.x, it.y - 3 + bob, 7, ins, [Bd[0], dim(Bd[1]), dim(Bd[2]), dim(Bd[3])], 1, { e: Bd[0], b: dim(hex(o.beak)), w: dim(Bd[1]) });
    } else {
      const spin = (t / D) * TAU * 3 + it.i, R = [C[0], dim(C[3]), dim(C[4]), dim(C[5])];
      if (it.depth > 0.55) icon(p, it.x, it.y - 1, 7, STAR(4 + 0.8 * it.depth, spin), R);
      else icon(p, it.x, it.y - 1, 5, bitmap(["...#...", "..###..", "#######", ".#####.", "..###..", ".##.##.", ".#...#."]), R);
      p.px(it.x, it.y - 1, far ? C[5] : C[6]);
      p.glow(it.x, it.y - 1, 9, C[4], 0.2 + 0.25 * it.depth);
    }
  }
}

export function drawBack(p, t, o) {
  draw1(p, t, o, "back");
}

export function draw(p, t, o) {
  const a = o.actor, P = fit(o.pad, 4);
  draw1(p, t, o, "front");
  // the pad over the head, bobbing
  const bob = Math.round(Math.sin((t / D) * TAU * 2) * 1.2);
  icon(p, 0, a.y - 9 + bob, 5, bitmap(PAD), [P[0], P[1], P[2], P[3]], 1, { r: hex(o.cross) });
  // a twinkle or two
  if (rand(o.seed, Math.floor(t * 6), 1) < 0.35) p.dot(Math.round((rand(o.seed, Math.floor(t * 6), 2) - 0.5) * 2 * a.w * 0.7), a.y - 3 - Math.round(rand(o.seed, Math.floor(t * 6), 3) * 10), hex("#ffffff"), 0.9);
}
