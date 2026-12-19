/** The spend gate: every coin button is paid only when the purse holds the price; it says how much is missing. */
import fs from 'fs';
import path from 'path';
import { canAfford, missingOf } from '../ui/spend-rules.js';
import vi from '../../../shared/i18n/vi/spend.json';
import en from '../../../shared/i18n/en/spend.json';

const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

describe('spend gate rule', () => {
  it('pays only with enough coins; a free price always passes', () => {
    expect(canAfford(150000, 149999)).toBe(false);
    expect(canAfford(150000, 150000)).toBe(true);
    expect(canAfford(0, 0)).toBe(true);
    expect(canAfford(5, null)).toBe(false);
    expect(canAfford(5, undefined)).toBe(false);
  });
  it('counts what is missing', () => {
    expect(missingOf(150000, 100000)).toBe(50000);
    expect(missingOf(10, 10)).toBe(0);
    expect(missingOf(0, 0)).toBe(0);
  });
  it('has its hint in both languages', () => {
    expect(vi.missing).toMatch(/\{n\}/);
    expect(en.missing).toMatch(/\{n\}/);
  });
  it('is used by every coin button of the client (no own coin check left beside it)', () => {
    for (const f of ['ui/choice-button.js', 'game/home-friends/tease-card.js']) {
      expect(read(f)).toMatch(/spendBtn|gateSpend/);
    }
    expect(read('ui/wardrobe.js')).toMatch(/canAfford/); // (the wardrobe's buy button is the view's: dimmed, a press only flashes the missing coins; the glue checks the same rule again before it sends)
    expect(read('game/plaza/stall.js')).not.toMatch(/bag\.short/);
    // (the pen and the roof's flags draw through their views: the dimmed price + "short by" line is the view's, tested in pen-glue / flags-glue)
  });
});
