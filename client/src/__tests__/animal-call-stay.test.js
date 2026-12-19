/** ai.js callAnimal(a, stay): the newcomer chain's pet step calls an animal over and it keeps by the player. */
jest.mock('../game/ambience.js', () => ({ adjustBehavior: (a, w) => w, sleepChance: () => 0, swimPace: () => 1, swimRestStretch: () => 1 }));
import { AnimalAI, setAnimalSocial } from '../game/ai.js';

const player = { x: 0, z: 0 };
setAnimalSocial({ socialIntent: () => 'flee', playerPosition: () => player }); // a shy animal: left alone it runs off

function animal(x) {
  return {
    g: { position: { x, y: 0, z: 0 } }, heading: Math.PI, speed: 1.5, turn: 6, r: 0.5, s: 1, state: 'idle', timer: 1,
    sp: { x1: -20, x2: 20, z1: -20, z2: 20, y: 0, agents: [], obst: [] }, def: { behavior: () => [['idle', 1]] },
  };
}
const run = (a, sec) => { for (let t = 0; t < sec; t += 0.05) AnimalAI.update(a, 0.05); };

test('called with a stay, it comes over and keeps by the player instead of shying off', () => {
  const a = animal(8);
  AnimalAI.callAnimal(a, 25);
  run(a, 6);
  expect(Math.hypot(a.g.position.x, a.g.position.z)).toBeLessThan(2);
  run(a, 14); // past greet + attentive's own time
  expect(a.state).toBe('attentive');
  expect(Math.hypot(a.g.position.x, a.g.position.z)).toBeLessThan(2);
});

test('the plain call (the wave) still lets it go about its business afterwards', () => {
  const a = animal(8);
  AnimalAI.callAnimal(a);
  run(a, 20);
  expect(a.state).not.toBe('attentive');
});
