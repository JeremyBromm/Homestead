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
