/**
 * What stands on the plot and where, worked out from the game. The 2D map and the 3D view
 * both draw from this, so they can't disagree. Distances are feet from the plot's top-left
 * corner; rotation is clockwise seen from above.
 */
import {
  findTemplate,
  itemBounds,
  type BuildingTemplate,
  type GameState,
  type Id,
  type Rotation,
} from '@homestead/sim';

export interface SceneItem {
  id: Id;
  /** Its footprint is the size before rotation. */
  template: BuildingTemplate;
  centre: { x: number; y: number };
  rotation: Rotation;
  /** The ground covered once rotated. */
  bounds: { x: number; y: number; w: number; h: number };
}

/** In drawing order: later items are on top. */
export function sceneItems(game: GameState): SceneItem[] {
  return game.items.map((item) => {
    const template = findTemplate(game, item.templateId);
    const { w, h } = template.footprint;
    return {
      id: item.id,
      template,
      centre: { x: item.x + w / 2, y: item.y + h / 2 },
      rotation: item.rotation,
      bounds: itemBounds(item, template.footprint),
    };
  });
}

/**
 * Where the 3D view stands something that is at `point` on the map: as [x, y, z] with the
 * middle of the plot at the origin, x to the east, y up and z to the south.
 */
export const toWorld = (
  point: { x: number; y: number },
  side: number,
): [number, number, number] => [point.x - side / 2, 0, point.y - side / 2];

/** The turn about the upright axis. three.js counts it the other way round from the map. */
export const yaw = (rotation: Rotation) => (-rotation * Math.PI) / 180;

/** Feet between fence posts, at most. */
const POST_SPACING = 12;

/** Where the 3D view stands the posts, as [x, z] from the middle of the plot. */
export function fencePosts(side: number): [number, number][] {
  const spans = Math.ceil(side / POST_SPACING);
  const half = side / 2;
  return Array.from({ length: spans }, (_, i) => {
    const along = -half + (i * side) / spans;
    // One post on each side, going round, so each corner is counted once.
    return [
      [along, -half],
      [half, along],
      [-along, half],
      [-half, -along],
    ] as [number, number][];
  }).flat();
}
