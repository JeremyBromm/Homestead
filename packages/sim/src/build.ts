import {
  CATALOG,
  RULES,
  type BuildingTemplate,
  type Cents,
  type GameState,
  type Id,
  type LedgerLine,
  type Payer,
  type PlacedItem,
  type Rotation,
} from '@homestead/shared';
import { buildCost, findTemplate, incomeLines, splitShares } from './calc';
import { allocate } from './money';
import { dollars, refuse, type ActionResult } from './result';

export interface PlaceAction {
  type: 'place';
  templateId: Id;
  /** Feet from the plot's top-left corner, before rotation. */
  x: number;
  y: number;
  /** Defaults to the common fund. */
  ownerWalletId?: Id;
  upkeepPayer?: Payer;
  /** Who pays to build it. Defaults to the owner. */
  payer?: Payer;
}
export interface MoveAction {
  type: 'move';
  itemId: Id;
  x: number;
  y: number;
}
export interface RotateAction {
  type: 'rotate';
  itemId: Id;
}
export interface RemoveAction {
  type: 'remove';
  itemId: Id;
}
export interface DesignBuildingAction {
  type: 'designBuilding';
  name: string;
  kind: 'house' | 'cabin' | 'barn' | 'shop';
  stories: 1 | 2 | 3;
  width: number;
  depth: number;
  finishBps: number;
  roofColor: string;
}

/** Side of the square plot, in feet. */
export const plotSide = (acres: number) => Math.sqrt(acres * 43_560);

type Footprint = BuildingTemplate['footprint'];

/** The ground an item covers. Rotation turns it about its centre. */
export function itemBounds(item: { x: number; y: number; rotation: Rotation }, size: Footprint) {
  const turned = item.rotation === 90 || item.rotation === 270;
  const w = turned ? size.h : size.w;
  const h = turned ? size.w : size.h;
  return { x: item.x + (size.w - w) / 2, y: item.y + (size.h - h) / 2, w, h };
}

/** Whole-foot position that keeps the rotated footprint on the plot. */
function clampToPlot(state: GameState, size: Footprint, rotation: Rotation, x: number, y: number) {
  const side = plotSide(state.plot.acres);
  const offset = itemBounds({ x: 0, y: 0, rotation }, size);
  // If it is bigger than the plot, it sits against the top or left edge.
  const clamp = (value: number, start: number, length: number) => {
    const min = Math.ceil(-start);
    const max = Math.max(min, Math.floor(side - length - start));
    // Adding 0 turns -0 into 0, so a saved game reloads identical.
    return Math.min(Math.max(Math.round(value), min), max) + 0;
  };
  return { x: clamp(x, offset.x, offset.w), y: clamp(y, offset.y, offset.h) };
}

/** Returns why `payer` can't be used, or null. */
function payerProblem(state: GameState, payer: Payer): string | null {
  const exists = (id: Id) => state.wallets.some((w) => w.id === id);
  if (payer.type === 'wallet') return exists(payer.walletId) ? null : 'Unknown wallet.';
  const { split } = payer;
  const ids = 'walletIds' in split ? split.walletIds : split.shares.map((s) => s.walletId);
  if (!ids.length || !ids.every(exists)) return 'Unknown wallet.';
  if (split.type === 'percent' || split.type === 'usage') {
    const weights = split.shares.map((s) => ('bps' in s ? s.bps : s.units));
    if (weights.some((w) => !(w >= 0)) || !weights.some((w) => w > 0)) {
      return 'The split needs shares above zero.';
    }
  }
  return null;
}

/** How much each wallet pays toward `total`. */
function shareOut(state: GameState, payer: Payer, total: Cents) {
  if (payer.type === 'wallet') return [{ walletId: payer.walletId, amount: total }];
  const { ids, weights } = splitShares(state, payer.split, incomeLines(state));
  return allocate(total, weights).map((amount, i) => ({ walletId: ids[i]!, amount }));
}

function applyLines(state: GameState, lines: LedgerLine[]) {
  return state.wallets.map((w) => ({
    ...w,
    balance: lines.reduce((a, l) => (l.walletId === w.id ? a + l.amount : a), w.balance),
  }));
}

export function placeItem(state: GameState, action: PlaceAction): ActionResult {
  const template = [...CATALOG, ...state.customTemplates].find((t) => t.id === action.templateId);
  if (!template) return refuse('Unknown building.');
  if (!Number.isFinite(action.x) || !Number.isFinite(action.y)) return refuse('Bad position.');

  const common = state.wallets.find((w) => w.owner.type === 'common')!.id;
  const owner = action.ownerWalletId ?? common;
  const payer: Payer = action.payer ?? { type: 'wallet', walletId: owner };
  const problem =
    payerProblem(state, { type: 'wallet', walletId: owner }) ??
    payerProblem(state, payer) ??
    (action.upkeepPayer ? payerProblem(state, action.upkeepPayer) : null);
  if (problem) return refuse(problem);

  const cost = buildCost(state, template);
  const paidBy = shareOut(state, payer, cost);
  // Planning mode lets a wallet go negative: that is the funding gap.
  if (state.mode === 'challenge') {
    for (const { walletId, amount } of paidBy) {
      const balance = state.wallets.find((w) => w.id === walletId)!.balance;
      // A wallet listed twice must cover the sum of its shares.
      const due = paidBy.reduce((a, p) => (p.walletId === walletId ? a + p.amount : a), 0);
      if (amount > 0 && balance < due) return refuse(`Need ${dollars(due)}. Take a loan first.`);
    }
  }

  const id = `i${state.nextId}`;
  const item: PlacedItem = {
    id,
    templateId: template.id,
    ...clampToPlot(state, template.footprint, 0, action.x, action.y),
    rotation: 0,
    builtMonth: state.month,
    ownerWalletId: owner,
    paidBy,
    ...(action.upkeepPayer && { upkeepPayer: action.upkeepPayer }),
  };
  const lines: LedgerLine[] = paidBy.map(({ walletId, amount }) => ({
    walletId,
    amount: -amount,
    label: template.name,
    category: 'purchase',
    sourceId: id,
  }));

  return {
    ok: true,
    events: [{ type: 'itemPlaced', itemId: id, cost }],
    state: {
      ...state,
      nextId: state.nextId + 1,
      items: [...state.items, item],
      wallets: applyLines(state, lines),
      log: [
        ...state.log,
        { month: state.month, text: `${template.name} placed for ${dollars(cost)}.`, lines },
      ],
    },
  };
}

function updateItem(
  state: GameState,
  itemId: Id,
  change: (item: PlacedItem, size: Footprint) => PlacedItem,
): ActionResult {
  const item = state.items.find((i) => i.id === itemId);
  if (!item) return refuse('No such item.');
  const next = change(item, findTemplate(state, item.templateId).footprint);
  return {
    ok: true,
    events: [],
    state: { ...state, items: state.items.map((i) => (i === item ? next : i)) },
  };
}

export function moveItem(state: GameState, action: MoveAction): ActionResult {
  if (!Number.isFinite(action.x) || !Number.isFinite(action.y)) return refuse('Bad position.');
  return updateItem(state, action.itemId, (item, size) => ({
    ...item,
    ...clampToPlot(state, size, item.rotation, action.x, action.y),
  }));
}

export function rotateItem(state: GameState, action: RotateAction): ActionResult {
  return updateItem(state, action.itemId, (item, size) => {
    const rotation = ((item.rotation + 90) % 360) as Rotation;
    return { ...item, rotation, ...clampToPlot(state, size, rotation, item.x, item.y) };
  });
}

/**
 * Planning mode, or the month it was built, undoes the purchase: everyone gets back what
 * they paid. Later in challenge mode the owner gets salvage on today's cost.
 */
export function removalRefund(state: GameState, itemId: Id) {
  const item = state.items.find((i) => i.id === itemId);
  if (!item) return null;
  const cost = buildCost(state, findTemplate(state, item.templateId));
  const undo = state.mode === 'plan' || item.builtMonth === state.month;
  const toOwner = (amount: Cents) => [{ walletId: item.ownerWalletId, amount }];
  const shares = undo
    ? (item.paidBy ?? toOwner(cost))
    : toOwner(Math.round(cost * RULES.removal.salvageRate));
  return { shares, total: shares.reduce((a, s) => a + s.amount, 0), salvage: !undo };
}

export function removeItem(state: GameState, action: RemoveAction): ActionResult {
  const item = state.items.find((i) => i.id === action.itemId);
  const refund = removalRefund(state, action.itemId);
  if (!item || !refund) return refuse('No such item.');
  const { name } = findTemplate(state, item.templateId);
  const lines: LedgerLine[] = refund.shares.map(({ walletId, amount }) => ({
    walletId,
    amount,
    label: name,
    category: 'refund',
    sourceId: item.id,
  }));
  const back = `${dollars(refund.total)} back${refund.salvage ? ' (salvage)' : ''}`;
  return {
    ok: true,
    events: [{ type: 'itemRemoved', itemId: item.id, refund: refund.total }],
    state: {
      ...state,
      items: state.items.filter((i) => i !== item),
      wallets: applyLines(state, lines),
      log: [...state.log, { month: state.month, text: `${name} removed, ${back}.`, lines }],
    },
  };
}

/** The template a design would create. The designer's live preview uses this too. */
export function designTemplate(design: DesignBuildingAction, id: Id): BuildingTemplate {
  const { minFeet, maxFeet, upkeepPerSqft } = RULES.design;
  const feet = (n: number) => Math.min(Math.max(Math.round(n) || 20, minFeet), maxFeet);
  const w = feet(design.width);
  const h = feet(design.depth);
  const sqft = w * h * design.stories;
  const home = design.kind === 'house' || design.kind === 'cabin';
  const perSqft = home ? upkeepPerSqft.home : upkeepPerSqft.outbuilding;
  return {
    id,
    name: design.name.trim() || 'Custom building',
    kind: design.kind,
    footprint: { w, h },
    price: {
      type: 'perSqft',
      sqft,
      rate: home ? 'build' : 'outbuild',
      finishBps: design.finishBps,
    },
    // To the nearest dollar.
    upkeep: Math.round((sqft * perSqft) / 100) * 100,
    hoursPerWeek: 0,
    design: { stories: design.stories, roofColor: design.roofColor },
    desc: `${sqft.toLocaleString('en-US')} sq ft, ${design.stories} story`,
  };
}

export function designBuilding(state: GameState, action: DesignBuildingAction): ActionResult {
  if (!(action.finishBps > 0)) return refuse('Pick a finish level.');
  if (![1, 2, 3].includes(action.stories)) return refuse('Pick 1 to 3 stories.');
  const id = `c${state.nextId}`;
  return {
    ok: true,
    events: [{ type: 'buildingDesigned', templateId: id }],
    state: {
      ...state,
      nextId: state.nextId + 1,
      customTemplates: [...state.customTemplates, designTemplate(action, id)],
    },
  };
}
