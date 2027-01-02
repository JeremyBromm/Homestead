/**
 * The plot in 3D. Everything here, with three.js, is downloaded only when 3D is first
 * opened, so nothing outside this folder may import from it except through `lazy`.
 */
import { Canvas, useFrame } from '@react-three/fiber';
import { plotSide, type GameState, type Id } from '@homestead/sim';
import type { RefObject } from 'react';
import type { Camera3D } from '../scene/camera3d';
import { frameDrawn } from '../scene/frames';
import { sceneItems } from '../scene/model';
import { daylight, mix } from '../scene/daylight';
import { QUALITY, type Quality } from '../scene/quality';
import { usePalette } from '../scene/usePalette';
import { Building, hasBuilding } from './Building';
import { Controls } from './Controls';
import { Feature } from './Feature';
import { Ground } from './Ground';
import { keepForOffline } from './keep';
import { Outline, TapToSelect } from './Selecting';

// Part of this module so that there is only one 3D download.
export { Preview3D } from './Preview3D';

function CountFrames() {
  useFrame(() => frameDrawn());
  return null;
}

export interface View3DProps {
  game: GameState;
  photo: string | null;
  selectedId: Id | null;
  onSelect: (id: Id | null) => void;
  /** Where the camera was left, and where it is now. */
  camera: RefObject<Camera3D | null>;
  quality: Quality;
  /** The time of day to light it for, such as 14.5 for half past two. */
  hour: number;
  /** Circling the homestead, until the view is touched. */
  flying: boolean;
  onStopFlying: () => void;
}

export default function View3D(props: View3DProps) {
  const { game, photo, selectedId, onSelect, camera, quality, hour, flying, onStopFlying } = props;
  const { dpr, antialias, windows } = QUALITY[quality];
  const side = plotSide(game.plot.acres);
  const palette = usePalette(game.month);
  const light = daylight(hour);
  const items = sceneItems(game);
  const selected = items.find((i) => i.id === selectedId);

  return (
    // `flat` keeps colours the same as on the 2D map. Frames are drawn only on a change.
    <Canvas
      // Edge smoothing is fixed when the canvas is made, so a change of quality makes a new one.
      key={quality}
      flat
      frameloop="demand"
      dpr={dpr}
      gl={{ antialias }}
      camera={{ fov: 45, near: 1, far: side * 20 }}
      onCreated={keepForOffline}
    >
      <color attach="background" args={[mix(palette.outside, light.sky, light.skyAmount)]} />
      <ambientLight color={light.ambientColor} intensity={light.ambient} />
      <directionalLight position={light.sun} color={light.sunColor} intensity={light.sunlight} />
      <Ground side={side} palette={palette} photo={photo} opacity={game.plot.photo?.opacity} />
      {items.map((item) => (
        // Tagged, so a tap on any part of it selects it.
        <group key={item.id} userData={{ itemId: item.id }}>
          {hasBuilding(item) ? (
            <Building item={item} side={side} windows={windows} />
          ) : (
            <Feature item={item} side={side} palette={palette} />
          )}
        </group>
      ))}
      {selected && <Outline item={selected} side={side} />}
      <Controls game={game} saved={camera} flying={flying} onStop={onStopFlying} />
      <TapToSelect game={game} onSelect={onSelect} />
      <CountFrames />
    </Canvas>
  );
}
