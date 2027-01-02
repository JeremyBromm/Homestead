/** Integer cents. Money is never a float. */
export type Cents = number;
/** Basis points: 100 = 1%. */
export type Bps = number;
/** 0 = January of GameState.startYear. */
export type MonthIndex = number;
export type Id = string;

export type Skill = 'carpentry' | 'gardening' | 'animals' | 'mechanic' | 'finance' | 'cooking';
export type BuildingKind =
  | 'house'
  | 'cabin'
  | 'barn'
  | 'shop'
  | 'green'
  | 'garden'
  | 'orchard'
  | 'coop'
  | 'bees'
  | 'cattle'
  | 'pond'
  | 'well'
  | 'solar';
export type Product = 'eggs' | 'produce' | 'apples' | 'honey' | 'beef';
export type Supply = 'feed' | 'hay';
export type ConstructionRate = 'build' | 'outbuild';
export type MarketKey = Product | Supply | ConstructionRate;
export type Season = 'all' | 'eggs' | 'gh' | 'grow' | 'summer' | 'fall' | 'oct';
export type Rotation = 0 | 90 | 180 | 270;
export type RoofStyle = 'gable' | 'hip' | 'flat';

export interface Plot {
  acres: number;
  photo?: { assetKey: string; opacity: number };
}

export interface BuildingTemplate {
  id: Id;
  name: string;
  kind: BuildingKind;
  desc: string;
  /** Feet. */
  footprint: { w: number; h: number };
  price:
    | { type: 'fixed'; cost: Cents }
    | {
        type: 'perSqft';
        sqft: number;
        rate: ConstructionRate;
        finishBps: Bps;
        /** What the roof's shape does to the price. */
        roofBps?: Bps;
        /** A porch, priced at its own rate on top. */
        porch?: { sqft: number; rate: ConstructionRate };
      };
  /** Per month. */
  upkeep: Cents;
  hoursPerWeek: number;
  skill?: Skill;
  produces?: { item: Product; qtyPerMonth: number; season: Season; matureMonths?: number };
  consumes?: { item: Supply; qtyPerMonth: number };
  /** Money saved per month. */
  savings?: Cents;
  /** Only on player-designed buildings. */
  design?: {
    stories: 1 | 2 | 3;
    roofColor: string;
    // Designs saved before these were choices don't have them.
    roofStyle?: RoofStyle;
    /** Wall colour. Without it, the kind's usual one. */
    siding?: string;
    porch?: boolean;
  };
}

export interface PlacedItem {
  id: Id;
  templateId: Id;
  x: number;
  y: number;
  rotation: Rotation;
  builtMonth: MonthIndex;
  /** Gets the income and, by default, pays upkeep and property tax. */
  ownerWalletId: Id;
  /** Who pays upkeep and feed. Defaults to the owner. */
  upkeepPayer?: Payer;
  /** What each wallet paid to build it, so an undo returns exactly that. */
  paidBy?: { walletId: Id; amount: Cents }[];
}

export interface Person {
  id: Id;
  name: string;
  age: number;
  relationship?: string;
  householdId: Id;
  /** Skill level; 1 or more means the person has it. */
  skills: Partial<Record<Skill, number>>;
  hoursPerWeek: number;
}

export interface Household {
  id: Id;
  name: string;
}

export type WalletOwner =
  { type: 'common' } | { type: 'household'; householdId: Id } | { type: 'person'; personId: Id };

export interface Wallet {
  id: Id;
  owner: WalletOwner;
  balance: Cents;
}

export type MoneyMode = 'common' | 'household' | 'mixed';

/** How much of an income goes to the common fund. The rest stays with the earner. */
export type ContributionRule = { type: 'percent'; bps: Bps } | { type: 'fixed'; amount: Cents };

export interface IncomeStream {
  id: Id;
  personId: Id;
  name: string;
  /** Per `frequency`. */
  amount: Cents;
  frequency: 'weekly' | 'biweekly' | 'monthly' | 'annual';
  startMonth: MonthIndex;
  /** Inclusive. */
  endMonth?: MonthIndex;
  annualRaiseBps: Bps;
  contribution: ContributionRule;
}

export type Split =
  | { type: 'equal'; walletIds: Id[] }
  | { type: 'incomeShare'; walletIds: Id[] }
  | { type: 'percent'; shares: { walletId: Id; bps: Bps }[] }
  | { type: 'usage'; shares: { walletId: Id; units: number }[] };

export type Payer = { type: 'wallet'; walletId: Id } | { type: 'split'; split: Split };

export interface Expense {
  id: Id;
  name: string;
  amount: Cents;
  /** Annual expenses are charged in the start month and every 12 months after. */
  frequency: 'monthly' | 'annual';
  startMonth: MonthIndex;
  endMonth?: MonthIndex;
  payer: Payer;
}

export type LoanType = 'mortgage' | 'land' | 'equipment' | 'construction' | 'personal';

export interface Loan {
  id: Id;
  name: string;
  type: LoanType;
  principal: Cents;
  balance: Cents;
  /** Monthly. */
  payment: Cents;
  aprBps: Bps;
  termMonths: number;
  startMonth: MonthIndex;
  borrowerWalletId: Id;
  cosignerIds: Id[];
}

export interface MarketPrice {
  label: string;
  unit: string;
  price: Cents;
}
export type MarketPrices = Record<MarketKey, MarketPrice>;

export interface Modifier {
  id: Id;
  label: string;
  monthsLeft: number;
  effect:
    | { type: 'output'; target: BuildingKind | 'food'; mult: number }
    | { type: 'hours'; personId: Id; mult: number };
}

export type LedgerCategory =
  | 'income'
  | 'sales'
  | 'savings'
  | 'feed'
  | 'upkeep'
  | 'loan'
  | 'tax'
  | 'expense'
  | 'purchase'
  | 'refund'
  | 'transfer'
  | 'event';

export interface LedgerLine {
  walletId: Id;
  /** Signed: positive is money in. */
  amount: Cents;
  label: string;
  category: LedgerCategory;
  sourceId?: Id;
}

export interface LogEntry {
  month: MonthIndex;
  text: string;
  lines?: LedgerLine[];
}

export interface PendingEvent {
  eventId: Id;
  severity: number;
  personId?: Id;
}

export interface GameState {
  version: 1;
  name: string;
  mode: 'plan' | 'challenge';
  difficulty: 'easy' | 'normal' | 'hard';
  moneyMode: MoneyMode;
  month: MonthIndex;
  startYear: number;
  plot: Plot;
  items: PlacedItem[];
  customTemplates: BuildingTemplate[];
  people: Person[];
  households: Household[];
  wallets: Wallet[];
  incomeStreams: IncomeStream[];
  expenses: Expense[];
  loans: Loan[];
  market: MarketPrices;
  modifiers: Modifier[];
  pendingEvent: PendingEvent | null;
  log: LogEntry[];
  history: { month: MonthIndex; balances: Record<Id, Cents> }[];
  nextId: number;
  rngState: number;
}
