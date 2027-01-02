import { createSampleGame, plotSide } from '@homestead/sim';
import { describe, expect, it } from 'vitest';
import { builtArea } from '../src/map/camera';
import {
  flyStep,
  LAP_SECONDS,
  lookingAt,
  startCamera,
  startSpot,
  tapTracker,
} from '../src/scene/camera3d';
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

describe('a fly-over', () => {
  const goal = startCamera(game, 1);
  const out = ({ position: p, target: t }: typeof goal) => Math.hypot(p[0] - t[0], p[2] - t[2]);

  it('comes back round after one lap', () => {
    let camera = goal;
    for (let i = 0; i < LAP_SECONDS * 20; i++) camera = flyStep(camera, goal, 0.05);
    camera.position.forEach((at, i) => expect(at).toBeCloseTo(goal.position[i]!));
    expect(camera.target).toEqual(goal.target);
  });

  it('goes round rather than sitting still', () => {
    const quarter = flyStep(goal, goal, LAP_SECONDS / 4);
    expect(quarter.position[0] - quarter.target[0]).toBeCloseTo(out(goal));
    expect(quarter.position[2] - quarter.target[2]).toBeCloseTo(0);
  });

  it('eases in from wherever the view was', () => {
    const near = { position: [10, 20, 30], target: [0, 0, 0] } satisfies typeof goal;
    let camera = flyStep(near, goal, 0.05);
    // No jump at the start.
    expect(out(camera)).toBeLessThan(out(near) + (out(goal) - out(near)) / 5);
    for (let i = 0; i < 200; i++) camera = flyStep(camera, goal, 0.05);
    expect(out(camera)).toBeCloseTo(out(goal), 0);
    expect(camera.position[1]).toBeCloseTo(goal.position[1], 0);
  });
});
