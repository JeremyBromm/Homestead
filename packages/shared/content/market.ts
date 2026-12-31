import type { MarketPrices } from '../src/types';

/** Starting prices: rough US estimates, in cents per unit. */
export const STARTING_MARKET: MarketPrices = {
  eggs: { label: 'Eggs, farm-direct', unit: 'dozen', price: 450 },
  produce: { label: 'Garden vegetables', unit: 'lb', price: 250 },
  apples: { label: 'Apples', unit: 'lb', price: 180 },
  honey: { label: 'Raw honey', unit: 'lb', price: 1000 },
  beef: { label: 'Freezer beef, hanging', unit: 'lb', price: 550 },
  feed: { label: 'Layer feed', unit: '50 lb bag', price: 2000 },
  hay: { label: 'Hay', unit: 'small bale', price: 900 },
  build: { label: 'Home construction', unit: 'sq ft', price: 16500 },
  outbuild: { label: 'Pole barn / shop', unit: 'sq ft', price: 3000 },
};
