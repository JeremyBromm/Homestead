import { CATALOG, itemBounds, type Rotation } from '@homestead/sim';
import { Euler, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { toWorld, yaw } from '../src/scene/model';
import { gable, hip } from '../src/view3d/shapes';

describe('3D placement', () => {
  const side = 400;
  // A barn is 60 × 40 ft, so a quarter turn changes the ground it covers.
  const size = CATALOG.find((t) => t.id === 'barn')!.footprint;
  const item = { x: 100, y: 200 };
  const centre = { x: item.x + size.w / 2, y: item.y + size.h / 2 };

  it.each([0, 90, 180, 270] as Rotation[])('covers the same ground as 2D at %i°', (rotation) => {
    const corners = [-1, 1].flatMap((i) =>
      [-1, 1].map((j) =>
        new Vector3((i * size.w) / 2, 0, (j * size.h) / 2)
          .applyEuler(new Euler(0, yaw(rotation), 0))
          .add(new Vector3(...toWorld(centre, side))),
      ),
    );
    const xs = corners.map((c) => c.x + side / 2);
    const ys = corners.map((c) => c.z + side / 2);
    const covered = {
      x: Math.min(...xs),
      y: Math.min(...ys),
      w: Math.max(...xs) - Math.min(...xs),
      h: Math.max(...ys) - Math.min(...ys),
    };
    const flat = itemBounds({ ...item, rotation }, size);
    for (const key of ['x', 'y', 'w', 'h'] as const) expect(covered[key]).toBeCloseTo(flat[key]);
  });

  it('turns the front clockwise, as the map does', () => {
    // The front faces south; a quarter turn clockwise, seen from above, faces it west.
    const front = new Vector3(0, 0, 1).applyEuler(new Euler(0, yaw(90), 0));
    expect(front.x).toBeCloseTo(-1);
    expect(front.z).toBeCloseTo(0);
  });
});

it('winds every roof face outward, so it is lit from outside', () => {
  const { slopes, ends } = gable(60, 40, 11, 1);
  for (const positions of [slopes, ends]) {
    for (let at = 0; at < positions.length; at += 9) {
      const [a, b, c] = [0, 3, 6].map((o) => new Vector3().fromArray(positions, at + o)) as [
        Vector3,
        Vector3,
        Vector3,
      ];
      const normal = b.clone().sub(a).cross(c.clone().sub(a));
      // Away from a point inside the roof.
      expect(normal.dot(a.clone().sub(new Vector3(0, 1, 0)))).toBeGreaterThan(0);
    }
  }
});

it.each([
  [60, 40],
  [30, 50],
  [24, 24],
])('winds every face of a %i × %i hip roof outward', (w, d) => {
  const positions = hip(w, d, 10, 1);
  // A square has no ridge, so each side is a single triangle.
  expect(positions.length / 9).toBe(w === d ? 4 : 6);
  for (let at = 0; at < positions.length; at += 9) {
    const [a, b, c] = [0, 3, 6].map((o) => new Vector3().fromArray(positions, at + o)) as [
      Vector3,
      Vector3,
      Vector3,
    ];
    const normal = b.clone().sub(a).cross(c.clone().sub(a));
    expect(normal.dot(a.clone().sub(new Vector3(0, 1, 0)))).toBeGreaterThan(0);
  }
});
