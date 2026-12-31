import { findTemplate, itemBounds, type GameState, type Id } from '@homestead/sim';
import type { Point } from './camera';

/** Smallest touch target, in screen pixels. */
const TOUCH = 44;

/**
 * The item under a point in feet. Something drawn there wins; failing that, the nearest
 * small item whose 44 px touch area covers the point.
 */
export function hitTest(game: GameState, at: Point, scale: number): Id | null {
  let near: { id: Id; distance: number } | null = null;
  // Later items are drawn on top.
  for (let i = game.items.length - 1; i >= 0; i--) {
    const item = game.items[i]!;
    const b = itemBounds(item, findTemplate(game, item.templateId).footprint);
    const dx = Math.abs(at.x - (b.x + b.w / 2));
    const dy = Math.abs(at.y - (b.y + b.h / 2));
    if (dx <= b.w / 2 && dy <= b.h / 2) return item.id;
    const reach = TOUCH / 2 / scale;
    if (dx <= Math.max(b.w / 2, reach) && dy <= Math.max(b.h / 2, reach)) {
      const distance = Math.hypot(dx, dy);
      if (!near || distance < near.distance) near = { id: item.id, distance };
    }
  }
  return near?.id ?? null;
}
