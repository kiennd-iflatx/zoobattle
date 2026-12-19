/* Gallery demo of the shared time bar (?screen=kit7-timebar, &v=0 full / 1 half / 2 running 15 s / 3 three rows). Dev only. */
import { node } from '../live.js';
import { card } from '../card.js';
import { timebar } from '../widgets.js';
import { button } from '../button.js';
import { registerScreen, variant } from './mount.js';

/** The card grows to its content in the demo (the host would give it a box). */
const held = (c) => { const n = node(c); n.style.cssText = 'width:min(100%,calc(var(--ui-space-1) * 98));height:max-content;max-height:none'; return n; };

const row = (cap, bar) => {
  const w = document.createElement('div');
  w.style.cssText = 'display:flex;flex-direction:column;gap:var(--ui-gap-1)';
  const c = document.createElement('div');
  c.textContent = cap;
  w.append(c, node(bar));
  return w;
};

function timebarDemo(v = variant()) {
  const full = timebar({ value: 1, label: 'Full' });
  const half = timebar({ value: 0.5, label: 'Half' });
  const run = timebar({ value: 1, drain: 15000, label: 'Running' });
  const bars = [[full], [half], [run], [full, half, run]][v] || [full];
  const body = document.createElement('div');
  body.style.cssText = 'display:flex;flex-direction:column;gap:var(--ui-gap-2)';
  const caps = { Full: 'Full, no drain (no seconds)', Half: 'Half, no drain', Running: 'Running 15 s' };
  for (const b of bars) body.append(row(caps[b.el.getAttribute('aria-label')], b));
  return held(card({ title: 'Time bar', content: [body] }));
}
registerScreen('kit7-timebar', timebarDemo);

/* kit7-challenge: the bar as the challenge card (design 21) uses it: bigger track, 15 s running, under two buttons. */
function challengeDemo() {
  const bar = timebar({ value: 1, drain: 15000, label: 'Time' });
  const bw = document.createElement('div');
  bw.style.cssText = '--ui-timebar-h:calc(var(--ui-space-1) * 3.5)';
  bw.append(node(bar));
  const acts = document.createElement('div');
  acts.style.cssText = 'display:flex;gap:var(--ui-gap-1)';
  acts.append(node(button({ label: 'Later', kind: 'secondary', onClick() {} })), node(button({ label: 'Duel', kind: 'primary', onClick() {} })));
  const body = document.createElement('div');
  body.style.cssText = 'display:flex;flex-direction:column;gap:var(--ui-gap-1)';
  body.append('Bo challenges you to a card duel!', acts, bw);
  return held(card({ title: 'Challenge', content: [body] }));
}
registerScreen('kit7-challenge', challengeDemo);
