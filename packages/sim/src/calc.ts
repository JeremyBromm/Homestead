import {
  CATALOG,
  RULES,
  SEASONS,
  type BuildingTemplate,
  type Cents,
  type Expense,
  type GameState,
  type Id,
  type IncomeStream,
  type LedgerCategory,
  type LedgerLine,
  type Loan,
  type Modifier,
  type Payer,
  type Skill,
  type Split,
} from '@homestead/shared';
import { allocate, monthlyInterest } from './money';

export function findTemplate(state: GameState, id: Id): BuildingTemplate {
  const found = CATALOG.find((t) => t.id === id) ?? state.customTemplates.find((t) => t.id === id);
  if (!found) throw new Error(`Unknown building template: ${id}`);
  return found;
}

export function hasSkill(state: GameState, skill: Skill): boolean {
  return state.people.some((p) => (p.skills[skill] ?? 0) > 0);
}

/** What it costs to build today, to the nearest dollar. */
export function buildCost(state: GameState, t: BuildingTemplate): Cents {
  let cost: number;
  if (t.price.type === 'fixed') cost = t.price.cost;
  else {
    const { sqft, rate, finishBps, roofBps = 10_000, porch } = t.price;
    const shell = (sqft * state.market[rate].price * roofBps) / 10_000;
    const extra = porch ? porch.sqft * state.market[porch.rate].price : 0;
    cost = ((shell + extra) * finishBps) / 10_000;
  }
  if (t.price.type === 'perSqft' && hasSkill(state, 'carpentry')) {
    cost *= RULES.skills.carpentryCostMult;
  }
  return Math.round(cost / 100) * 100;
}

export function hoursAvailable(state: GameState): number {
  return state.people.reduce((total, p) => {
    let hours = p.hoursPerWeek;
    if (p.age < RULES.labor.adultAge) hours = Math.min(hours, RULES.labor.childMaxHours);
    for (const { effect } of state.modifiers) {
      if (effect.type === 'hours' && effect.personId === p.id) hours *= effect.mult;
    }
    return total + hours;
  }, 0);
}

export function hoursNeeded(state: GameState): number {
  return state.items.reduce((a, i) => a + findTemplate(state, i.templateId).hoursPerWeek, 0);
}

function outputMult(modifiers: Modifier[], target: string): number {
  return modifiers.reduce(
    (a, { effect }) => (effect.type === 'output' && effect.target === target ? a * effect.mult : a),
    1,
  );
}

const isActive = (x: { startMonth: number; endMonth?: number }, month: number) =>
  month >= x.startMonth && (x.endMonth === undefined || month <= x.endMonth);

const PER_MONTH: Record<IncomeStream['frequency'], number> = {
  weekly: 52 / 12,
  biweekly: 26 / 12,
  monthly: 1,
  annual: 1 / 12,
};

/** A stream's value this month, spread evenly and including raises. */
export function monthlyIncome(stream: IncomeStream, month: number): Cents {
  if (!isActive(stream, month)) return 0;
  const years = Math.floor((month - stream.startMonth) / 12);
  const raise = (1 + stream.annualRaiseBps / 10_000) ** years;
  return Math.round(stream.amount * PER_MONTH[stream.frequency] * raise);
}

export function commonWalletId(state: GameState): Id {
  const wallet = state.wallets.find((w) => w.owner.type === 'common');
  if (!wallet) throw new Error('Game has no common wallet');
  return wallet.id;
}

/** A person's own wallet if they have one, else their household's, else the common fund. */
export function walletForPerson(state: GameState, personId: Id): Id {
  const person = state.people.find((p) => p.id === personId);
  if (!person) throw new Error(`Unknown person: ${personId}`);
  const own = state.wallets.find((w) => w.owner.type === 'person' && w.owner.personId === personId);
  const household = state.wallets.find(
    (w) => w.owner.type === 'household' && w.owner.householdId === person.householdId,
  );
  return (own ?? household)?.id ?? commonWalletId(state);
}

export function incomeLines(state: GameState): LedgerLine[] {
  const lines: LedgerLine[] = [];
  const common = commonWalletId(state);
  for (const s of state.incomeStreams) {
    const total = monthlyIncome(s, state.month);
    if (!total) continue;
    const rule = s.contribution;
    const toCommon =
      state.moneyMode === 'common'
        ? total
        : rule.type === 'percent'
          ? Math.round((total * rule.bps) / 10_000)
          : Math.min(rule.amount, total);
    const line = (walletId: Id, amount: Cents) => {
      if (amount)
        lines.push({ walletId, amount, label: s.name, category: 'income', sourceId: s.id });
    };
    line(common, toCommon);
    line(walletForPerson(state, s.personId), total - toCommon);
  }
  return lines;
}

/** Gross outside income this month of the people behind a wallet. */
function grossIncome(state: GameState, walletId: Id, income: LedgerLine[]): Cents {
  const owner = state.wallets.find((w) => w.id === walletId)?.owner;
  if (!owner) throw new Error(`Unknown wallet: ${walletId}`);
  if (owner.type === 'common') {
    return income.filter((l) => l.walletId === walletId).reduce((a, l) => a + l.amount, 0);
  }
  return state.incomeStreams.reduce((total, s) => {
    const person = state.people.find((p) => p.id === s.personId);
    const mine =
      owner.type === 'person'
        ? s.personId === owner.personId
        : person?.householdId === owner.householdId;
    return mine ? total + monthlyIncome(s, state.month) : total;
  }, 0);
}

export function splitShares(
  state: GameState,
  split: Split,
  income: LedgerLine[],
): { ids: Id[]; weights: number[] } {
  switch (split.type) {
    case 'equal':
      return { ids: split.walletIds, weights: split.walletIds.map(() => 1) };
    case 'incomeShare': {
      const earned = split.walletIds.map((id) => grossIncome(state, id, income));
      // With no income at all, fall back to equal shares.
      const weights = earned.some((e) => e > 0) ? earned : earned.map(() => 1);
      return { ids: split.walletIds, weights };
    }
    case 'percent':
      return { ids: split.shares.map((s) => s.walletId), weights: split.shares.map((s) => s.bps) };
    case 'usage':
      return {
        ids: split.shares.map((s) => s.walletId),
        weights: split.shares.map((s) => s.units),
      };
  }
}

export function paymentDue(loan: Loan, month: number): Cents {
  const owed = loan.balance + monthlyInterest(loan.balance, loan.aprBps);
  // The last month of the term also clears anything left over from rounding.
  const finalMonth = month - loan.startMonth >= loan.termMonths - 1;
  return finalMonth ? owed : Math.min(loan.payment, owed);
}

export interface MonthCalc {
  lines: LedgerLine[];
  net: Cents;
  /** 1 when there are enough hours, lower when short-handed. */
  laborFactor: number;
  hoursNeeded: number;
  hoursAvailable: number;
}

/** Everything that will happen to money this month, without changing the state. */
export function calcMonth(state: GameState): MonthCalc {
  const month = state.month;
  const calendarMonth = month % 12;
  const needed = hoursNeeded(state);
  const available = hoursAvailable(state);
  const laborFactor = needed ? Math.min(1, available / needed) : 1;
  const common = commonWalletId(state);
  const income = incomeLines(state);

  // Amounts are summed unrounded per wallet and label, then rounded once.
  const groups = new Map<string, LedgerLine>();
  const add = (
    category: LedgerCategory,
    label: string,
    walletId: Id,
    amount: number,
    sourceId?: Id,
  ) => {
    const key = JSON.stringify([category, label, walletId, sourceId]);
    const line = groups.get(key);
    if (line) line.amount += amount;
    else groups.set(key, { walletId, amount, label, category, ...(sourceId && { sourceId }) });
  };
  const charge = (category: LedgerCategory, label: string, payer: Payer, amount: number) => {
    if (payer.type === 'wallet') return add(category, label, payer.walletId, -amount);
    const { ids, weights } = splitShares(state, payer.split, income);
    allocate(Math.round(amount), weights).forEach((part, i) =>
      add(category, label, ids[i]!, -part),
    );
  };

  let improvements = 0;
  const assessedByOwner = new Map<Id, number>();

  for (const item of state.items) {
    const t = findTemplate(state, item.templateId);
    const owner = item.ownerWalletId;
    const payer: Payer = item.upkeepPayer ?? { type: 'wallet', walletId: owner };

    const assessed = buildCost(state, t) * RULES.propertyTax.improvementFactor;
    improvements += assessed;
    assessedByOwner.set(owner, (assessedByOwner.get(owner) ?? 0) + assessed);

    if (t.upkeep) charge('upkeep', 'Upkeep and utilities', payer, t.upkeep);
    if (t.savings) add('savings', 'Solar savings', owner, t.savings);
    if (t.consumes) {
      const cost = t.consumes.qtyPerMonth * state.market[t.consumes.item].price;
      charge('feed', 'Feed and hay', payer, cost);
    }

    const out = t.produces;
    if (!out) continue;
    if (out.matureMonths && month - item.builtMonth < out.matureMonths) continue;
    const season = SEASONS[out.season][calendarMonth]!;
    if (!season) continue;
    const skill = t.skill && hasSkill(state, t.skill) ? RULES.skills.outputBonus : 1;
    const cooking =
      hasSkill(state, 'cooking') && out.item !== 'beef' ? RULES.skills.cookingBonus : 1;
    const value =
      out.qtyPerMonth *
      season *
      state.market[out.item].price *
      laborFactor *
      skill *
      cooking *
      outputMult(state.modifiers, t.kind) *
      outputMult(state.modifiers, 'food');
    add('sales', `Sales: ${t.name}`, owner, value);
  }

  for (const loan of state.loans) {
    add('loan', `${loan.name} payment`, loan.borrowerWalletId, -paymentDue(loan, month), loan.id);
  }

  const dueThisMonth = (e: Expense) =>
    isActive(e, month) && (e.frequency === 'monthly' || (month - e.startMonth) % 12 === 0);
  for (const e of state.expenses.filter(dueThisMonth)) charge('expense', e.name, e.payer, e.amount);

  if (calendarMonth === RULES.propertyTax.month) {
    const land = state.plot.acres * RULES.propertyTax.landValuePerAcre;
    const total = Math.round(((land + improvements) * RULES.propertyTax.rateBps) / 10_000);
    // The common fund pays on the land; each owner pays on what they own.
    const assessed = new Map(assessedByOwner);
    assessed.set(common, (assessed.get(common) ?? 0) + land);
    const parts = total ? allocate(total, [...assessed.values()]) : [];
    [...assessed.keys()].forEach((id, i) => {
      if (parts[i]) add('tax', 'Property tax (annual)', id, -parts[i]);
    });
  }

  const lines = [
    ...income,
    ...[...groups.values()].map((l) => ({ ...l, amount: Math.round(l.amount) })),
  ];
  return {
    lines,
    net: lines.reduce((a, l) => a + l.amount, 0),
    laborFactor,
    hoursNeeded: needed,
    hoursAvailable: available,
  };
}
