/**
 * A joke when the player keeps walking into the zoo's outer wall: the zoo is too poor to be
 * any bigger yet. Pushing against the wall for a moment shows one line; then it waits a while.
 */
import { pick } from './util.js';

import { t } from '../i18n.js';
const EDGE = 0.9;      // this close to the inside of the wall counts as touching it
const PUSH_SEC = 0.5;  // pushing outwards this long shows a line
const COOLDOWN_SEC = 45;

const LINES = [
  t('play.soThuConNgheo'),
  t('play.benKiaTuongLa'),
  t('play.banGiamDocHua'),
  t('play.hetTienXayTiep'),
  t('play.tuongNayMuaTra'),
  t('play.ngoaiKiaChiCo'),
];

let push = 0, wait = 0, last = '';

/**
 * Called every frame the player walks. `inner` is the inside of the wall (world.inner),
 * (mx, mz) the movement direction. Returns a line to show, or null.
 */
export function wallHint(inner, x, z, mx, mz, len, dt) {
  if (wait > 0) { wait -= dt; return null; }
  if (!inner || len < 0.15) { push = 0; return null; }
  const ux = mx / len, uz = mz / len;
  const out = (x < inner.x1 + EDGE && ux < -0.5) || (x > inner.x2 - EDGE && ux > 0.5)
    || (z < inner.z1 + EDGE && uz < -0.5) || (z > inner.z2 - EDGE && uz > 0.5);
  push = out ? push + dt : 0;
  if (push < PUSH_SEC) return null;
  push = 0; wait = COOLDOWN_SEC;
  let line = pick(LINES);
  if (line === last) line = LINES[(LINES.indexOf(line) + 1) % LINES.length];
  last = line;
  return line;
}
