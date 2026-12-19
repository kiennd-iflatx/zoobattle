import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { loadLore, matchLore, parseLore } from '../src/lore.js';
import { BRAIN_DIR } from '../src/config.js';

const entries = loadLore(path.join(BRAIN_DIR, 'persona', 'lore'));

test('lore files load with keys', () => {
  assert.ok(entries.length >= 5);
  assert.ok(entries.every((e) => e.keys.length && e.content));
});

test('entries match by keyword, highest priority first', () => {
  const hit = matchLore(entries, 'Nana là bot hả? Nhà Nana có gà không?').map((e) => e.name);
  assert.equal(hit[0], 'ai-self');
  assert.ok(hit.includes('hens') && hit.includes('cabin'));
  assert.deepEqual(matchLore(entries, 'xyz qwerty'), []);
  assert.ok(!matchLore(entries, 'hôm nay').some((e) => e.name === 'pet'), 'ôm is not inside hôm');
  assert.ok(matchLore(entries, 'Nana ôm cún đi').some((e) => e.name === 'pet'));
});

test('short latin keys match whole words only, and the budget caps the total', () => {
  const e = [parseLore('a', 'keys: ai\n---\nAI lore'), parseLore('b', 'keys: rain\n---\n' + 'r'.repeat(100))];
  assert.equal(matchLore(e, 'said hello').length, 0);
  assert.equal(matchLore(e, 'are you an AI?').length, 1);
  assert.equal(matchLore(e, 'ai rain', 50).length, 1);
});
