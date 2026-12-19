/**
 * @jest-environment jsdom
 */
// The controls glue (ui/controls-glue.js, toss-button.js, ride-skill-button.js) with the real view (ui/controls-view.js): every
// callback of the view reaches the same move the old #prompt / .duel-btn / Ném / ride button made.
jest.mock('../ui2/ref.js', () => ({ panelRef: () => null, uiRef: () => null, uiRefAll: () => [], REF: {} }));
jest.mock('../ui-packs/loader.js', () => ({ loadFeature: () => Promise.resolve(), iconUrl: (n) => n, iconSprite: () => null }));
jest.mock('../i18n.js', () => ({ t: (k, p) => k + (p ? JSON.stringify(p) : ''), tn: (k, n) => k + n }));
const mockProfile = { state: { level: 1 }, subs: [], on(fn) { this.subs.push(fn); } };
jest.mock('../game/profile-state.js', () => ({ Profile: mockProfile }));
jest.mock('../ui/icons.js', () => ({
  itemIcon: (id) => { const s = document.createElement('i'); s.dataset.item = id; return s; },
  pixelIcon: (name) => { const s = document.createElement('i'); s.dataset.pix = name; return s; },
}));
jest.mock('../game/games.js', () => ({ Games: { addSide() {}, playing: () => false } }));
jest.mock('../ui/screen.js', () => ({ DESKTOP: { matches: false } }));

let Controls, syncToss, nudgeToss, onTossGesture, syncRideSkill, onRideSkillPress;
beforeAll(() => {
  window.requestAnimationFrame = () => 0; // (the test flushes by hand)
  document.body.classList.add('ingame');
  document.documentElement.classList.add('hud-touch');
  ({ Controls } = require('../ui/controls-glue.js'));
  ({ syncToss, nudgeToss, onTossGesture } = require('../ui/toss-button.js'));
  ({ syncRideSkill, onRideSkillPress } = require('../ui/ride-skill-button.js'));
});

const q = (name) => document.querySelector(`[data-ui="${name}"]`);
const ptr = (el, type, x = 0, y = 0) => {
  const e = new Event(type, { bubbles: true, cancelable: true });
  Object.assign(e, { pointerId: 1, clientX: x, clientY: y, button: 0 });
  el.dispatchEvent(e);
};
const food = { item: 'apple', count: 3, food: 'apple', species: 'fox', aiming: false };

describe('controls glue', () => {
  it('hunt: a tap runs the game\'s loader, ignored while busy; hidden away from the game', () => {
    const hunt = jest.fn();
    Controls.onHunt(hunt);
    Controls.flush();
    q('ctl-hunt').click();
    expect(hunt).toHaveBeenCalledTimes(1);
    Controls.setHuntBusy(true);
    Controls.flush();
    q('ctl-hunt').click();
    expect(hunt).toHaveBeenCalledTimes(1); // (double tap while the hunt screen loads)
    Controls.setHuntBusy(false);
    document.body.classList.add('care-on');
    Controls.flush();
    expect(q('ctl-hunt').closest('.ctl-slot').hidden).toBe(true); // (a care moment owns the corner)
    expect(q('ctl-cluster').hidden).toBe(true); // (the empty box must not sit on the stroke button)
    document.body.classList.remove('care-on');
    Controls.flush();
    expect(q('ctl-hunt').closest('.ctl-slot').hidden).toBe(false);
    expect(q('ctl-cluster').hidden).toBe(false);
  });

  it('the goal chip opens the map only for a chest and does not press the hunt button', () => {
    const hunt = jest.fn(), goal = jest.fn();
    Controls.onHunt(hunt);
    Controls.setHuntGoal('2 stars to the chest', goal);
    Controls.flush();
    q('ctl-hunt-goal').click();
    expect(goal).toHaveBeenCalledTimes(1);
    expect(hunt).not.toHaveBeenCalled();
    Controls.setHuntGoal('Region 1/5', null); // (not a chest: just text)
    Controls.flush();
    expect(q('ctl-hunt-goal').getAttribute('role')).toBeNull();
  });

  it('interact: active runs the action, idle does nothing, the words come from the game', () => {
    const act = jest.fn();
    Controls.onInteract(act);
    Controls.setPrompt('Pet the hen');
    Controls.flush();
    q('ctl-interact').click();
    expect(act).toHaveBeenCalledTimes(1);
    expect(document.querySelector('.ctl-say-text').textContent).toBe('Pet the hen');
    Controls.setPrompt(null);
    Controls.flush();
    q('ctl-interact').click();
    expect(act).toHaveBeenCalledTimes(1);
    expect(q('ctl-interact').getAttribute('aria-disabled')).toBe('true');
    Controls.setPrompt('Sit', true); // (there, but not now)
    Controls.flush();
    q('ctl-interact').click();
    expect(act).toHaveBeenCalledTimes(1);
  });

  it('interact: the plank shows a short word (<= 12), the full label is the name', () => {
    Controls.onInteract(jest.fn());
    Controls.setPrompt('Enter pen · can upgrade', false, 'linh_pen');
    Controls.flush();
    expect(document.querySelector('.ctl-say-text').textContent).toBe('play.plank.pen');
    expect(q('ctl-interact').getAttribute('aria-label')).toBe('Enter pen · can upgrade');
    Controls.setPrompt('Ride Fluffy the Magnificent', false, 'ride_linh'); // (a dynamic name: first words that fit)
    Controls.flush();
    expect(document.querySelector('.ctl-say-text').textContent).toBe('Ride Fluffy');
    Controls.setPrompt('Vào Chuồng Linh Thú · nâng được'); // (no kind: the words before the dot)
    Controls.flush();
    expect(document.querySelector('.ctl-say-text').textContent).toBe('Vào Chuồng');
    Controls.setPrompt('Supercalifragilistic');
    Controls.flush();
    expect(document.querySelector('.ctl-say-text').textContent.length).toBeLessThanOrEqual(12);
  });

  it('ONE plank for every control word (15b/c/d): the Space word, short or long, and the side button\'s word are the same wood plank part, never the ring art\'s painted one', () => {
    const fs = require('fs'), path = require('path');
    for (const label of ['Sit', 'Ride Fluffy the Magnificent']) {
      Controls.setPrompt(label, false, null);
      Controls.flush();
      const word = document.querySelector('.ctl-say-text');
      expect(word.classList.contains('ctl-plank')).toBe(true);
      expect(document.querySelector('.ctl-say').hasAttribute('data-wide')).toBe(false); // (no short / long split any more)
    }
    expect(document.querySelector('.ctl-ridename').classList.contains('ctl-plank')).toBe(true);
    const css = fs.readFileSync(path.join(__dirname, '../ui-packs/v1/features/controls.css'), 'utf8');
    // the plank's bottom stays on screen: the cluster is lifted by how far the plank hangs below it
    expect(css).toMatch(/--ctl-plank-over:/);
    expect(css).toMatch(/\.ctl-cluster \{ margin-bottom: var\(--ctl-plank-over\); \}/);
    expect(css).not.toMatch(/\.ctl-say\[data-wide\]/);
  });

  it('Ném: down / move / up / cancel reach the toss handlers (also at count 0), the "+" shows at 0, nudge shakes it', () => {
    const h = { down: jest.fn(), move: jest.fn(), up: jest.fn(), cancel: jest.fn() };
    onTossGesture(h);
    syncToss(food, true);
    Controls.flush();
    const b = q('ctl-throw');
    ptr(b, 'pointerdown', 10, 10);
    ptr(b, 'pointermove', 30, 5);
    ptr(b, 'pointerup', 40, 0);
    expect(h.down).toHaveBeenCalledTimes(1);
    expect(h.move).toHaveBeenCalledWith(20, -5);
    expect(h.up).toHaveBeenCalledWith(30, -10);
    ptr(b, 'pointerdown', 0, 0);
    ptr(b, 'pointercancel');
    expect(h.cancel).toHaveBeenCalledTimes(1);
    expect(b.querySelector('.ui-count').textContent).toBe('3');
    syncToss({ ...food, count: 0 }, true);
    Controls.flush();
    expect(b.querySelector('.ui-count').textContent).toBe('+');
    ptr(b, 'pointerdown');
    ptr(b, 'pointerup');
    expect(h.down).toHaveBeenCalledTimes(3); // (a tap at count 0 still reaches the game: it shows the hint)
    nudgeToss();
    expect(q('ctl-throw').closest('.ctl-slot').classList.contains('ctl-nope')).toBe(true);
    syncToss(null);
    Controls.flush();
    expect(b.hidden).toBe(true);
  });

  it('the ride skill takes Ném\'s place, a press runs the skill, a cooling one does nothing', () => {
    const press = jest.fn();
    onRideSkillPress(press);
    syncToss(food, true);
    syncRideSkill({ skill: 'dash', ready: true, left: 0, frac: 0 }, 'E');
    Controls.flush();
    expect(q('ctl-throw').hidden).toBe(true); // (never both)
    q('ctl-ride').click();
    expect(press).toHaveBeenCalledTimes(1);
    syncRideSkill({ skill: 'dash', ready: false, left: 2.2, frac: 0.6 }, 'E');
    Controls.flush();
    q('ctl-ride').click();
    expect(press).toHaveBeenCalledTimes(1);
    syncRideSkill(null);
    syncToss(null);
    Controls.flush();
  });

  it('the joystick: the view gives the three nodes, the game turns the base on and off', () => {
    const { zone, base, knob } = Controls.joy;
    expect(zone.contains(base) && base.contains(knob)).toBe(true);
    Controls.setJoyActive(true);
    Controls.flush();
    expect(base.classList.contains('ctl-on')).toBe(true);
    knob.style.transform = 'translate(5px, 5px)'; // (the game moves the knob itself: the view leaves it alone)
    Controls.flush();
    expect(knob.style.transform).toBe('translate(5px, 5px)');
    Controls.setJoyActive(false);
    Controls.flush();
    expect(base.classList.contains('ctl-on')).toBe(false);
    document.documentElement.classList.remove('hud-touch'); // (a mouse: no stick)
    Controls.flush();
    expect(zone.hidden).toBe(true);
  });

  it('the same data again writes nothing to the page', () => {
    Controls.setPrompt('Pet the hen');
    syncToss(food, true);
    Controls.flush();
    const mo = new MutationObserver(() => {});
    mo.observe(document.body, { subtree: true, childList: true, attributes: true, characterData: true });
    Controls.setPrompt('Pet the hen');
    syncToss({ ...food }, true);
    Controls.flush();
    Controls.flush();
    expect(mo.takeRecords().length).toBe(0);
    mo.disconnect();
  });
});
