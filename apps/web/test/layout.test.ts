import { CATALOG } from '@homestead/sim';
import { describe, expect, it } from 'vitest';
import {
  HIVES,
  gardenPlants,
  gardenRows,
  hens,
  orchardTrees,
  surroundingTrees,
} from '../src/scene/layout';

const size = (id: string) => CATALOG.find((t) => t.id === id)!.footprint;

describe('what stands where', () => {
  it('plants the orchard’s 20 trees inside it', () => {
    const { w, h } = size('orchard');
    const trees = orchardTrees(w, h);
    expect(trees).toHaveLength(20);
    expect(trees.every(({ x, y }) => x > 0 && x < w && y > 0 && y < h)).toBe(true);
  });

  it('keeps crops, hens and hives inside their footprints', () => {
    const garden = size('garden');
    expect(gardenRows(garden.h).every((y) => y + 3 <= garden.h)).toBe(true);
    expect(gardenPlants(garden.w).every((x) => x < garden.w)).toBe(true);
    const coop = size('coop');
    expect(hens(coop.w, coop.h).every(({ x, y }) => x < coop.w && y < coop.h)).toBe(true);
    expect(HIVES.at(-1)! + 3).toBeLessThanOrEqual(size('bees').w);
  });

  it('keeps the surrounding trees off the plot', () => {
    const trees = surroundingTrees(400);
    expect(trees.length).toBeGreaterThan(30);
    expect(trees.some(({ x, y }) => x > 0 && x < 400 && y > 0 && y < 400)).toBe(false);
  });
});
