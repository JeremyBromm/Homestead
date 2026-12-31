import { describe, expect, it } from 'vitest';
import { builtArea, fitBox, pan, pinch, zoomAt, type Camera, type Point } from '../src/map/camera';

const view = { width: 390, height: 300 };
const side = 466;
const toWorld = (c: Camera, p: Point) => ({
  x: (p.x - c.x) / c.scale,
  y: (p.y - c.y) / c.scale,
});
const camera = fitBox({ x: 0, y: 0, w: side, h: side }, view);

describe('camera', () => {
  it('fits a box inside the view, centred', () => {
    const centre = toWorld(camera, { x: 195, y: 150 });
    expect(centre.x).toBeCloseTo(233);
    expect(centre.y).toBeCloseTo(233);
    expect(side * camera.scale).toBeLessThan(view.height);
  });

  it('keeps the ground under the pointer when zooming', () => {
    const at = { x: 50, y: 70 };
    const zoomed = zoomAt(camera, 2, at, side, view);
    expect(zoomed.scale).toBeCloseTo(camera.scale * 2);
    expect(toWorld(zoomed, at).x).toBeCloseTo(toWorld(camera, at).x);
    expect(toWorld(zoomed, at).y).toBeCloseTo(toWorld(camera, at).y);
  });

  it('stops zooming at 40 ft and at three plots across', () => {
    const at = { x: 0, y: 0 };
    expect(view.width / zoomAt(camera, 1e9, at, side, view).scale).toBeCloseTo(40);
    expect(view.width / zoomAt(camera, 1e-9, at, side, view).scale).toBeCloseTo(side * 3);
  });

  it('pans by screen pixels', () => {
    expect(pan(camera, 5, -3)).toEqual({ ...camera, x: camera.x + 5, y: camera.y - 3 });
  });

  it('pinches: spread zooms, and the ground follows the middle of the fingers', () => {
    const before: [Point, Point] = [
      { x: 100, y: 100 },
      { x: 200, y: 100 },
    ];
    const after: [Point, Point] = [
      { x: 70, y: 130 },
      { x: 270, y: 130 },
    ];
    const next = pinch(camera, before, after, side, view);
    expect(next.scale).toBeCloseTo(camera.scale * 2);
    expect(toWorld(next, { x: 170, y: 130 }).x).toBeCloseTo(toWorld(camera, { x: 150, y: 100 }).x);
    expect(toWorld(next, { x: 170, y: 130 }).y).toBeCloseTo(toWorld(camera, { x: 150, y: 100 }).y);
  });

  it('frames what is built, no closer than 180 ft', () => {
    expect(builtArea([{ x: 100, y: 100, w: 10, h: 10 }], side)).toEqual({
      x: 15,
      y: 15,
      w: 180,
      h: 180,
    });
    expect(builtArea([], side)).toEqual({ x: 0, y: 0, w: side, h: side });
  });
});
