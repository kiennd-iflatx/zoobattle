/** The wardrobe's tile pictures never compete with the live figure: none while the grid scrolls, one a frame on a weak device, one readback buffer a plate. */
import { paintsNow, readBuffer, dimColour, settle, dropPicture } from '../ui/wardrobe-paint.js';

test('no picture is painted while the grid is scrolling', () => {
  expect(paintsNow(1000, 1150, false, 2)).toBe(0);
  expect(paintsNow(1000, 1150, true, 2)).toBe(0);
  expect(paintsNow(1150, 1150, false, 2)).toBe(2);
});

test('a weak device paints at most one picture a frame, a strong one every free plate', () => {
  expect(paintsNow(2000, 0, true, 2)).toBe(1);
  expect(paintsNow(2000, 0, true, 0)).toBe(0);
  expect(paintsNow(2000, 0, false, 2)).toBe(2);
});

test('a plate reads into one buffer, made once', () => {
  const plate = { size: 192, buf: null };
  const a = readBuffer(plate);
  expect(a.length).toBe(192 * 192 * 4);
  expect(readBuffer(plate)).toBe(a);
});

test('the dimming is one opaque colour: the day canvas with the edge over it', () => {
  expect(dimColour(0xf0e3c2)).toBe('#89765e');
});

test('once painted, the tile holds an image, not a canvas; the url is revoked when dropped', () => {
  const revoked = [];
  global.URL = { createObjectURL: () => 'blob:x', revokeObjectURL: u => revoked.push(u) };
  global.Image = class { set src(v) { this._s = v; this.onload(); } };
  const tile = { child: null };
  const canvas = { isConnected: true, toBlob: cb => cb({}), replaceWith: el => { tile.child = el; canvas.isConnected = false; } };
  tile.child = canvas;
  const p = { canvas, img: null, url: null };
  settle(p, () => true);
  expect(tile.child).toBe(p.img);
  expect(tile.child).not.toBe(canvas);
  dropPicture(p);
  expect(revoked).toEqual(['blob:x']);
  expect(p.img).toBeNull();
});

describe('the wardrobe box fills the whole panel body (the paper around the hole is its shadow)', () => {
  const fs = require('fs');
  const path = require('path');
  const css = fs.readFileSync(path.join(__dirname, '../ui-packs/v1/features/wardrobe.css'), 'utf8');
  const rule = (sel) => { const m = new RegExp('\\n\\s*' + sel.replace('.', '\\.') + '\\s*\\{([^}]*)\\}').exec(css); return m ? m[1] : ''; };
  it('.wd is as tall as the body (100%), never a fixed or viewport-capped height that leaves the world showing below it', () => {
    const body = rule('.wd');
    expect(body).toMatch(/height:\s*100%/);
    expect(body).not.toMatch(/height:\s*(min|max|calc)\(/);
    expect(body).not.toMatch(/\dpx/);
  });
});
