import { countdownAt, focusFor, nearPets, cropRect, polaroidLayout, shotAngles, namesLine, dateLine, TIMELINE } from '../game/duo-photo-rules.js';

describe('duo photo rules', () => {
  test('countdown goes 3, 2, 1, cheese, then stops', () => {
    expect(countdownAt(100)).toBeNull();
    expect(countdownAt(TIMELINE.countFrom)).toBe('3');
    expect(countdownAt(TIMELINE.countFrom + TIMELINE.countStep)).toBe('2');
    expect(countdownAt(TIMELINE.countFrom + TIMELINE.countStep * 2)).toBe('1');
    expect(countdownAt(TIMELINE.cheeseAt)).toBe('cheese');
    expect(countdownAt(TIMELINE.shotAt)).toBeNull();
    expect(TIMELINE.cheeseAt).toBeLessThan(TIMELINE.shotAt);
    expect(TIMELINE.shotAt).toBeLessThan(TIMELINE.cardAt);
  });
  test('focus is the middle of the bodies with room round them', () => {
    const f = focusFor([{ x: 0, z: 0, y: 1 }, { x: 2, z: 0 }]);
    expect(f.x).toBe(1); expect(f.z).toBe(0); expect(f.y).toBeCloseTo(1.4);
    expect(f.fit.r).toBeCloseTo(1.7);
    expect(f.tilt).toBeGreaterThan(0);
  });
  test('a companion widens the frame', () => {
    const a = focusFor([{ x: 0, z: 0 }, { x: 1, z: 0 }]);
    const b = focusFor([{ x: 0, z: 0 }, { x: 1, z: 0 }, { x: 3, z: 2 }]);
    expect(b.fit.r).toBeGreaterThan(a.fit.r);
  });
  test('no bodies, no focus; bad numbers are skipped', () => {
    expect(focusFor([])).toBeNull();
    expect(focusFor([{ x: NaN, z: 0 }, { x: 4, z: 4 }]).x).toBe(4);
  });
  test('only close companions count', () => {
    const near = { x: 1, z: 1 }, far = { x: 30, z: 30 };
    expect(nearPets([near, far, null], [{ x: 0, z: 0 }])).toEqual([near]);
  });
  test('crop is centred and stays between 4:5 and 4:3', () => {
    const wide = cropRect(1920, 1080);
    expect(wide.aspect).toBeCloseTo(4 / 3, 2); expect(wide.sx).toBeGreaterThan(0); expect(wide.sy).toBe(0);
    const tall = cropRect(780, 1688);
    expect(tall.aspect).toBeCloseTo(0.8, 2); expect(tall.sw).toBe(780); expect(tall.sy).toBeGreaterThan(0);
    expect(cropRect(1000, 1000)).toMatchObject({ sx: 0, sy: 0, sw: 1000, sh: 1000 });
  });
  test('polaroid holds the picture inside its border', () => {
    const l = polaroidLayout(4 / 3, 1024);
    expect(l.w).toBe(1024);
    expect(l.photo.x * 2 + l.photo.w).toBe(1024);
    expect(l.photo.y + l.photo.h).toBeLessThan(l.names.y);
    expect(l.names.y).toBeLessThan(l.h);
    expect(l.stamp.x + l.stamp.w).toBeLessThanOrEqual(1024 - l.photo.x);
    expect(l.stamp.y + l.stamp.h).toBeLessThanOrEqual(l.h);
  });
  test('captions', () => {
    expect(namesLine('An', 'Bình')).toBe('An & Bình');
    expect(namesLine('x'.repeat(30), 'y')).toMatch(/…/);
    expect(dateLine(new Date(2026, 10, 9))).toBe('09/11/2026');
  });
  test('the shot looks from the side the camera is on, both facing it and turned in', () => {
    for (const axis of [0, 1, 2.5, -1.2]) for (const camYaw of [0.3, 2, -2.5]) {
      const r = shotAngles(axis, camYaw, 0);
      const cam = [Math.sin(r.yaw), Math.cos(r.yaw)];
      for (const h of r.headings) expect(Math.cos(h) * cam[0] + -Math.sin(h) * cam[1]).toBeCloseTo(1, 5);
      expect(cam[0] * Math.sin(camYaw) + cam[1] * Math.cos(camYaw)).toBeGreaterThan(-1e-9);
      // inward: a (at -axis) turns towards +axis, b the other way
      const t = shotAngles(axis, camYaw, 0.3);
      const fwd = h => [Math.cos(h), -Math.sin(h)], ax = [Math.cos(axis), -Math.sin(axis)];
      expect(fwd(t.headings[0])[0] * ax[0] + fwd(t.headings[0])[1] * ax[1]).toBeGreaterThan(0);
      expect(fwd(t.headings[1])[0] * ax[0] + fwd(t.headings[1])[1] * ax[1]).toBeLessThan(0);
    }
  });
});
