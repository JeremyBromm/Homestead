type Triangle = [number, number, number][];

/**
 * A gable roof over a `w` × `d` footprint, its ridge running east to west as on the map.
 * The slopes and the two gable ends come apart, as they take different colours. Corners
 * are listed anticlockwise seen from outside, which is the side that gets lit.
 */
export function gable(w: number, d: number, rise: number, overhang: number) {
  const x = w / 2;
  const z = d / 2;
  const edge = x + overhang;
  const eave = z + overhang;
  // The slopes carry on down past the walls.
  const low = -(rise * overhang) / z;
  const slopes: Triangle[] = [
    [
      [-edge, low, eave],
      [edge, low, eave],
      [edge, rise, 0],
    ],
    [
      [-edge, low, eave],
      [edge, rise, 0],
      [-edge, rise, 0],
    ],
    [
      [edge, low, -eave],
      [-edge, low, -eave],
      [-edge, rise, 0],
    ],
    [
      [edge, low, -eave],
      [-edge, rise, 0],
      [edge, rise, 0],
    ],
  ];
  const ends: Triangle[] = [
    [
      [x, 0, z],
      [x, 0, -z],
      [x, rise, 0],
    ],
    [
      [-x, 0, -z],
      [-x, 0, z],
      [-x, rise, 0],
    ],
  ];
  return {
    slopes: new Float32Array(slopes.flat(2)),
    ends: new Float32Array(ends.flat(2)),
  };
}

/**
 * A hip roof: four slopes up to a ridge along the longer side, which is a point on a square.
 * Wound like `gable`, and it carries on down past the walls in the same way.
 */
export function hip(w: number, d: number, rise: number, overhang: number) {
  const inset = Math.min(w, d) / 2;
  const x = w / 2 + overhang;
  const z = d / 2 + overhang;
  const low = -(rise * overhang) / inset;
  const rx = w / 2 - inset;
  const rz = d / 2 - inset;
  // Eaves anticlockwise from above, from the front left, and the ridge point over each.
  const eaves: Triangle = [
    [-x, low, z],
    [x, low, z],
    [x, low, -z],
    [-x, low, -z],
  ];
  const ridge: Triangle = [
    [-rx, rise, rz],
    [rx, rise, rz],
    [rx, rise, -rz],
    [-rx, rise, -rz],
  ];
  const slopes: Triangle[] = [];
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    slopes.push([eaves[i]!, eaves[j]!, ridge[j]!]);
    // Along the short sides the two ridge points are one, leaving a single triangle.
    if (String(ridge[i]) !== String(ridge[j])) slopes.push([eaves[i]!, ridge[j]!, ridge[i]!]);
  }
  return new Float32Array(slopes.flat(2));
}
