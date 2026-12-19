/** @jest-environment jsdom */
/**
 * The Cloud race skill on a touch screen (batch 4, item 31): the skill goes to the game's THUMB button (ui/game-hud.js, fed by the owner's
 * Games.primary()), because body.game-thumb hides the race's own skill meter (.lr-skill). It was LOST: the button was built and shown but
 * nothing styled it (the old actions.css rules went with the old HUD), so it sat as a bare 120 x 24 default button in the top-left corner.
 * This drives the REAL game-hud + Games modules with the real lane-race `primary` entry shape, and reads the real stylesheet.
 */
jest.mock('../i18n.js', () => ({ t: (k) => k, tn: (k) => k }));
jest.mock('../game/player.js', () => ({ app: { screen: 'game' } }));
jest.mock('../game/settings.js', () => ({ Settings: { get: () => false } }));
jest.mock('../ui/icons.js', () => ({ setIconText: (n, t) => { n.textContent = t; } }));
jest.mock('../ui/big-word.js', () => ({ claimBigWord: () => true, releaseBigWord: () => {} }));
const fs = require('fs');
const path = require('path');

describe('game thumb button (Cloud race skill on touch)', () => {
  let Games, ran, fill;
  beforeAll(async () => {
    window.matchMedia = window.matchMedia || ((q) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }));
    document.documentElement.className = 'scr-phone hud-touch';
    document.body.className = 'ingame';
    ({ Games } = await import('../game/games.js'));
    ran = 0; fill = 0;
    // the shape of game/lane-race/index.js `control.primary`: { label, sub, ready (0..1), on, run }
    Games.define({ id: 'thumbtest', order: 1, control: () => ({ level: 'match', primary: () => ({ label: 'S', sub: 'Skill', ready: fill, on: fill >= 1, run: () => { ran++; } }) }) });
    await import('../ui/game-hud.js');
  });

  const sync = () => new Promise((r) => setTimeout(r, 250));

  it('the thumb button shows with the skill word and its fill while the charge builds, glows when ready, and a tap runs the skill', async () => {
    const thumb = document.querySelector('.gameThumb');
    expect(thumb).not.toBeNull();
    fill = 0.25; await sync();
    expect(thumb.hidden).toBe(false);
    expect(document.body.classList.contains('game-thumb')).toBe(true);
    expect(thumb.querySelector('.gt-fill').style.height).toBe('75%'); // 1 - ready
    expect(thumb.classList.contains('cooling')).toBe(true);
    expect(thumb.textContent).toContain('Skill');
    fill = 1; await sync();
    expect(thumb.classList.contains('on')).toBe(true);
    thumb.click();
    expect(ran).toBe(1);
  });

  it('the stylesheet gives the thumb button a round fixed face in the Space ring corner, with the cooling fill and the ready glow', () => {
    const css = fs.readFileSync(path.join(__dirname, '../styles/features/games/compact.css'), 'utf8');
    const rule = css.match(/\.gameThumb \{([^}]*)\}/);
    expect(rule).not.toBeNull();
    expect(rule[1]).toMatch(/position:\s*fixed/);
    expect(rule[1]).toMatch(/border-radius:\s*50%/);
    expect(rule[1]).toMatch(/bottom:[^;]*--ui-safe-bottom/);
    expect(css).toMatch(/\.gameThumb \.gt-fill/);
    expect(css).toMatch(/\.gameThumb\.on \{/);
  });
});
