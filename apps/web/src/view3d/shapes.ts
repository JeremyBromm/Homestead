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
