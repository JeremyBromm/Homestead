/**
 * Everything on the land that isn't a building. Each part is written in the 2D map's own
 * terms, feet from the item's top-left corner, so the two views line up.
 */
import type { BuildingKind } from '@homestead/sim';
import type { ReactNode } from 'react';
import { LAND, type Palette } from '../scene/colors';
import {
  CATTLE,
  HIVES,
  ORCHARD_TREE_RADIUS,
  TROUGH,
  gardenPlants,
  gardenRows,
  greenhouseBeds,
  hens,
  orchardTrees,
  solarRows,
} from '../scene/layout';
import { toWorld, yaw, type SceneItem } from '../scene/model';
import { Box } from './Box';
import { Roof } from './Building';
import { Fence } from './Fence';
import { Instances } from './Instances';
import { Trees } from './Trees';

type Kind = Exclude<BuildingKind, 'house' | 'cabin' | 'barn' | 'shop'>;
interface Props {
  w: number;
  d: number;
  palette: Palette;
}

/** Turns a spot on the 2D drawing into one measured from the middle of the footprint. */
const place =
  ({ w, d }: Props) =>
  (x: number, y: number, up: number): [number, number, number] => [x - w / 2, up, y - d / 2];

/** Flat ground of its own, a little above the grass and any photo. */
function Patch({ w, d, color }: { w: number; d: number; color: string }) {
  return <Box size={[w, 0.5, d]} at={[0, 0, 0]} color={color} />;
}

/** An oval disc, such as water. */
function Disc({
  rx,
  rz,
  at,
  height,
  color,
}: {
  rx: number;
  rz: number;
  at: [number, number, number];
  height: number;
  color: string;
}) {
  return (
    <mesh position={at} scale={[rx, height, rz]}>
      <cylinderGeometry args={[1, 1, 1, 24]} />
      <meshLambertMaterial color={color} />
    </mesh>
  );
}

const FEATURES: Record<Kind, (props: Props) => ReactNode> = {
  green: (props) => {
    const { w, d } = props;
    const at = place(props);
    return (
      <>
        <Patch w={w} d={d} color={LAND.soil} />
        {greenhouseBeds(d).map((y) => (
          <Box
            key={y}
            size={[w - 6, 1.5, 2]}
            at={at(w / 2, y + 1, 1)}
            color={LAND.glasshouseCrop}
          />
        ))}
        <mesh position={[0, 3.5, 0]}>
          <boxGeometry args={[w, 7, d]} />
          <meshLambertMaterial color={LAND.glass} transparent opacity={0.35} depthWrite={false} />
        </mesh>
        <group position={[0, 7, 0]}>
          <Roof w={w} d={d} color={LAND.glass} walls={LAND.glass} opacity={0.45} />
        </group>
        {[-1, -0.5, 0, 0.5, 1].flatMap((x) =>
          [-1, 1].map((face) => (
            <Box
              key={`${x}${face}`}
              size={[0.5, 7, 0.5]}
              at={[(x * w) / 2, 3.5, (face * d) / 2]}
              color="#ffffff"
            />
          )),
        )}
      </>
    );
  },

  garden: (props) => {
    const { w, d, palette } = props;
    const at = place(props);
    const rows = gardenRows(d);
    return (
      <>
        <Patch w={w} d={d} color={LAND.soil} />
        {rows.map((y) => (
          <Box key={y} size={[w - 4, 1, 3]} at={at(w / 2, y + 1.5, 0.5)} color={LAND.bed} />
        ))}
        <Instances
          places={(palette.crops ? rows : []).flatMap((y) =>
            gardenPlants(w).map((x) => ({ at: at(x, y + 1.5, 1.8), size: 1.2 })),
          )}
        >
          <icosahedronGeometry args={[1, 0]} />
          <meshLambertMaterial color={LAND.crop} flatShading />
        </Instances>
      </>
    );
  },

  orchard: (props) => {
    const { w, d, palette } = props;
    return (
      <>
        <Patch w={w} d={d} color={palette.field} />
        <Trees
          leaves={palette.leaves}
          trees={orchardTrees(w, d).map(({ x, y }) => ({
            x: x - w / 2,
            z: y - d / 2,
            r: ORCHARD_TREE_RADIUS,
          }))}
        />
      </>
    );
  },

  coop: (props) => {
    const { w, d } = props;
    const at = place(props);
    // The house fills the top-left of the run, as on the map.
    const house = { w: w * 0.4, d: d * 0.6 };
    const birds = hens(w, d);
    return (
      <>
        <Patch w={w} d={d} color={LAND.coopYard} />
        <Fence w={w} d={d} color={LAND.coopFence} height={3} />
        <group position={at(house.w / 2, house.d / 2, 0)}>
          <Box size={[house.w, 5, house.d]} at={[0, 2.5, 0]} color={LAND.coopYard} />
          <group position={[0, 5, 0]}>
            <Roof w={house.w} d={house.d} color={LAND.coopRoof} walls={LAND.coopRoof} />
          </group>
        </group>
        <Instances places={birds.map(({ x, y }) => ({ at: at(x, y, 0.9), size: 0.8 }))}>
          <icosahedronGeometry args={[1, 0]} />
          <meshLambertMaterial color={LAND.hen} flatShading />
        </Instances>
      </>
    );
  },

  bees: (props) => {
    const at = place(props);
    return HIVES.map((x) => (
      <group key={x} position={at(x + 1.5, 5, 0)}>
        <Box size={[3, 3, 4]} at={[0, 2, 0]} color={LAND.hive} />
        <Box size={[3.4, 0.6, 4.4]} at={[0, 3.8, 0]} color={LAND.hiveEdge} />
      </group>
    ));
  },

  cattle: (props) => {
    const { w, d, palette } = props;
    const at = place(props);
    return (
      <>
        <Patch w={w} d={d} color={palette.field} />
        <Fence w={w} d={d} color={LAND.pastureFence} height={5} />
        <Box
          size={[TROUGH.w, 2, TROUGH.h]}
          at={at(TROUGH.x + TROUGH.w / 2, TROUGH.y + TROUGH.h / 2, 1)}
          color={LAND.trough}
        />
        {CATTLE.map(({ x, y, hide }) => (
          <group key={x} position={at(x, y, 0)}>
            <Box size={[11, 4.5, 5]} at={[0, 4.5, 0]} color={hide} />
            <Box size={[3.5, 3, 3]} at={[7, 6.5, 0]} color={hide} />
            <Box size={[3, 0.3, 3]} at={[-2, 6.8, -0.5]} color={LAND.cattlePatch} />
            <Instances
              places={[-4, 4].flatMap((lx) =>
                [-1.6, 1.6].map((lz) => ({
                  at: [lx, 1.25, lz] as [number, number, number],
                  size: [1.2, 2.5, 1.2] as [number, number, number],
                })),
              )}
            >
              <boxGeometry />
              <meshLambertMaterial color={hide} />
            </Instances>
          </group>
        ))}
      </>
    );
  },

  pond: (props) => {
    const { w, d } = props;
    const at = place(props);
    return (
      <>
        <Disc rx={w / 2} rz={d / 2} at={[0, 0, 0]} height={0.5} color={LAND.pondEdge} />
        <Disc rx={w / 2 - 4} rz={d / 2 - 4} at={[0, 0.2, 0]} height={0.5} color={LAND.water} />
        <Disc
          rx={w * 0.15}
          rz={d * 0.08}
          at={at(w * 0.4, d * 0.38, 0.4)}
          height={0.4}
          color={LAND.ripple}
        />
      </>
    );
  },

  well: () => (
    <>
      <Disc rx={5} rz={5} at={[0, 1.5, 0]} height={3} color={LAND.stone} />
      <Disc rx={3} rz={3} at={[0, 3, 0]} height={0.2} color={LAND.wellWater} />
      {[-4.5, 4.5].map((x) => (
        <Box key={x} size={[0.8, 8, 0.8]} at={[x, 4, 0]} color={LAND.timber} />
      ))}
      <Box size={[10, 0.8, 2]} at={[0, 8, 0]} color={LAND.timber} />
    </>
  ),

  solar: (props) => {
    const { w, d } = props;
    const at = place(props);
    return (
      <>
        <Patch w={w} d={d} color={LAND.panelBase} />
        {solarRows(d).map((y) => (
          // Tilted to face south.
          <group key={y} position={at(w / 2, y + 2.5, 2.5)} rotation={[0.45, 0, 0]}>
            <Box size={[w - 2, 0.3, 5]} at={[0, 0, 0]} color={LAND.panelEdge} />
            <Box size={[w - 2.6, 0.2, 4.4]} at={[0, 0.2, 0]} color={LAND.panel} />
          </group>
        ))}
      </>
    );
  },
};

/** An item that isn't a building, drawn around the middle of its footprint and turned. */
export function Feature({
  item,
  side,
  palette,
}: {
  item: SceneItem;
  side: number;
  palette: Palette;
}) {
  const { template, centre, rotation } = item;
  const { w, h } = template.footprint;
  // View3D sends the buildings elsewhere.
  const Parts = FEATURES[template.kind as Kind];
  return (
    <group position={toWorld(centre, side)} rotation={[0, yaw(rotation), 0]}>
      <Parts w={w} d={h} palette={palette} />
    </group>
  );
}
