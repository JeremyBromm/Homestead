import type { Season } from '../src/types';

/** Output multiplier by calendar month, January first. */
export const SEASONS: Record<Season, readonly number[]> = {
  all: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
  eggs: [0.6, 0.7, 1, 1, 1, 1, 1, 1, 1, 0.9, 0.7, 0.6],
  gh: [0.6, 0.6, 0.8, 1, 1, 1, 1, 1, 1, 1, 0.8, 0.6],
  grow: [0, 0, 0, 0.4, 1, 1, 1, 1, 1, 0.6, 0, 0],
  summer: [0, 0, 0, 0, 0, 0, 1, 1, 1, 0, 0, 0],
  fall: [0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 0, 0],
  oct: [0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0],
};

export const RULES = {
  labor: {
    /** People younger than this count for at most `childMaxHours` a week. */
    adultAge: 12,
    childMaxHours: 5,
  },
  skills: {
    /** Output multiplier when anyone has the building's skill. */
    outputBonus: 1.15,
    /** Food (not beef) sells for more when anyone can cook. */
    cookingBonus: 1.1,
    carpentryCostMult: 0.9,
    /** Taken off a new loan's rate when anyone has the finance skill. */
    financeDiscountBps: 50,
  },
  propertyTax: {
    /** 0 = January; charged in December. */
    month: 11,
    landValuePerAcre: 900_000,
    improvementFactor: 0.85,
    rateBps: 110,
  },
  removal: {
    /** Share of today's cost returned for tearing down in challenge mode after the build month. */
    salvageRate: 0.4,
  },
  design: {
    minFeet: 8,
    maxFeet: 200,
    finishBps: { basic: 8_500, standard: 10_000, premium: 13_500 },
    /** Monthly upkeep in cents per square foot. */
    upkeepPerSqft: { home: 12, outbuilding: 3 },
    roofColors: {
      clay: '#9a4a35',
      slate: '#4f5a63',
      forest: '#3f5e3a',
      barn: '#b23a2e',
      sand: '#b59a6a',
    },
  },
} as const;
