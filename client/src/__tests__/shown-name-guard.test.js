// A person's name reaches the screen through shownName() (the guest prefix is localised); raw uses of these person fields are a bug.
const fs = require('fs');
const path = require('path');

const FILES = ['ui/player-icons.js', 'game/home-friends/pieces.js', 'game/race/panel.js', 'game/lane-race/panel.js'];
const RAW = /(\bpl\.name|hovered\.name|keyTarget\(\)\.name|organizer\.name|\br\.name|\bf\.name)/;

describe('person names are shown through shownName', () => {
  for (const f of FILES) {
    it(f, () => {
      const lines = fs.readFileSync(path.join(__dirname, '..', f), 'utf8').split('\n');
      const bad = [];
      lines.forEach((ln, i) => {
        if (!RAW.test(ln) || ln.includes('shownName')) return;
        if (/isFriendName|\{ name: pl\.name \}|nemesis|\.mount\b|userId|\bf\.name \}/.test(ln)) return; // ids, params of t() (t() localises *name params)
        bad.push(`${f}:${i + 1}: ${ln.trim()}`);
      });
      expect(bad).toEqual([]);
    });
  }
});
