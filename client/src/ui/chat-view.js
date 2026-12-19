/**
 * Chat with a friend (target 11, contract 11). Pure view: no game, network, sound or storage.
 * A page of the Friends side panel: header ‹ back · friend's name · ✕, the body is the message column
 * (oldest first, kept scrolled to the bottom), the foot holds the 11 ready phrases and the composer.
 * Texts come from `t` (labels) and from the data (name, phrase texts, placeholder, `ago`), every action
 * goes out through a callback. The field's text, caret and focus belong to the input: update() never touches them.
 *
 * createChatView({ t, tn, icon, back, close, sayPhrase, sendTyped }) -> { el, update(data), destroy() }
 */
import { panel } from '../ui2/panel.js';
import { button } from '../ui2/button.js';
import { field as fieldCtl } from '../ui2/controls.js';
import { empty as emptyMark } from '../ui2/kit.js';
import { setAttr } from '../ui2/live.js';
import { loadFeature } from '../ui-packs/loader.js';
import { el } from '../ui2/dom.js';
import { line } from '../ui2/widgets.js';
import { bubble, chipRow } from '../ui2/parts.js';

export function createChatView({ t, tn, icon, back, close, sayPhrase, sendTyped }) {
  void tn;
  const fire = (fn, ...args) => { if (typeof fn === 'function') fn(...args); };
  const pic = (name) => (typeof icon === 'function' && name ? icon(name) : null);

  /* Body: the message column. role=log so new lines are read out. */
  const msgs = el('div', 'ui-list');
  msgs.setAttribute('role', 'log');
  setAttr(msgs, 'data-ui', 'chat-msgs');
  const empty = emptyMark({});

  /* Foot: the 11 ready phrases, then the composer (text field + Send). */
  const phraseRow = chipRow({ ui: 'chat-phrases' });
  const phrases = phraseRow.el;
  const form = el('form', 'ui-stack');
  form.noValidate = true;
  form.setAttribute('autocomplete', 'off');
  const fieldView = fieldCtl({ ui: 'chat-field', enterHint: 'send', onEnter: () => submit() });
  const field = fieldView.el;

  /* Sends what is typed. The game trims and ignores an empty text; the field is cleared at once when
     something was sent, so a second tap on Send finds it empty. */
  function submit() {
    const text = field.value;
    fire(sendTyped, text);
    if (text.trim() && field.value === text) field.value = '';
  }
  const send = button(t('friends.send'), {
    kind: 'primary', ui: 'chat-send', act: 'send', onClick: submit,
  });
  /* the field takes the line's label column, Send its control: side by side */
  const compose = line({ label: '', control: send.el });
  compose.querySelector('.ui-line-label').append(field);
  form.append(compose);
  const onSubmit = (e) => { e.preventDefault(); submit(); };
  /* A tap on Send while typing keeps the focus (and the phone keyboard) in the field. */
  const keepFocus = (e) => {
    if (document.activeElement === field && send.el.contains(e.target)) e.preventDefault();
  };
  form.addEventListener('submit', onSubmit);
  form.addEventListener('pointerdown', keepFocus);

  const foot = el('div', 'ui-list');
  foot.append(phrases, form);

  const shell = {
    kind: 'side',
    ui: 'chat',
    closeUi: 'chat-close',
    title: t('friends.title'),
    backLabel: t('friends.back'),
    closeLabel: t('friends.close'),
    onBack: () => fire(back),
    onClose: () => fire(close),
    body: [msgs],
    foot: [foot],
  };
  const frame = panel(shell);
  const body = frame.bodyEl;

  /* Always show the newest line: after a redraw that changed the list, and when the body changes size
     (first open, soft keyboard, rotation). */
  const toBottom = () => {
    const end = body.scrollHeight - body.clientHeight;
    if (end > 0 && body.scrollTop !== end) body.scrollTop = end;
  };
  let ro = null;
  if (typeof ResizeObserver !== 'undefined') {
    ro = new ResizeObserver(toBottom);
    ro.observe(body);
    ro.observe(msgs);
  }

  loadFeature('chat').catch(() => {});

  /* ---- phrase buttons, keyed by phrase id ---- */
  const tiles = new Map();
  function renderPhrases(list) {
    const seen = new Set();
    const order = [];
    list.forEach((p) => {
      if (!p || p.id == null) return;
      const id = String(p.id);
      seen.add(id);
      let tile = tiles.get(id);
      if (!tile) { tile = { view: button({ label: '-' }), icon: null, ico: null }; tiles.set(id, tile); }
      if (tile.icon !== (p.icon || null)) { tile.icon = p.icon || null; tile.ico = pic(tile.icon); }
      tile.view.update({ kind: 'secondary', label: p.text || '-', icon: tile.ico, act: 'phrase', id, onClick: () => fire(sayPhrase, id) });
      order.push(tile.view.el);
    });
    for (const [id, tile] of tiles) {
      if (!seen.has(id)) tiles.delete(id);
    }
    phraseRow.update({ ui: 'chat-phrases', scroll: true, items: order });
  }

  /* ---- message rows, keyed by id (or time + side + content when the game sends no id) ---- */
  const rows = new Map();
  function messageRow() {
    const m = bubble({});
    return { m, el: m.el, body: m.el.firstChild, icon: null, node: null };
  }
  function renderRow(r, m, byPhrase) {
    let iconName = null;
    let words = '';
    if (m.phrase) {
      const p = byPhrase.get(String(m.phrase));
      iconName = m.phraseIcon || (p && p.icon) || null;
      words = m.phraseText || (p && p.text) || m.text || '';
    } else words = m.text || '';
    if (r.icon !== iconName) { r.icon = iconName; r.node = pic(iconName); }
    r.m.update({ mine: !!m.mine, text: words, tail: true, icon: r.node });
    setAttr(r.body, 'title', m.ago || null);
  }
  function renderMessages(list, byPhrase) {
    const seen = new Set();
    const keys = [];
    const count = new Map();
    let at = 0;
    for (const m of list) {
      if (!m || typeof m !== 'object') continue;
      let key;
      if (m.id != null) key = 'i' + m.id;
      else {
        const base = [m.at, m.mine ? 1 : 0, m.phrase || '', m.text || ''].join('\u0001');
        const n = (count.get(base) || 0) + 1;
        count.set(base, n);
        key = base + '\u0002' + n;
      }
      seen.add(key);
      keys.push(key);
      let r = rows.get(key);
      if (!r) { r = messageRow(); rows.set(key, r); }
      renderRow(r, m, byPhrase);
      if (msgs.children[at] !== r.el) msgs.insertBefore(r.el, msgs.children[at] || null);
      at++;
    }
    for (const [key, r] of rows) {
      if (!seen.has(key)) { r.el.remove(); rows.delete(key); }
    }
    return keys.join('\u0003');
  }

  let lastName = null;
  let lastSig = null;
  let lastLoaded = null;

  function update(data) {
    const d = data && typeof data === 'object' ? data : {};
    const name = d.friendName == null ? '' : String(d.friendName);

    if (name !== lastName) {
      lastName = name;
      frame.update({ ...shell, title: name || t('friends.title') });
    }

    const plist = Array.isArray(d.phrases) ? d.phrases : [];
    renderPhrases(plist);
    const byPhrase = new Map();
    for (const p of plist) if (p && p.id != null) byPhrase.set(String(p.id), p);

    const max = Number(d.maxLength);
    fieldView.update({
      ui: 'chat-field', enterHint: 'send', onEnter: () => submit(),
      placeholder: d.placeholder || null, label: d.placeholder || t('friends.send'),
      maxLength: Number.isFinite(max) && max > 0 ? max : 0,
    });

    /* Not loaded yet: an empty body, no empty-state text. Loaded with no line: the hello hint. */
    const loaded = !!d.loaded;
    const list = loaded && Array.isArray(d.messages) ? d.messages : [];
    const sig = renderMessages(list, byPhrase);
    const changed = loaded !== lastLoaded || sig !== lastSig;
    lastLoaded = loaded;
    lastSig = sig;
    if (loaded && list.length === 0) {
      empty.update({ text: t('friends.sayFirst', { name }) });
      if (empty.el.parentNode !== msgs) msgs.append(empty.el);
    } else if (empty.el.parentNode) empty.el.remove();
    if (changed) toBottom();
  }

  function destroy() {
    if (ro) ro.disconnect();
    ro = null;
    form.removeEventListener('submit', onSubmit);
    form.removeEventListener('pointerdown', keepFocus);
    frame.destroy();
  }

  return { el: frame.el, update, destroy };
}
