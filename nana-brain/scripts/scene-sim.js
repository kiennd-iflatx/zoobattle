// 24 h of the scene layer, fast-forward, offline (no key, no network): prints the numbers of SCENES-NOP.md.
// The mind behaves like the mock but each call is billed as a real Sonnet call of its kind (src/scene/sim.js EST_USAGE).
// Usage: node scripts/scene-sim.js [hours=24] [--seed N]
import { makeSim, CostedMind, EST_USAGE } from '../src/scene/sim.js';
import { callCost } from '../src/cost.js';

const args = process.argv.slice(2);
const hours = Number(args.find((a) => /^\d+$/.test(a))) || 24;
const si = args.indexOf('--seed');
const seed = si >= 0 ? Number(args[si + 1]) : 7;
const sim = makeSim({ mind: (cfg) => new CostedMind(cfg, { seed }), seed, stepMs: 500, start: new Date(2026, 11, 19, 6, 0, 0).getTime() });
const L = sim.brain.scenes;
await sim.start();
const viewers = ['Bin', 'Mia', 'Lan', 'Tú', 'Kha'];
const asks = ['Nana múa đi', 'làm bánh flan đi', 'Nana tưới luống bí nha', 'Nana đọc sách đi', 'Nana đi dạo đi', 'Nana làm bánh chuối đi'];
let chats = 0;
for (let m = 0; m < hours * 60; m += 5) {
  const h = new Date(sim.now()).getHours();
  if (m % 25 === 0 && h >= 8 && h < 23) { sim.chat(viewers[(m / 25) % 5], (m / 25) % 2 ? 'Nana đang làm gì vậy?' : 'hôm nay trời đẹp ghê'); chats += 1; }
  if (m % 120 === 60 && h >= 8 && h < 22) { sim.chat(viewers[(m / 120) % 5], asks[(m / 120) % asks.length]); chats += 1; }
  sim.weather = h >= 14 && h < 16 ? 'rain' : 'clear';
  await sim.advance(5 * 60e3);
}
const rows = L.history.rows;
const sigs = new Set(rows.map((r) => r.sig));
const idle = sim.maxIdle();
const model = sim.cfg.models.plan;
const per = Object.fromEntries(Object.entries(EST_USAGE).map(([k, u]) => [k, callCost(sim.cfg.prices, model, u)]));
const calls = Object.values(L.stats.calls).reduce((a, b) => a + b, 0);
const mins = rows.map((r) => (r.end - r.at) / 6e4).filter((x) => x > 0);
console.log(`simulated ${hours} h, ${chats} viewer lines, seed ${seed}`);
console.log(`scenes: ${rows.length} (unique: ${sigs.size}), length ${Math.min(...mins).toFixed(1)}-${Math.max(...mins).toFixed(1)} min, avg ${(mins.reduce((a, b) => a + b, 0) / mins.length).toFixed(1)} min`);
console.log(`kinds: ${JSON.stringify(rows.reduce((o, r) => ({ ...o, [r.kind]: (o[r.kind] || 0) + 1 }), {}))}`);
console.log(`longest stand-still: ${(idle.ms / 1000).toFixed(1)} s`);
console.log(`AI calls: ${JSON.stringify(L.stats.calls)} = ${calls} (${(calls / hours).toFixed(1)}/h)`);
console.log(`est. USD per call (${model}): ${Object.entries(per).map(([k, v]) => `${k} ${v.toFixed(4)}`).join(', ')}`);
console.log(`est. USD: ${L.stats.usd.toFixed(2)} total, ${(L.stats.usd / hours).toFixed(3)}/h (cap ${sim.cfg.budget.dailyUsd}/day)`);
console.log(`wishes: ${sim.brain.memory.wishes.map((w) => `${w.skill} ×${w.count}`).join('; ')}`);
console.log('a few scenes:');
for (const r of rows.filter((_, i) => i % Math.max(1, Math.floor(rows.length / 12)) === 0)) console.log(`  ${new Date(r.at).toTimeString().slice(0, 5)} ${r.title}${r.requestedBy ? ` (cho ${r.requestedBy})` : ''} ${r.result} ${Math.round((r.end - r.at) / 6e4)}'`);
