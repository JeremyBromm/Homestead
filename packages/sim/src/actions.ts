import type { GameState } from '@homestead/shared';
import { advanceMonth } from './advanceMonth';
import {
  designBuilding,
  moveItem,
  placeItem,
  removeItem,
  rotateItem,
  type DesignBuildingAction,
  type MoveAction,
  type PlaceAction,
  type RemoveAction,
  type RotateAction,
} from './build';
import type { ActionResult } from './result';
import type { Rng } from './rng';

export type Action =
  | PlaceAction
  | MoveAction
  | RotateAction
  | RemoveAction
  | DesignBuildingAction
  | { type: 'advanceMonth' };

/** The single entry point for changing a game. Never modifies `state`. */
export function applyAction(state: GameState, action: Action, rng: Rng): ActionResult {
  switch (action.type) {
    case 'place':
      return placeItem(state, action);
    case 'move':
      return moveItem(state, action);
    case 'rotate':
      return rotateItem(state, action);
    case 'remove':
      return removeItem(state, action);
    case 'designBuilding':
      return designBuilding(state, action);
    case 'advanceMonth':
      return advanceMonth(state, rng);
  }
}
