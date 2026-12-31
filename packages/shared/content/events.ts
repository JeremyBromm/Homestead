import type { BuildingKind, Cents, GameState, Skill } from '../src/types';

export const DIFFICULTY: Record<
  GameState['difficulty'],
  { eventChance: number; severity: number; goodChance: number }
> = {
  easy: { eventChance: 0.3, severity: 0.7, goodChance: 0.6 },
  normal: { eventChance: 0.45, severity: 1, goodChance: 0.45 },
  hard: { eventChance: 0.65, severity: 1.5, goodChance: 0.3 },
};

export type EventEffect =
  | { type: 'output'; target: BuildingKind | 'food'; mult: number; months: number; label: string }
  /** Cuts the hours of the person the event happened to. */
  | { type: 'hours'; mult: number; months: number; label: string }
  /** A new monthly bill that does not end. */
  | { type: 'expense'; name: string; amount: Cents }
  | { type: 'acres'; acres: number };

export interface EventChoice {
  /** `{cost}` is replaced with today's price. */
  label: string;
  /** `{name}` is replaced with the person the event happened to. */
  note?: string;
  cost?: Cents;
  /** Whether difficulty changes the cost. */
  scales?: boolean;
  /** A cheaper price when anyone in the family has the skill. */
  withSkill?: { skill: Skill; cost: Cents; note?: string };
  gain?: Cents;
  /** A purchase you can turn down, so it is refused without the money. */
  mustAfford?: boolean;
  effects?: EventEffect[];
}

export interface EventDef {
  id: string;
  title: string;
  /** `{name}` and `{cost}` (of the first choice) are replaced. */
  text: string;
  bad: boolean;
  /** The plot needs one of these buildings. */
  needs?: BuildingKind[];
  /** Happens to one family member. */
  person?: boolean;
  choices: EventChoice[];
}

const pass: EventChoice = { label: 'Pass' };

/** Order matters: it is part of what a seed reproduces. */
export const EVENTS: readonly EventDef[] = [
  {
    id: 'hail',
    title: 'Hailstorm',
    bad: true,
    needs: ['green'],
    text: 'Hail cracked a dozen greenhouse panels overnight.',
    choices: [
      { label: 'Repair now ({cost})', cost: 180_000, scales: true },
      {
        label: 'Patch with plastic',
        note: 'Greenhouse output −70% for 3 months',
        effects: [{ type: 'output', target: 'green', mult: 0.3, months: 3, label: 'Hail damage' }],
      },
    ],
  },
  {
    id: 'fox',
    title: 'Fox in the henhouse',
    bad: true,
    needs: ['coop'],
    text: 'A fox dug under the run and took several hens.',
    choices: [
      { label: 'Predator-proof the run ({cost})', cost: 60_000, scales: true },
      {
        label: 'Rebuild the flock slowly',
        note: 'Eggs −60% for 2 months',
        effects: [{ type: 'output', target: 'coop', mult: 0.4, months: 2, label: 'Fox losses' }],
      },
    ],
  },
  {
    id: 'pump',
    title: 'Well pump failed',
    bad: true,
    needs: ['well'],
    text: 'No water at the house or the barn.',
    choices: [
      {
        label: 'Replace the pump ({cost})',
        cost: 240_000,
        scales: true,
        withSkill: { skill: 'mechanic', cost: 120_000, note: 'Your mechanic saves half' },
      },
      {
        label: 'Haul water for now ({cost})',
        note: 'Crops −40% this month',
        cost: 50_000,
        scales: true,
        effects: [{ type: 'output', target: 'food', mult: 0.6, months: 1, label: 'Hauling water' }],
      },
    ],
  },
  {
    id: 'dry',
    title: 'Dry spell',
    bad: true,
    needs: ['garden', 'green', 'orchard'],
    text: 'Three weeks with no rain and the beds are wilting.',
    choices: [
      { label: 'Install drip irrigation ({cost})', cost: 120_000, scales: true },
      {
        label: 'Ride it out',
        note: 'Garden and orchard −50% for 2 months',
        effects: [
          { type: 'output', target: 'garden', mult: 0.5, months: 2, label: 'Drought' },
          { type: 'output', target: 'orchard', mult: 0.5, months: 2, label: 'Drought' },
        ],
      },
    ],
  },
  {
    id: 'wind',
    title: 'Windstorm',
    bad: true,
    needs: ['house', 'barn', 'shop', 'cabin'],
    text: 'A big oak came down across a roof.',
    choices: [
      {
        label: 'Repair it yourselves ({cost})',
        cost: 350_000,
        scales: true,
        withSkill: { skill: 'carpentry', cost: 150_000, note: 'Carpentry skills cut the cost' },
      },
      {
        label: 'Insurance claim ($1,000 deductible)',
        note: 'A $150/mo higher premium',
        cost: 100_000,
        effects: [{ type: 'expense', name: 'Higher insurance premium', amount: 15_000 }],
      },
    ],
  },
  {
    id: 'truck',
    title: 'Truck broke down',
    bad: true,
    text: 'The farm truck needs a new transmission.',
    choices: [
      {
        label: 'Fix it ({cost})',
        cost: 200_000,
        scales: true,
        withSkill: { skill: 'mechanic', cost: 100_000 },
      },
    ],
  },
  {
    id: 'injury',
    title: 'Injury',
    bad: true,
    person: true,
    text: '{name} sprained an ankle mending fence.',
    choices: [
      {
        label: 'Rest up',
        note: '{name} works half hours for 2 months',
        effects: [{ type: 'hours', mult: 0.5, months: 2, label: '{name} injured' }],
      },
      { label: 'Hire help ({cost})', cost: 80_000 },
    ],
  },
  {
    id: 'market',
    title: 'Farmers market invite',
    bad: false,
    needs: ['garden', 'green'],
    text: 'The Saturday market has an open booth this season.',
    choices: [
      {
        label: 'Take the booth ({cost})',
        note: 'Vegetable sales +40% for 2 months',
        cost: 15_000,
        effects: [
          { type: 'output', target: 'garden', mult: 1.4, months: 2, label: 'Market booth' },
          { type: 'output', target: 'green', mult: 1.4, months: 2, label: 'Market booth' },
        ],
      },
      pass,
    ],
  },
  {
    id: 'bakery',
    title: 'Bakery wants eggs',
    bad: false,
    needs: ['coop'],
    text: 'A bakery in town wants a standing egg order.',
    choices: [
      {
        label: 'Sign the deal',
        note: 'Eggs +30% for 3 months',
        effects: [{ type: 'output', target: 'coop', mult: 1.3, months: 3, label: 'Bakery order' }],
      },
      pass,
    ],
  },
  {
    id: 'neighbor',
    title: 'Neighbor is selling',
    bad: false,
    text: 'The 2 acres next door are for sale at {cost}.',
    choices: [
      {
        label: 'Buy it ({cost})',
        note: 'Your plot grows by 2 acres',
        cost: 2_200_000,
        scales: true,
        mustAfford: true,
        effects: [{ type: 'acres', acres: 2 }],
      },
      pass,
    ],
  },
  {
    id: 'grant',
    title: 'Conservation grant',
    bad: false,
    needs: ['pond', 'orchard', 'solar'],
    text: 'A soil and water grant pays back part of your improvements.',
    choices: [{ label: 'Apply', note: '+$3,000', gain: 300_000 }],
  },
  {
    id: 'bumper',
    title: 'Bumper crop',
    bad: false,
    needs: ['garden', 'green', 'orchard'],
    text: 'Perfect weather. Everything is coming in at once.',
    choices: [
      {
        label: 'Can and sell the extra',
        note: 'Food sales +50% this month',
        effects: [{ type: 'output', target: 'food', mult: 1.5, months: 1, label: 'Bumper crop' }],
      },
    ],
  },
];
