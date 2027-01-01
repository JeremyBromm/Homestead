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
