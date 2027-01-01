import { fencePosts } from '../scene/model';
import { Box } from './Box';
import { Instances } from './Instances';

/** Posts and a rail round a `w` × `d` rectangle centred on the origin. */
export function Fence({
  w,
  d,
  color,
  height,
}: {
  w: number;
  d: number;
  color: string;
  height: number;
}) {
  const post = height * 0.28;
  const rail = height * 0.14;
  return (
    <>
      <Instances
        places={fencePosts(w, d).map(([x, z]) => ({
          at: [x, height / 2, z],
          size: [post, height, post],
        }))}
      >
        <boxGeometry />
        <meshLambertMaterial color={color} />
      </Instances>
      {[-1, 1].map((end) => (
        <group key={end}>
          <Box size={[w, rail, rail * 0.75]} at={[0, height * 0.7, (end * d) / 2]} color={color} />
          <Box size={[rail * 0.75, rail, d]} at={[(end * w) / 2, height * 0.7, 0]} color={color} />
        </group>
      ))}
    </>
  );
}
