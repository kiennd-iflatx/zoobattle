// Replay: re-runs a saved list of tab messages through the gate + mock mind with a virtual
// clock, and prints every command the brain sends. Usage:
//   npm run brain:replay -- <file.jsonl> [--tail-sec 60] [--no-done] [--data dir]
// Each line is a tab message ({t:'hello'|'state'|'event', ...}); optional "dt" = ms after the
// previous line (default 1000). The fake tab answers every command with done ok:true.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { loadConfig } from './config.js';
import { Brain } from './brain.js';
import { MockMind } from './mind/mock.js';
import { readJsonl } from './util.js';

export async function replay(lines, { cfgOverrides = {}, tailSec = 60, autoDone = true, seed = 7, dataDir = null, start = Date.UTC(2026, 11, 19, 3, 0, 0) } = {}) {
  const data = dataDir || fs.mkdtempSync(path.join(os.tmpdir(), 'nana-replay-'));
  const cfg = loadConfig(undefined, { ...cfgOverrides, dataDir: data });
  let t = start;
  const now = () => t;
  const out = [];
  const brain = new Brain({ cfg, mind: new MockMind(cfg, { seed }), now, durable: true, seed });
  const pendingDone = [];
  brain.attach((cmd) => {
    out.push({ ms: t - start, cmd });
    if (autoDone) pendingDone.push({ at: t + doneDelay(cmd), id: cmd.id });
  });
  const advance = async (ms) => {
    const end = t + ms;
    while (t < end) {
      t = Math.min(end, t + 250);
      for (let i = pendingDone.length - 1; i >= 0; i -= 1) {
        if (pendingDone[i].at <= t) { brain.onMessage({ t: 'event', kind: 'done', id: pendingDone[i].id, ok: true }); pendingDone.splice(i, 1); }
      }
      await brain.step();
    }
  };
  for (const line of lines) {
    const { dt = 1000, ...msg } = line;
    await advance(dt);
    brain.onMessage(msg);
  }
  await advance(tailSec * 1000);
  return { out, brain, dataDir: data };
}

function doneDelay(cmd) {
  if (cmd.op === 'act') return (cmd.sec || 5) * 1000;
  if (cmd.op === 'goto') return 4000;
  return 300;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname);
if (isMain) {
  const args = process.argv.slice(2);
  const file = args.find((a) => !a.startsWith('--') && !/^\d+$/.test(a));
  if (!file) { console.error('usage: npm run brain:replay -- <events.jsonl> [--tail-sec N] [--no-done]'); process.exit(2); }
  const i = args.indexOf('--tail-sec');
  const d = args.indexOf('--data');
  const res = await replay(readJsonl(file), { tailSec: i >= 0 ? Number(args[i + 1]) : 60, autoDone: !args.includes('--no-done'), dataDir: d >= 0 ? path.resolve(args[d + 1]) : null });
  for (const { ms, cmd } of res.out) {
    const { t: _t, id: _id, ...rest } = cmd;
    console.log(`${(ms / 1000).toFixed(1).padStart(7)}s  ${JSON.stringify(rest)}`);
  }
  const says = res.out.filter((o) => o.cmd.op === 'say').length;
  console.log(`-- ${res.out.length} commands (${says} say), data in ${res.dataDir}`);
}
