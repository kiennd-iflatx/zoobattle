/** The plaza map's friend dots and the tap card ask Social.isFriendName: something must feed it the server's friend list. */
import fs from 'fs';
import path from 'path';
jest.mock('../network.js', () => ({ Network: { send() {}, on() {} } }));
const { Social } = require('../game/social.js');

describe('the friend names reach Social', () => {
  it('the friend list from the server is handed to Social (a trim once dropped this: no friend dot on the map)', () => {
    const src = fs.readFileSync(path.join(__dirname, '../game/home-friends/plugin.js'), 'utf8');
    expect(src).toMatch(/onFriendList[\s\S]{0,200}Social\.setFriends\(list\)/);
  });
  it('isFriendName matches by name, ignoring case and blanks', () => {
    Social.setFriends({ friends: [{ userId: 1, name: 'Nana' }], incoming: [], outgoing: [], max: 50 });
    expect(Social.isFriendName(' nana ')).toBe(true);
    expect(Social.isFriendName('Other')).toBe(false);
    Social.setFriends(null);
    expect(Social.isFriendName('Nana')).toBe(false);
  });
});
