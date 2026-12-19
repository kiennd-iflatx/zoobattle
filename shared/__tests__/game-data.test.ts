/**
 * game-data: one object merged from the per-domain fragments (shared/game-data/*.json), the arena's cards built
 * from the creature cards. The server's require and the client's import get the same object.
 */
const fs = require('fs');
const path = require('path');
const gameData = require('../game-data');
const { arenaCardsOf } = require('../creature-arena');
const { signatureArena } = require('../skill-lib');

const FRAG = path.join(__dirname, '../game-data');

describe('game-data', () => {
  const fragments = fs.readdirSync(FRAG).filter((f: string) => f.endsWith('.json'));

  it('every fragment is listed in game-data.ts', () => {
    const src = fs.readFileSync(path.join(__dirname, '../game-data.ts'), 'utf8');
    expect(fragments.filter((f: string) => !src.includes(`'./game-data/${f}'`))).toEqual([]);
  });

  it('every top-level section of every fragment is in the merged object, from its own fragment', () => {
    const owner: Record<string, string> = {};
    for (const f of fragments) {
      const sections = JSON.parse(fs.readFileSync(path.join(FRAG, f), 'utf8'));
      for (const k of Object.keys(sections)) {
        if (k === 'duelActs') { expect(Object.keys(gameData[k])).toEqual(expect.arrayContaining(Object.keys(sections[k]))); continue; } // (the shows: two fragments)
        expect([k, owner[k]]).toEqual([k, undefined]); // one section, one fragment
        owner[k] = f;
        expect(gameData[k]).toBeDefined();
      }
    }
  });

  it('the arena cards are built from the creature cards, never written by hand', () => {
    const SK = gameData.skills;
    expect(gameData.arena.species).toEqual(arenaCardsOf(gameData.creatures, { ...signatureArena(SK), ...SK.arenaSkills }));
    expect(Object.keys(gameData.arena.species).length).toBeGreaterThan(10);
  });

  it('the CommonJS entry is the ESM default export (one object both sides read, overlays included)', () => {
    expect(require('../game-data.js')).toBe(require('../game-data.ts').default);
  });
});

export {}; // a module, not a script: its consts do not clash with other test files in tsc
