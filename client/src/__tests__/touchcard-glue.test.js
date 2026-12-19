/**
 * @jest-environment jsdom
 */
// The Sở Thú tap card glue (game/plaza/touch-card.js, used by game/plaza/zoo.js showCard) with the real view (ui/touchcard-view.js):
// the server's {op:'card'} answer becomes the view's data (the old rules of which button / note shows), and each of the
// three callbacks reaches the handler the old card's button called.
jest.mock('../ui2/ref.js', () => ({ panelRef: (root, name) => root.querySelector('[data-ui="' + name + '"]'), uiRef: () => null, uiRefAll: () => [], REF: {} }));
jest.mock('../ui-packs/loader.js', () => ({ loadFeature: () => Promise.resolve(), iconUrl: (n) => n, iconSprite: () => null }));
jest.mock('../i18n.js', () => ({ t: (k, p) => k + (p ? JSON.stringify(p) : ''), tn: (k, n) => k + n }));

const { createTouchCard, touchCardData } = require('../game/plaza/touch-card.js');
let deps, tc;
const model = { name: 'Minh' };
const info = (o = {}) => ({ agent: 7, model, who: 'p:7', name: 'Minh', face: document.createElement('canvas'), petName: '', ...o });
beforeEach(() => {
  document.body.replaceChildren();
  deps = { challenge: jest.fn(), openPair: jest.fn(() => true), addFriend: jest.fn(), tooFar: jest.fn(), close: jest.fn(() => tc.hide()) };
  tc = createTouchCard(deps);
});
const ui = (n) => document.querySelector(`[data-ui="${n}"]`);
const shown = () => !tc.host.hidden && !ui('touchcard').hidden;
const text = () => ui('touchcard').textContent;
const answer = (o = {}) => ({ op: 'card', agent: 7, canDuel: true, canFriend: true, vs: 'even', ...o });

describe('touch card glue: data from the server answer', () => {
  it('starts hidden (nothing shows before the answer); a person shows name, vs chip, beast line and the three buttons', () => {
    expect(tc.host.hidden).toBe(true);
    tc.show(answer({ pet: { id: 'x', s: 3 } }), info({ petName: 'Gấu' }));
    expect(shown()).toBe(true);
    expect(text()).toContain('Minh');
    expect(text()).toContain('plaza.vs_even');
    expect(text()).toContain('Gấu');
    expect(text()).toContain('★★★');
    for (const n of ['touchcard-challenge', 'touchcard-play', 'touchcard-friend']) expect(ui(n)).not.toBeNull();
  });
  it('a bot met today / a busy bot: a grey note in place of Thách đấu; a quiet person: the quiet note; a friend: no Kết bạn', () => {
    tc.show(answer({ bot: true, done: true }), info({ who: 'bot8' }));
    expect(ui('touchcard-challenge')).toBeNull();
    expect(text()).toContain('plaza.played');
    tc.show(answer({ bot: true, busy: true }), info({ who: 'bot8' }));
    expect(text()).toContain('plaza.botBusy');
    tc.show(answer({ quiet: true, canDuel: false }), info());
    expect(ui('touchcard-challenge')).toBeNull();
    expect(text()).toContain('plaza.quietTag');
    tc.show(answer({ friend: true, canFriend: false }), info());
    expect(ui('touchcard-friend')).toBeNull();
    expect(text()).toContain('plaza.friend');
    expect(ui('touchcard-challenge')).not.toBeNull();
  });
  it('the pure rules: a bot without an id cannot be challenged; stars clamp to 1..5; a bot is never marked a friend', () => {
    const base = { name: 'n', face: null, petName: 'p' };
    expect(touchCardData({ bot: true }, { ...base, who: undefined }).canChallenge).toBe(false);
    expect(touchCardData({ bot: true }, { ...base, who: 'b1' }).canChallenge).toBe(true);
    expect(touchCardData({ canDuel: false }, { ...base, who: 'p:1' }).canChallenge).toBe(false);
    expect(touchCardData({ pet: { s: 9 } }, { ...base, who: 'p:1' }).pet.stars).toBe(5);
    expect(touchCardData({ pet: { s: 0 } }, { ...base, who: 'p:1' }).pet.stars).toBe(1);
    expect(touchCardData({ bot: true, friend: true }, { ...base, who: 'b1' }).friend).toBe(false);
    expect(touchCardData({}, { ...base, who: 'p:1' }).pet).toBeNull();
  });
});

describe('touch card glue: every callback does what the old button did', () => {
  it('Thách đấu: challenge(who) with the duel id (p:<agent>, or the bot id); the host closes the card itself', () => {
    tc.show(answer(), info());
    ui('touchcard-challenge').click();
    expect(deps.challenge).toHaveBeenCalledWith('p:7');
    tc.show(answer({ bot: true }), info({ agent: 8, who: 'bot8' }));
    ui('touchcard-challenge').click();
    expect(deps.challenge).toHaveBeenLastCalledWith('bot8');
  });
  it('Chơi cùng near enough: openPair(model) then the card closes; too far: the toast, the card STAYS', () => {
    tc.show(answer(), info());
    ui('touchcard-play').click();
    expect(deps.openPair).toHaveBeenCalledWith(model);
    expect(deps.close).toHaveBeenCalledTimes(1);
    expect(shown()).toBe(false);
    deps.openPair.mockReturnValue(false);
    tc.show(answer(), info());
    ui('touchcard-play').click();
    expect(deps.tooFar).toHaveBeenCalledTimes(1);
    expect(deps.close).toHaveBeenCalledTimes(1);
    expect(shown()).toBe(true);
  });
  it('Kết bạn: addFriend(agent) then close', () => {
    tc.show(answer(), info());
    ui('touchcard-friend').click();
    expect(deps.addFriend).toHaveBeenCalledWith(7);
    expect(deps.close).toHaveBeenCalledTimes(1);
  });
  it('the head band (target 20): its title and a ✕ that closes the card, once per tap, and not while hidden', () => {
    tc.show(answer(), info());
    expect(text()).toContain('plaza.cardTitle');
    ui('touchcard-close').click();
    expect(deps.close).toHaveBeenCalledTimes(1);
    const x = ui('touchcard-close');
    expect(shown()).toBe(false);
    x.click();
    expect(deps.close).toHaveBeenCalledTimes(1);
  });
  it('hidden: no tap reaches the game (the card went while a finger was on a button)', () => {
    tc.show(answer(), info());
    const c = ui('touchcard-challenge'), p = ui('touchcard-play'), f = ui('touchcard-friend');
    tc.hide();
    expect(shown()).toBe(false);
    c.click(); p.click(); f.click();
    expect(deps.challenge).not.toHaveBeenCalled();
    expect(deps.openPair).not.toHaveBeenCalled();
    expect(deps.addFriend).not.toHaveBeenCalled();
  });
  it('a second answer replaces the first in the same card (one card); the same data written again changes nothing', () => {
    tc.show(answer(), info());
    tc.show(answer(), info({ agent: 9, name: 'Lan', who: 'p:9' }));
    expect(document.querySelectorAll('[data-ui="touchcard"]')).toHaveLength(1);
    expect(text()).toContain('Lan');
    ui('touchcard-friend').click();
    expect(deps.addFriend).toHaveBeenCalledWith(9);
    const face = document.createElement('canvas');
    tc.show(answer(), info({ face, name: 'Lan', who: 'p:9' }));
    const mo = new MutationObserver(() => {});
    mo.observe(ui('touchcard'), { subtree: true, childList: true, attributes: true, characterData: true });
    tc.show(answer(), info({ face, name: 'Lan', who: 'p:9' }));
    expect(mo.takeRecords()).toHaveLength(0);
    mo.disconnect();
  });
});
