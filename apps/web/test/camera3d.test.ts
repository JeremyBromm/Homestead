import { createSampleGame, plotSide } from '@homestead/sim';
import { describe, expect, it } from 'vitest';
import { builtArea } from '../src/map/camera';
import { lookingAt, startCamera, startSpot, tapTracker } from '../src/scene/camera3d';
import { sceneItems } from '../src/scene/model';

const game = createSampleGame(1);
const side = plotSide(game.plot.acres);

describe('the first look in 3D', () => {
  const box = builtArea(
    sceneItems(game).map((i) => i.bounds),
    side,
  );

  it('is at the middle of what has been built', () => {
    const middle = { x: box.x + box.w / 2, y: box.y + box.h / 2 };
    expect(startSpot(game)).toEqual(middle);
    const seen = lookingAt(startCamera(game, 1), side);
    expect(seen.x).toBeCloseTo(middle.x);
    expect(seen.y).toBeCloseTo(middle.y);
  });

  it('is at the middle of an empty plot, and further back on a tall screen', () => {
    expect(startSpot({ ...game, items: [] })).toEqual({ x: side / 2, y: side / 2 });
    expect(startCamera(game, 0.5).position[1]).toBeGreaterThan(startCamera(game, 2).position[1]);
  });
});

describe('telling a tap from a turn', () => {
  it('counts a finger that stays put', () => {
    const t = tapTracker();
    t.down(1, { x: 10, y: 10 });
    t.move(1, { x: 14, y: 12 });
    expect(t.up(1)).toBe(true);
  });

  it('does not count a drag, even one that comes back', () => {
    const t = tapTracker();
    t.down(1, { x: 10, y: 10 });
    t.move(1, { x: 60, y: 10 });
    t.move(1, { x: 10, y: 10 });
    expect(t.up(1)).toBe(false);
  });

  it('does not count either finger of a pinch, and recovers afterwards', () => {
    const t = tapTracker();
    t.down(1, { x: 10, y: 10 });
    t.down(2, { x: 90, y: 10 });
    expect(t.up(2)).toBe(false);
    expect(t.up(1)).toBe(false);
    t.down(3, { x: 10, y: 10 });
    expect(t.up(3)).toBe(true);
  });

  it('does not count a cancelled touch', () => {
    const t = tapTracker();
    t.down(1, { x: 10, y: 10 });
    t.cancel(1);
    expect(t.up(1)).toBe(false);
  });
});
