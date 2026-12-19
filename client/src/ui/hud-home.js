/**
 * The bare home's HUD (shared/config HOME_PLAIN: no feature switched on): one action button that is there only while
 * something is in reach, small names over the others' heads, nothing else. ui/hud.js lays these over the full HUD's own
 * functions of the same names.
 */
import * as THREE from 'three';
import { viewport } from './dom.js';
import { NAME_TAG_RANGE, NAME_TAG_MAX, BUBBLE_RANGE } from '../game/config.js';
import { dist } from '../game/util.js';
import { app } from '../game/player.js';
import { setIconText, iconText } from './icons.js';
import { Controls } from './controls-glue.js';
import { closeAllOverlays } from './overlays.js';
import { nameTagTop, tagScale, tagRange, tagLabel, petParts, petTagShows, petTagFade } from './tag-anchor.js';
import { HudBar } from './hud-registry.js';
import { shownName } from '../i18n.js';

const partSpan = (cls, text) => { const s = document.createElement('span'); s.className = cls; s.textContent = text; return s; };
/** @param {{ el: Record<string, HTMLElement>, releaseJoy: () => void }} hud the full HUD's elements */
export function homeHud({ el, releaseJoy }) {
  function showScreen(name) {
    app.screen = name;
    el.setup.classList.toggle('hidden', name === 'game');
    el.setup.classList.toggle('welcome', name === 'menu');
    const inGame = name === 'game';
    document.body.classList.toggle('ingame', inGame);
    if (!inGame) releaseJoy();
    if (!inGame) { closeAllOverlays(); setPrompt(null); }
    el.tags.hidden = !inGame;
    HudBar.refresh();
  }
  /* The one action button (Space; the big round button on touch screens, the controls view's): there only while something is in reach,
     with its words ("Pet the hen", "Sit on the bench"); with nothing to do it stays in its place, dimmed and not pressable
     (the throw button above it keeps its place too and shows only when it can be used). */
  function setPrompt(label, off = false) {
    app.lastPrompt = label;
    Controls.setPrompt(label, off, app.ctxAction ? app.ctxAction.id : null);
  }
  /* --- Over the head: the name of anyone but yourself, or what they say (a small bubble). Anchored at the top of the
   * head, scaled with the camera zoom. UI.say(agent, text, secs) → agent.chat = { text, until } (real time). */
  const heads = new Map(); // agent → { el, tag, name, bubble, msg, text, key }
  const v3 = new THREE.Vector3();
  const nowSec = () => performance.now() / 1000;
  function headFor(a) {
    let h = heads.get(a);
    if (!h) {
      const el2 = document.createElement('div'); el2.className = 'headtag';
      const bubble = document.createElement('div'); bubble.className = 'bubble'; bubble.hidden = true;
      const msg = document.createElement('span');
      bubble.append(msg);
      const tag = document.createElement('div'); tag.className = 'nametag';
      const name = document.createElement('span');
      tag.append(name);
      el2.append(bubble, tag);
      el.tags.append(el2);
      h = { el: el2, tag, name, bubble, msg, text: null, key: '', size: null };
      heads.set(a, h);
    }
    return h;
  }
  function updateNameTags(w, me, camera) {
    if (!w || !me) { heads.forEach(h => h.el.remove()); heads.clear(); return; }
    const p = me.g.position, now = nowSec(), list = [];
    const pets = [];
    for (const person of w.people) if (person._pet && person._pet.tagName && !person.concealed && !inShow(person)) { person._pet._mine = person === me; pets.push(person._pet); }
    for (const a of w.people.concat(w.vendors, pets, w.tagged || [])) {
      if (!a.name && !a.tagName) continue;
      if (a.isPet && !petTagShows(a, me, now)) continue; // a companion's tag is light: none on mine, theirs only near or tapped
      if (a._homeHidden) continue; // inside a closed building (game/homestead/building-view.js): hidden from outside, so its tag is too
      if (a._crowdLite && !(a.chat && a.chat.until > now)) continue;
      const talking = !!(a.chat && a.chat.until > now);
      if (!talking && a.chat) a.chat = null;
      if (!talking && (a === me || inShow(a))) continue; // nobody labels themselves; mid action the action shows, not the name
      const d = a === me ? 0 : dist(a.g.position.x, a.g.position.z, p.x, p.z);
      if ((talking && d < BUBBLE_RANGE) || d < tagRange(NAME_TAG_RANGE)) list.push({ a, d, talking });
    }
    list.sort((u, v) => (v.talking - u.talking) || (u.d - v.d));
    const W = viewport.w, H = viewport.h, placed = [], shown = new Set(), near = new Set();
    const k = tagScale(camera);
    const cands = [];
    for (const { a, d, talking } of list) {
      near.add(a);
      v3.set(a.g.position.x, a.g.position.y + nameTagTop(a, a === me), a.g.position.z).project(camera);
      if (v3.z > 1 || v3.z < -1) continue;
      const h = headFor(a);
      const label = tagLabel(a, shownName);
      const text = talking ? a.chat.text : null;
      const key = `${label}\n${text}\n${!!(talking && a.chat.thought)}`;
      if (key !== h.key) {
        h.key = key;
        h.size = null; // measure again in pass 2
        if (a.isPet) { const [pn, pt] = petParts(a); h.name.replaceChildren(partSpan('pn', pn), partSpan('pt', pt)); } else setIconText(h.name, label);
        h.tag.classList.toggle('pet', !!a.isPet);
        h.bubble.hidden = !text; h.tag.hidden = !!text; // talking: only the bubble
        h.el.classList.toggle('talk', !!text);
        h.el.classList.toggle('thought', !!text && !!a.chat.thought);
        if (text) h.msg.replaceChildren(...iconText(' ' + text));
      }
      cands.push({ a, d, talking, h, sx: (v3.x + 1) / 2 * W, sy: (1 - v3.y) / 2 * H });
    }
    for (const c of cands) if (!c.h.size && c.h.el.hidden) c.h.el.hidden = false;
    for (const c of cands) if (!c.h.size) c.h.size = { w: c.h.el.offsetWidth || 50, h: c.h.el.offsetHeight || 16 };
    let names = 0;
    for (const { a, d, talking, h, sx, sy: y0 } of cands) {
      if (!talking && names >= NAME_TAG_MAX) continue;
      const hw = h.size.w * k, hh = h.size.h * k;
      const sy = y0;
      if (placed.some(r => Math.abs(r.x - sx) < (r.w + hw) / 2 + 2 && sy > r.y - r.h - 1 && sy - hh < r.y + 1)) continue; // covered: skip
      if (!talking) names++;
      placed.push({ x: sx, y: sy, w: hw, h: hh });
      a.headTop = sy - hh; // screen y over the tag or bubble: a reward pop (ui/sfx-text.js) rises from there
      const opacity = talking ? '1' : Math.min(a.isPet ? petTagFade(a, now) : 1, (tagRange(NAME_TAG_RANGE) - d) / 1.2).toFixed(2);
      const transform = `translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px) translate(-50%, -100%) scale(${k.toFixed(2)})`;
      if (h.opacity !== opacity) { h.opacity = opacity; h.el.style.opacity = opacity; }
      if (h.transform !== transform) { h.transform = transform; h.el.style.transform = transform; }
      if (h.el.hidden) h.el.hidden = false;
      shown.add(a);
    }
    heads.forEach((h, a) => {
      if (shown.has(a)) return;
      a.headTop = null;
      if (near.has(a)) { if (!h.el.hidden) h.el.hidden = true; return; }
      h.el.remove(); heads.delete(a);
    });
  }

  return { showScreen, setPrompt, updateNameTags };
}

/** A person doing a two-player action (duo_*) or riding / using a toy (zoo_*) — locally from busy, remotely from the server's act or link. */
function inShow(a) {
  const act = (a.busy && a.busy.act) || a.act;
  return !!((a.link && a.link.role) || (typeof act === 'string' && /^(duo_|zoo_)/.test(act)));
}

