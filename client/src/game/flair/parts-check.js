/**
 * Pure checks on the boxes of an accessory's parts (THREE.Box3 in the wearer's frame), shared by the jest test
 * (__tests__/accessory-parts.test.js) and the browser QA (looks-lab, `npm run qa:looks`):
 *   isStick(box)                 a box squeezed to a sliver: two thin sides, one long (the red-carpet stick of 2026-12-13)
 *   isBar(box)                   a part much longer than it is wide in its second side, however thick: a rod or a cloth squeezed along one axis
 *                                (the red-carpet rod with gold tips of 2026-12-14, a cloth shrinking while the wearer walks off)
 *   detachedParts(boxes, body, gap)  the indexes of parts not joined to the body through a chain of touching parts
 */
const STICK = { thin: 0.01, mid: 0.06, long: 0.3 };

export function isStick(box, k = 1) {
  const d = [box.max.x - box.min.x, box.max.y - box.min.y, box.max.z - box.min.z].sort((a, b) => a - b);
  return d[0] < STICK.thin * k && d[1] < STICK.mid * k && d[2] > STICK.long;
}

/** Longest side over 0.3 m and the middle side under `ratio` of it (a cylinder, a strip): not a plank or a mat of sane proportions. */
export function isBar(box, ratio = 0.4) {
  const d = [box.max.x - box.min.x, box.max.y - box.min.y, box.max.z - box.min.z].sort((a, b) => a - b);
  return d[2] > 0.3 && d[1] < d[2] * ratio;
}

const touch = (a, b, gap) => a.min.x <= b.max.x + gap && a.max.x >= b.min.x - gap && a.min.y <= b.max.y + gap && a.max.y >= b.min.y - gap && a.min.z <= b.max.z + gap && a.max.z >= b.min.z - gap;

/** Parts that float: the body box (grown by `gap`) is the root, parts within `gap` of each other are linked. */
export function detachedParts(boxes, body, gap = 0.06) {
  const joined = new Set(), todo = [];
  boxes.forEach((b, i) => { if (touch(b, body, gap)) { joined.add(i); todo.push(i); } });
  while (todo.length) {
    const i = todo.pop();
    boxes.forEach((b, j) => { if (!joined.has(j) && touch(boxes[i], b, gap)) { joined.add(j); todo.push(j); } });
  }
  return boxes.map((_, i) => i).filter(i => !joined.has(i));
}
