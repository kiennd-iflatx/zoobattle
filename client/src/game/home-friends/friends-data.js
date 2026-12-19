/**
 * The data the Friends screens draw (ui/friends-view.js, ui/chat-view.js): built from what this page knows (state.js F) and the
 * panel's own little state ({ tab, openRow, moreRow }). The pictures (a face, a best beast) are made here once per person and
 * kept, so the same data never swaps a node (the view diffs by node identity).
 */
import gameData from '@shared/game-data';
import { formatBig } from '../../ui/big-number.js';
import { drawAvatar } from '../../ui/avatar.js';
import { pictureUrl } from '../duel/art.js';
import { t, shownName } from '../../i18n.js';
import { dressed, myName } from './pieces.js';
import { F } from './state.js';

const nameOf = id => ((gameData.spirits.species[id] || gameData.species[id] || ((gameData.wildlife || {}).species || {})[id] || {}).name) || id;

/** "just now / 5 min ago / 2 h ago / 3 d ago" for a time (ms). */
export function ago(at) {
  const m = Math.max(0, Math.floor((Date.now() - at) / 60000));
  return m < 1 ? t('friends.now') : m < 60 ? t('friends.min', { n: m }) : m < 1440 ? t('friends.hour', { n: Math.floor(m / 60) }) : t('friends.day', { n: Math.floor(m / 1440) });
}

/* ── Pictures, kept per place on the list (a node can stand in one place only) ── */
const faces = new Map(), beasts = new Map();
let used = new Set();

/** The face of a person (a canvas, 2x), made again only when their look changes. */
function faceOf(key, look) {
  used.add(key);
  const sig = JSON.stringify(look), had = faces.get(key);
  if (had && had.sig === sig) return had.node;
  const node = document.createElement('canvas');
  try { drawAvatar(node, dressed(look), 2); } catch (e) { console.error(e); }
  faces.set(key, { sig, node });
  return node;
}

/** The best beast's small picture; a letter in its place when the picture does not load (the node stays the same). */
function beastOf(userId, b) {
  const key = `${userId}:${b.id}:${b.el}`;
  used.add(key);
  let node = beasts.get(key);
  if (node) return node;
  node = document.createElement('span');
  node.className = 'hf-beast el-' + b.el;
  const img = document.createElement('img');
  img.onerror = () => { img.remove(); node.textContent = nameOf(b.id).charAt(0); };
  img.src = pictureUrl(b.id); img.decoding = 'async'; img.draggable = false; img.alt = '';
  node.append(img);
  beasts.set(key, node);
  return node;
}

function sweep() {
  for (const k of faces.keys()) if (!used.has(k)) faces.delete(k);
  for (const k of beasts.keys()) if (!used.has(k)) beasts.delete(k);
  used = new Set();
}

/**
 * What friends-view.js draws (contract 09). `ui` = { tab, openRow, moreRow, hasAlbum }.
 * @returns the object for view.update()
 */
export function listData(ui) {
  const d = F.data;
  const out = { tab: ui.tab === 'fights' ? 'fights' : 'friends', openRow: ui.openRow, moreRow: ui.moreRow, ready: !!d, hasAlbum: !!ui.hasAlbum };
  if (!d) return out;
  const me = myName();
  out.host = d.host ? { name: d.host.name } : null;
  out.atHomeOf = F.host ? F.host.id : 0;
  out.noChat = !!ui.noChat;
  out.teasesOff = !!F.teasesOff;
  out.news = { fights: { n: F.news.fights.n } };
  out.incoming = d.incoming.map(r => ({ userId: r.userId, name: shownName(r.name), face: faceOf('r' + r.userId, r.look) }));
  out.friends = d.friends.map(f => ({
    userId: f.userId, name: shownName(f.name), face: faceOf('f' + f.userId, f.look), online: !!f.online,
    score: f.mine + f.theirs > 0 ? { me, text: `${f.mine} – ${f.theirs}`, them: shownName(f.name) } : null,
    nemesis: f.nemesis || 0,
    best: f.best ? { pic: beastOf(f.userId, f.best), name: nameOf(f.best.id) } : null,
    unread: f.unread || 0,
  }));
  out.fights = d.fights.map(x => ({
    userId: x.userId, name: shownName(x.name), face: faceOf('x' + x.id, x.look), id: x.id, won: !!x.won, coins: x.coins || 0,
    coinsText: x.coins ? `+${formatBig(x.coins)}` : '', agoText: ago(x.at), avenged: !!x.avenged,
  }));
  sweep();
  return out;
}
