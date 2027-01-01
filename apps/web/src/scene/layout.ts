/**
 * Where the things inside an item stand (trees, crops, animals), so that both views put them
 * in the same places. Feet from the item's top-left corner before rotation.
 */
import { createRng } from '@homestead/sim';

const steps = (from: number, below: number, by: number) =>
  Array.from({ length: Math.max(0, Math.ceil((below - from) / by)) }, (_, i) => from + i * by);

export const ORCHARD_TREE_RADIUS = 5;
export const orchardTrees = (w: number, h: number) =>
  steps(8, h, 15).flatMap((y) => steps(8, w, 15).map((x) => ({ x, y })));

/** Top edge of each 3 ft garden row, and where the plants sit along it. */
export const gardenRows = (h: number) => steps(2, h - 2, 5);
export const gardenPlants = (w: number) => steps(4, w - 3, 3);

/** Top edge of each 2 ft bed in a greenhouse. */
export const greenhouseBeds = (h: number) => steps(3, h - 2, 4);

/** Top edge of each 5 ft row of panels. */
export const solarRows = (h: number) => steps(1, h, 6.5);

/** Left edge of each of the four 3 × 4 ft hives, whose top is 3 ft down. */
export const HIVES = [0, 1, 2, 3].map((i) => 1 + i * 3.8);

export function hens(w: number, h: number) {
  const rng = createRng(7);
  return Array.from({ length: 9 }, () => {
    const x = w * 0.5 + rng.next() * w * 0.45;
    const y = 2 + rng.next() * (h - 4);
    return { x, y };
  });
}

export const CATTLE = [
  { x: 80, y: 70, hide: '#2d2d2d' },
  { x: 120, y: 110, hide: '#5a3a28' },
];
export const TROUGH = { x: 10, y: 10, w: 20, h: 6 };

/** Trees beyond the fence of a square plot, in feet from its top-left corner. */
export function surroundingTrees(side: number) {
  const rng = createRng(11);
  const trees = Array.from({ length: 70 }, () => {
    const x = -side * 0.6 + rng.next() * side * 2.2;
    const y = -side * 0.6 + rng.next() * side * 2.2;
    const r = 6 + rng.next() * 6;
    return { x, y, r };
  });
  return trees.filter(({ x, y }) => !(x > -12 && x < side + 12 && y > -12 && y < side + 12));
}
