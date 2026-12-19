import { stepsOffCamera } from '../game/off-camera.js';

describe('off camera: which animals keep their AI step', () => {
  const me = { g: { visible: true } };
  const seen = { g: { visible: true } }, unseen = { g: { visible: false } };

  test('a pen animal waits for the camera; a room event\'s animal never does', () => {
    expect(stepsOffCamera({}, me)).toBe(false);
    expect(stepsOffCamera({ _chaosEntity: true }, me)).toBe(true);
  });

  test('my own followers always follow (a teleport into a ring left them frozen out of view)', () => {
    expect(stepsOffCamera({ isPet: true, owner: me }, me)).toBe(true);
  });

  test('another player\'s followers step while that player is on camera, and wait with them off it', () => {
    expect(stepsOffCamera({ isPet: true, owner: seen }, me)).toBe(true);
    expect(stepsOffCamera({ isPet: true, owner: unseen }, me)).toBe(false);
    expect(stepsOffCamera({ isPet: true }, me)).toBe(false); // no owner: an ordinary animal
  });
});

describe('followers of a player drawn by the crowd batch (no visible model of its own)', () => {
  const { stepsOffCamera } = require('../game/off-camera.js');
  it('step off camera while their owner is on camera, wait while it is off camera', () => {
    const owner = { g: { visible: false }, _crowdInst: true, _onCam: true };
    expect(stepsOffCamera({ isPet: true, owner }, {})).toBe(true);
    owner._onCam = false;
    expect(stepsOffCamera({ isPet: true, owner }, {})).toBe(false);
    owner._onCam = true; owner.concealed = true;
    expect(stepsOffCamera({ isPet: true, owner }, {})).toBe(false);
  });
});
