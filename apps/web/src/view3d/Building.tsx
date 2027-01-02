import { useEffect, useMemo } from 'react';
import { RULES } from '@homestead/sim';
import { BufferAttribute, BufferGeometry, DoubleSide } from 'three';
import { TRIM, roofColor } from '../scene/colors';
import { hasPorch, toWorld, yaw, type SceneItem } from '../scene/model';
import { Box } from './Box';
import { gable, hip } from './shapes';

/** How each kind looks from the side, in feet. `story` is the height of one floor's walls. */
const LOOKS = {
  house: { story: 10, walls: '#e9ddc4', door: { w: 4, h: 7 } },
  cabin: { story: 9, walls: '#a9845a', door: { w: 3, h: 7 } },
  barn: { story: 14, walls: '#a8362c', door: { w: 14, h: 11 } },
  shop: { story: 12, walls: '#c3c9cc', door: { w: 10, h: 9 } },
};
const GLASS = '#35505f';
const DOOR = '#5a3d28';

type Kind = keyof typeof LOOKS;
type Built = SceneItem & { template: { kind: Kind } };

export const hasBuilding = (item: SceneItem): item is Built => item.template.kind in LOOKS;

const porched = (t: Built['template']) => (t.kind === 'house' || t.kind === 'cabin') && hasPorch(t);

/** How high the roof stands above the walls. */
export const roofRise = ({ design, footprint: { w, h } }: Built['template']) =>
  design?.roofStyle === 'flat' ? 0 : 0.28 * (design?.roofStyle === 'hip' ? Math.min(w, h) : h);

function HipRoof({ w, d, rise, color }: { w: number; d: number; rise: number; color: string }) {
  const shape = useMemo(() => hip(w, d, rise, 1), [w, d, rise]);
  return (
    <mesh geometry={useTriangles(shape)}>
      <meshLambertMaterial color={color} side={DoubleSide} />
    </mesh>
  );
}

/** How far a building reaches from the middle of its footprint, and how high, in feet. */
export function buildingSize(template: Built['template']) {
  const { kind, design, footprint } = template;
  const { w, h: d } = footprint;
  const walls = LOOKS[kind].story * (design?.stories ?? 1);
  // The ridge, and the chimney or cupola that stands a little above it.
  const height = walls + d * 0.28 + 4;
  // A porch sticks out past the front wall.
  const front = 0.5 + (porched(template) ? RULES.design.porch.depthShare : 0);
  return { reach: Math.hypot(w / 2, d * front), height };
}

function useTriangles(positions: Float32Array) {
  const geometry = useMemo(() => {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(positions, 3));
    g.computeVertexNormals();
    return g;
  }, [positions]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return geometry;
}

export function Roof({
  w,
  d,
  color,
  walls,
  opacity = 1,
}: {
  w: number;
  d: number;
  color: string;
  walls: string;
  /** Less than 1 for glass. */
  opacity?: number;
}) {
  const see = opacity < 1 ? { transparent: true, opacity, depthWrite: false } : {};
  const shape = useMemo(() => gable(w, d, d * 0.28, 1), [w, d]);
  return (
    <>
      <mesh geometry={useTriangles(shape.slopes)}>
        {/* Both sides, as the underside shows at the overhang. */}
        <meshLambertMaterial color={color} side={DoubleSide} {...see} />
      </mesh>
      <mesh geometry={useTriangles(shape.ends)}>
        <meshLambertMaterial color={walls} {...see} />
      </mesh>
    </>
  );
}

/** Windows along the front and back of each floor, leaving room for the front door. */
function Windows({ w, d, story, stories }: Record<'w' | 'd' | 'story' | 'stories', number>) {
  const count = Math.max(1, Math.floor(w / 10));
  return Array.from({ length: stories }, (_, floor) =>
    Array.from({ length: count }, (_, i) => {
      const x = ((i + 0.5) / count - 0.5) * w;
      const y = floor * story + story * 0.55;
      return [1, -1].map(
        (face) =>
          !(floor === 0 && face === 1 && Math.abs(x) < 4) && (
            <Box
              key={`${floor}-${i}-${face}`}
              size={[3, 3.5, 0.3]}
              at={[x, y, (face * d) / 2]}
              color={GLASS}
            />
          ),
      );
    }),
  );
}

/** A building, drawn around the middle of its footprint and then turned into place. */
export function Building({ item, side, windows }: { item: Built; side: number; windows: boolean }) {
  const { template, centre, rotation } = item;
  const { kind, design } = template;
  const { w, h: d } = template.footprint;
  const look = LOOKS[kind];
  const stories = design?.stories ?? 1;
  const height = look.story * stories;
  const home = kind === 'house' || kind === 'cabin';
  const color = roofColor(kind, design);
  const walls = design?.siding ?? look.walls;
  const rise = roofRise(template);
  const porch = porched(template);
  const { widthShare, depthShare } = RULES.design.porch;
  // The porch, and the middle of it, out from the middle of the building.
  const porchW = w * widthShare;
  const porchD = d * depthShare;
  const porchAt = (d + porchD) / 2;
  const chimney = Math.max(2, w * 0.06);

  return (
    <group position={toWorld(centre, side)} rotation={[0, yaw(rotation), 0]}>
      <Box size={[w, height, d]} at={[0, height / 2, 0]} color={walls} />
      <group position={[0, height, 0]}>
        {design?.roofStyle === 'flat' ? (
          <Box size={[w + 2, 1, d + 2]} at={[0, 0.5, 0]} color={color} />
        ) : design?.roofStyle === 'hip' ? (
          <HipRoof w={w} d={d} rise={rise} color={color} />
        ) : (
          <Roof w={w} d={d} color={color} walls={walls} />
        )}
      </group>
      {/* The front faces south, toward the bottom of the map. */}
      <Box
        size={[Math.min(look.door.w, w * 0.6), look.door.h, 0.5]}
        at={[0, look.door.h / 2, d / 2]}
        color={DOOR}
      />
      {home && windows && <Windows w={w} d={d} story={look.story} stories={stories} />}
      {home && (
        // Where the 2D map draws it, tall enough to clear the ridge.
        <Box
          size={[chimney, rise + 3, chimney]}
          at={[w * 0.2 + chimney / 2, height + (rise + 3) / 2, -d * 0.38 + chimney / 2]}
          color={TRIM.chimney}
        />
      )}
      {porch && (
        <>
          <Box size={[porchW, 0.8, porchD]} at={[0, 0.4, porchAt]} color={TRIM.porch} />
          <Box size={[porchW, 0.5, porchD]} at={[0, 8.6, porchAt]} color={color} />
          {[-1, -1 / 3, 1 / 3, 1].map((at) => (
            <Box
              key={at}
              size={[0.6, 8.2, 0.6]}
              at={[at * (porchW / 2 - 0.5), 4.5, d / 2 + porchD - 0.5]}
              color={TRIM.porch}
            />
          ))}
        </>
      )}
      {kind === 'barn' && (
        <Box size={[6, 5, 6]} at={[0, height + rise + 1, 0]} color={TRIM.cupola} />
      )}
    </group>
  );
}
