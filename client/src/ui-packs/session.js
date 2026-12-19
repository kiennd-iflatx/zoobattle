/** Pack session: one id for the page, feature CSS discovered by the caller (a glob), marked loaded only after it arrives. */
import { chainOf } from './resolve.js';

export function createSession(opt) {
  const warn = opt.warn || ((...args) => console.warn(...args));
  let current = 'v1';
  let shell = null;
  const done = new Set();
  const inflight = new Map();

  function packs() {
    return opt.registry();
  }

  function idOf(data) {
    const asked = data && data.ui && data.ui.pack;
    const all = packs();
    return typeof asked === 'string' && all[asked] ? asked : 'v1';
  }

  async function loadShell(id) {
    const order = chainOf(packs(), id);
    for (const pid of order) {
      const tokens = opt.loadTokens(pid);
      if (tokens) await tokens();
      const look = opt.loadLook(pid);
      if (look) await look();
    }
  }

  function loadPack(data) {
    if (shell) return shell;
    const id = idOf(data);
    current = id;
    shell = loadShell(id).catch(async (err) => {
      warn('[ui] pack failed to load', id, err);
      if (id === 'v1') return;
      current = 'v1';
      try { await loadShell('v1'); }
      catch (err2) { warn('[ui] pack failed to load', 'v1', err2); }
    });
    return shell;
  }

  function loadFeature(screen) {
    const key = current + '/' + screen;
    if (done.has(key)) return Promise.resolve();
    const pending = inflight.get(key);
    if (pending) return pending;
    const job = (async () => {
      const order = chainOf(packs(), current);
      for (const pid of order) {
        const load = opt.loadFeature(pid, screen);
        if (load) await load();
      }
      done.add(key);
    })().catch((err) => {
      inflight.delete(key);
      throw err;
    });
    inflight.set(key, job);
    return job;
  }

  function iconUrl(name, px) {
    const order = chainOf(packs(), current).slice().reverse();
    for (const id of order) {
      const url = opt.icon(id, name, px);
      if (url) return url;
    }
    return '';
  }

  /** Sprite cell of the first pack in the chain that draws the name; null when that pack has no sheet cell for it. */
  function iconSprite(name, px, dpr) {
    if (!opt.sprite) return null;
    const order = chainOf(packs(), current).slice().reverse();
    for (const id of order) {
      const r = opt.sprite(id, name, px, dpr);
      if (r !== undefined) return r;
    }
    return null;
  }

  return { loadPack, loadFeature, iconUrl, iconSprite, packId: () => current };
}
