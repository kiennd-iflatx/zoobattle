/**
 * The one action slot (docs/claude/resume-design.md step 3, client/src/game/games.js + ui/slot-rules.js + ui/game-hud.js):
 * the owner of the slot is the active game with the highest claim level; only the owner's main button, side buttons, keys and
 * camera count. Two games' buttons are never on the screen together, on touch and on desktop, on every size.
 */
import { Games, moveGate } from '../game/games.js';
import { slotKind } from '../ui/slot-rules.js';

let n = 0;
/** A fake game with an active control; `on.v` switches it. */
function fake(level, control = {}) {
  const on = { v: true }, id = `slot${++n}`, calls = [];
  Games.define({ id, order: 100, control: () => (on.v ? { level, ...control, __id: id } : null) });
  return { id, on, calls };
}

describe('Games: the owner of the slot is the active game with the highest level', () => {
  it('primary / skill / key / viewFocus / status come from the owner, whatever the order of definition', () => {
    const ambient = fake('ambient', { primary: () => ({ el: { tag: 'pad' } }), skill: () => { ambient.calls.push('skill'); }, onKey: () => { ambient.calls.push('key'); return true; }, viewFocus: () => ({ _w: 1 }), status: () => ({ tone: 'go' }) });
    const match = fake('match', { primary: () => ({ label: 'Skill' }), skill: () => { match.calls.push('skill'); }, onKey: () => { match.calls.push('key'); return true; }, viewFocus: () => ({ _m: 1 }), status: () => ({ tone: 'warn' }) });
    expect(Games.owner()).toBe(match.id);
    expect(Games.primary()).toEqual({ label: 'Skill' });
    expect(Games.status()).toEqual({ tone: 'warn' });
    expect(Games.viewFocus()).toEqual({ _m: 1 });
    expect(Games.skill()).toBe(true);
    expect(match.calls).toEqual(['skill']);
    expect(ambient.calls).toEqual([]);
    expect(Games.key('Space', true, false)).toBe(true);
    expect(match.calls).toEqual(['skill', 'key']);
    expect(ambient.calls).toEqual([]);
    match.on.v = false; // the match ends: the ambient game owns the slot again
    expect(Games.owner()).toBe(ambient.id);
    expect(Games.primary()).toEqual({ el: { tag: 'pad' } });
    expect(Games.viewFocus()).toEqual({ _w: 1 });
    ambient.on.v = false;
    expect(Games.owner()).toBeNull();
    expect(Games.primary()).toBeNull();
    expect(Games.viewFocus()).toBeNull();
  });

  it('a control with no level counts as a match (the games written before levels keep their place)', () => {
    const old = fake(undefined, { primary: () => ({ label: 'Old' }) });
    const amb = fake('ambient', { primary: () => ({ label: 'Amb' }) });
    expect(Games.primary()).toEqual({ label: 'Old' });
    old.on.v = false; amb.on.v = false;
  });

  it('side buttons: the owner\'s, then the core providers (the ride button), at most three, only while a game plays', () => {
    expect(Games.extras()).toBeNull(); // nobody plays: no slot
    const off = Games.addSide(() => ({ id: 'ride', label: 'Vút', run() {} }));
    expect(Games.extras()).toBeNull();
    const g = fake('match', { extras: () => [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }] });
    expect(Games.extras().map(x => x.id)).toEqual(['a', 'b', 'ride']);
    const off2 = Games.addSide(() => ({ id: 'more', label: 'M' }));
    expect(Games.extras().map(x => x.id)).toEqual(['a', 'b', 'ride']); // (three at most)
    off2(); off();
    expect(Games.extras().map(x => x.id)).toEqual(['a', 'b']);
    g.on.v = false;
  });

  it('a provider that answers null shows nothing', () => {
    const off = Games.addSide(() => null);
    const g = fake('match', {});
    expect(Games.extras()).toBeNull();
    g.on.v = false; off();
  });
});

describe('slotKind: what the HUD shows for the owner\'s main action', () => {
  const sizes = [['phone portrait', 390, 664, true], ['phone landscape', 844, 330, true], ['iPad portrait', 820, 1050, true], ['iPad landscape', 1180, 740, true], ['desktop', 1366, 768, false]];
  const race = { label: 'Skill', run() {} }, pad = { el: { tag: 'pad' } };
  it('a plain button is the thumb on compact screens only; an element button (Thú Hoang\'s pad) shows everywhere; nothing = nothing', () => {
    expect(slotKind(null, true)).toBeNull();
    expect(slotKind(race, true)).toBe('thumb');
    expect(slotKind(race, false)).toBeNull();   // (a desktop's own bar keeps it)
    expect(slotKind(pad, true)).toBe('el');
    expect(slotKind(pad, false)).toBe('el');
  });
  it.each(sizes)('%s: the race thumb and the Thú Hoang pad are never both shown (one owner, one answer)', (name, w, h, compact) => {
    const a = fake('match', { primary: () => race });
    const b = fake('ambient', { primary: () => pad });
    expect(['thumb', null]).toContain(slotKind(Games.primary(), compact)); // the match owns it: the pad is not asked at all
    a.on.v = false;
    expect(slotKind(Games.primary(), compact)).toBe('el'); // the match is over: the pad takes the corner
    b.on.v = false;
    expect(slotKind(Games.primary(), compact)).toBeNull();
    expect(w + h).toBeGreaterThan(0);
  });
});

describe('an ambient game (Thú Hoang) owns the slot but is not "playing" (review of steps 2-3)', () => {
  it('owner / primary / viewFocus / declared keys are its; playing / joined / focus / holdsKeys / extras are not', () => {
    const calls = { n: 0 };
    const wild = fake('ambient', { primary: () => ({ el: { tag: 'pad' } }), viewFocus: () => ({ _w: 1 }), holdsKeys: () => true, keys: ['Space', 'KeyE'], focus: true, frozen: () => true, extras: () => [{ id: 'x', label: 'X' }] });
    expect(Games.owner()).toBe(wild.id);
    expect(Games.primary()).toEqual({ el: { tag: 'pad' } });
    expect(Games.viewFocus()).toEqual({ _w: 1 });
    expect(Games.ownsKey('KeyE')).toBe(true);        // (only its declared keys)
    expect(Games.ownsKey('KeyW')).toBe(false);
    expect(Games.playing()).toBe(false);             // riders stay mounted, tourists stay, auto-walk, feed-toss and the HUD are not switched off
    expect(Games.joined()).toBe(false);
    expect(Games.focus()).toBe(false);
    expect(Games.holdsKeys()).toBe(false);           // (the global shortcuts keep working)
    expect(Games.extras()).toBeNull();
    expect(Games.activeId()).toBeNull();
    expect(moveGate(Games.controls(), 0)).toEqual({ act: undefined }); // (but nobody steers the fighter: frozen)
    void calls;
    wild.on.v = false;
    expect(Games.owner()).toBeNull();
  });

  it('a match claim over an ambient game: playing is true again and the match owns the slot', () => {
    const wild = fake('ambient', { primary: () => ({ el: { tag: 'pad' } }) });
    const race = fake('match', { primary: () => ({ label: 'Skill' }), holdsKeys: () => true });
    expect(Games.playing()).toBe(true);
    expect(Games.holdsKeys()).toBe(true);
    expect(Games.owner()).toBe(race.id);
    race.on.v = false;
    expect(Games.playing()).toBe(false);
    expect(Games.owner()).toBe(wild.id);
    wild.on.v = false;
  });

  it('nothing active: the owner answers null and each control is asked once (no list is built)', () => {
    let asked = 0;
    const id = `idle${++n}`;
    Games.define({ id, order: 100, control: () => { asked++; return null; } });
    asked = 0;
    expect(Games.owner()).toBeNull();
    expect(Games.primary()).toBeNull();
    expect(Games.viewFocus()).toBeNull();
    expect(asked).toBe(3);
  });
});

describe('Games: a hook that asks the registry again while it is iterated (review of steps 4-5)', () => {
  it('a key hook that switches another game off and asks owner(): the loop does not crash and still asks every game that was active when it began', () => {
    const asked = [];
    const b = fake('ambient', { onKey: () => { asked.push('b'); return true; } });
    const a = fake('match', { onKey: () => { asked.push('a'); b.on.v = false; Games.owner(); Games.primary(); return false; } });
    expect(() => Games.key('KeyX', true, false)).not.toThrow();
    expect(asked).toEqual(['a', 'b']);
    a.on.v = false;
    expect(Games.owner()).toBeNull();
  });
});

describe('the care moment and the corner (ui/care-hud.js, styles/features/care.css)', () => {
  it('while body.care-on runs, the slot thumb, the side buttons and a game\'s own slot button (data-slot-el) all hide', () => {
    const fs = require('fs'), path = require('path');
    const css = fs.readFileSync(path.join(__dirname, '../styles/features/care.css'), 'utf8');
    const rule = css.match(/body\.care-on :is\(([^)]*)\) \{ display: none !important; \}/);
    expect(rule).not.toBeNull();
    for (const s of ['.gameThumb', '.gameExtras', '[data-slot-el]']) expect(rule[1]).toContain(s);
    const hud = fs.readFileSync(path.join(__dirname, '../ui/game-hud.js'), 'utf8');
    expect(hud).toContain("setAttribute('data-slot-el'");
  });
});
