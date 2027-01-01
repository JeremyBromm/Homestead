import { LAND } from '../scene/colors';
import { Instances } from './Instances';

/** Low-poly trees. `r` is the radius of the crown, as the 2D map draws it. */
export function Trees({
  trees,
  leaves,
}: {
  trees: { x: number; z: number; r: number }[];
  leaves: string;
}) {
  return (
    <>
      <Instances places={trees.map(({ x, z, r }) => ({ at: [x, r * 0.5, z], size: r }))}>
        <cylinderGeometry args={[0.12, 0.18, 1, 5]} />
        <meshLambertMaterial color={LAND.trunk} />
      </Instances>
      <Instances places={trees.map(({ x, z, r }) => ({ at: [x, r * 1.6, z], size: r }))}>
        <icosahedronGeometry args={[1, 0]} />
        <meshLambertMaterial color={leaves} flatShading />
      </Instances>
    </>
  );
}
