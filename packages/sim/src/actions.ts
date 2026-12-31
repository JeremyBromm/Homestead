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
import { resolveEvent, type ResolveEventAction } from './events';
import {
  addPerson,
  removePerson,
  updatePerson,
  type AddPersonAction,
  type RemovePersonAction,
  type UpdatePersonAction,
} from './family';
import {
  removeExpense,
  removeIncome,
  setCash,
  setExpense,
  setIncome,
  setMarketPrice,
  setPayer,
  setPhoto,
  type RemoveExpenseAction,
  type RemoveIncomeAction,
  type SetCashAction,
  type SetExpenseAction,
  type SetIncomeAction,
  type SetMarketPriceAction,
  type SetPayerAction,
  type SetPhotoAction,
} from './finance';
import { payOffLoan, takeLoan, type PayOffLoanAction, type TakeLoanAction } from './loans';
import type { ActionResult } from './result';
import type { Rng } from './rng';

export type Action =
  | PlaceAction
  | MoveAction
  | RotateAction
  | RemoveAction
  | DesignBuildingAction
  | AddPersonAction
  | UpdatePersonAction
  | RemovePersonAction
  | SetIncomeAction
  | RemoveIncomeAction
  | SetExpenseAction
  | RemoveExpenseAction
  | SetPayerAction
  | SetMarketPriceAction
  | SetCashAction
  | SetPhotoAction
  | TakeLoanAction
  | PayOffLoanAction
  | ResolveEventAction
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
    case 'addPerson':
      return addPerson(state, action);
    case 'updatePerson':
      return updatePerson(state, action);
    case 'removePerson':
      return removePerson(state, action);
    case 'setIncome':
      return setIncome(state, action);
    case 'removeIncome':
      return removeIncome(state, action);
    case 'setExpense':
      return setExpense(state, action);
    case 'removeExpense':
      return removeExpense(state, action);
    case 'setPayer':
      return setPayer(state, action);
    case 'setMarketPrice':
      return setMarketPrice(state, action);
    case 'setCash':
      return setCash(state, action);
    case 'setPhoto':
      return setPhoto(state, action);
    case 'takeLoan':
      return takeLoan(state, action);
    case 'payOffLoan':
      return payOffLoan(state, action);
    case 'resolveEvent':
      return resolveEvent(state, action);
    case 'advanceMonth':
      return advanceMonth(state, rng);
  }
}
