/** announceLobby (ui/lobby-notice.js): a lobby notice that passes the rules reaches the screen as a toast. */
import { jest } from '@jest/globals';

const toast = jest.fn(), play = jest.fn();
jest.mock('../ui/hud.js', () => ({ UI: { toast: (...a) => toast(...a) } }));
jest.mock('../audio/sound.js', () => ({ Sound: { play: (...a) => play(...a) } }));
jest.mock('../game/newcomer.js', () => ({ Newcomer: { early: () => false } }));
jest.mock('../game/settings.js', () => ({ Settings: { get: k => (k === 'gameInvites' ? 'all' : null) } }));

const { announceLobby } = require('../ui/lobby-notice.js');

describe('announceLobby', () => {
  beforeEach(() => { toast.mockClear(); play.mockClear(); });
  test('shows the notice as a toast with a sound', () => {
    expect(announceLobby(true, { icon: '🏁', text: 'An mở sảnh đua thú!', game: 'race' })).toBe(true);
    expect(toast).toHaveBeenCalledTimes(1);
    expect(toast.mock.calls[0][0]).toContain('An mở sảnh đua thú!');
    expect(play).toHaveBeenCalled();
  });
  test('shows nothing when the server did not mark it for announcing', () => {
    expect(announceLobby(false, { icon: '🏁', text: 'x' })).toBe(false);
    expect(toast).not.toHaveBeenCalled();
  });
});
