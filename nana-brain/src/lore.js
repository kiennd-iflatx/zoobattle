// Lorebook: brain/persona/lore/*.md entries injected only when one of their keys appears.
// File shape:  keys: a, b, c  /  priority: N  /  ---  /  content
import fs from 'node:fs';
import path from 'node:path';
import { normalize } from './util.js';

export function parseLore(name, text) {
  const [head, ...rest] = text.split(/^---\s*$/m);
  const body = rest.join('---').trim();
  const keys = (head.match(/^keys:\s*(.+)$/mi)?.[1] || '').split(',').map((k) => normalize(k.trim())).filter(Boolean);
  const priority = Number(head.match(/^priority:\s*(\d+)/mi)?.[1] || 1);
  return { name, keys, priority, content: body };
}

export function loadLore(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter((f) => f.endsWith('.md')).sort()
    .map((f) => parseLore(f.replace(/\.md$/, ''), fs.readFileSync(path.join(dir, f), 'utf8')))
    .filter((e) => e.keys.length && e.content);
}

// Whole words only (Vietnamese letters count as letters), so "ôm" does not match "hôm".
function hasKey(text, key) {
  const k = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^|[^\\p{L}\\p{N}])${k}([^\\p{L}\\p{N}]|$)`, 'u').test(text);
}

// Returns the entries whose keys appear in the text, by priority, within a char budget.
export function matchLore(entries, text, budgetChars = 1500) {
  const n = normalize(text);
  const hits = entries.filter((e) => e.keys.some((k) => hasKey(n, k)))
    .sort((a, b) => b.priority - a.priority || a.name.localeCompare(b.name));
  const out = [];
  let used = 0;
  for (const e of hits) {
    if (used + e.content.length > budgetChars) continue;
    out.push(e);
    used += e.content.length;
  }
  return out;
}
