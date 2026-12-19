/** #42: the Linh Thú beside the player in Sở Thú is not lost when the socket drops and rejoins the room (the server sends a pet row only when it changes). */
import fs from 'fs';
import path from 'path';

const zoo = fs.readFileSync(path.join(__dirname, '../game/plaza/zoo.js'), 'utf8');
describe('Sở Thú re-entry', () => {
  it('asks the server for the whole pet list on every entry (enter runs after a reconnect too)', () => {
    const enter = zoo.slice(zoo.indexOf('export const enter'));
    expect(enter).toMatch(/Network\.send\(MSG\.PLAZA, \{ op: 'pets' \}\)/);
  });
});
