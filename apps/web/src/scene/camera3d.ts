/**
 * Where the 3D camera is and what it looks at, and telling a tap from a turn or a pinch.
 * No three.js here, so that the app can use it without downloading 3D.
 */
import { plotSide, type GameState } from '@homestead/sim';
import { builtArea, type Point } from '../map/camera';
import { SLOP } from '../map/hit';
import { sceneItems } from './model';

/** In 3D world feet: see `toWorld`. */
export interface Camera3D {
  position: [number, number, number];
  target: [number, number, number];
}

const built = (game: GameState) =>
  builtArea(
    sceneItems(game).map((i) => i.bounds),
    plotSide(game.plot.acres),
  );

/** The spot on the map that 3D looks at first: the middle of what has been built. */
export function startSpot(game: GameState): Point {
  const box = built(game);
  return { x: box.x + box.w / 2, y: box.y + box.h / 2 };
}

/**
 * Looking north from above the near edge, so it lines up with the 2D map, and far enough
 * back to fit what has been built. `aspect` is the view's width over its height.
 */
export function startCamera(game: GameState, aspect: number): Camera3D {
  const box = built(game);
  const half = plotSide(game.plot.acres) / 2;
  const { x, y } = startSpot(game);
  // A tall screen sees less to the sides, so it starts further back.
  const back = Math.max(box.w, box.h) * Math.max(1, 1.3 / aspect);
  return {
    position: [x - half, back * 0.8, y - half + back * 1.1],
    target: [x - half, 0, y - half],
  };
}

/** The spot on the map, in feet, in the middle of what the camera is looking at. */
export const lookingAt = (camera: Camera3D, side: number): Point => ({
  x: camera.target[0] + side / 2,
  y: camera.target[2] + side / 2,
});

/**
 * Follows the fingers on a view. `up` says whether lifting this one was a tap: it was the
 * only finger down the whole time, and it stayed put.
 */
export function tapTracker() {
  const down = new Map<number, Point>();
  let tapping: number | null = null;
  return {
    down(id: number, at: Point) {
      down.set(id, at);
      tapping = down.size === 1 ? id : null;
    },
    move(id: number, at: Point) {
      const start = down.get(id);
      if (id === tapping && start && Math.hypot(at.x - start.x, at.y - start.y) >= SLOP) {
        tapping = null;
      }
    },
    up(id: number): boolean {
      const tap = id === tapping;
      down.delete(id);
      if (tap) tapping = null;
      return tap;
    },
    cancel(id: number) {
      down.delete(id);
      tapping = null;
    },
  };
}

/** Seconds a fly-over takes to go once round. */
export const LAP_SECONDS = 40;

/**
 * Where a fly-over has the camera `seconds` later: a little further round, and eased from
 * wherever it was towards `goal`'s height, distance and target.
 */
export function flyStep(camera: Camera3D, goal: Camera3D, seconds: number): Camera3D {
  const ease = 1 - Math.exp(-1.5 * seconds);
  const towards = (from: number, to: number) => from + (to - from) * ease;
  /** How far out, how high, and which way round the camera is from its target. */
  const offset = ({ position: p, target: t }: Camera3D) => ({
    radius: Math.hypot(p[0] - t[0], p[2] - t[2]),
    height: p[1] - t[1],
    angle: Math.atan2(p[0] - t[0], p[2] - t[2]),
  });
  const now = offset(camera);
  const wanted = offset(goal);
  const angle = now.angle + (2 * Math.PI * seconds) / LAP_SECONDS;
  const radius = towards(now.radius, wanted.radius);
  const target = camera.target.map((at, i) => towards(at, goal.target[i]!)) as Camera3D['target'];
  return {
    position: [
      target[0] + radius * Math.sin(angle),
      target[1] + towards(now.height, wanted.height),
      target[2] + radius * Math.cos(angle),
    ],
    target,
  };
}
