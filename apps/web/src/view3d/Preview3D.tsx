/** One building on its own, as it is being designed. Drag to turn it, pinch to zoom. */
import { OrbitControls } from '@react-three/drei';
import { Canvas, useThree } from '@react-three/fiber';
import type { BuildingTemplate } from '@homestead/sim';
import { useLayoutEffect, useState } from 'react';
import { daylight, DEFAULT_HOUR, mix } from '../scene/daylight';
import type { SceneItem } from '../scene/model';
import { loadQuality, QUALITY } from '../scene/quality';
import { usePalette } from '../scene/usePalette';
import { Building, buildingSize, hasBuilding } from './Building';
import { keepForOffline } from './keep';

const FOV = 45;

export interface Preview3DProps {
  template: BuildingTemplate;
  /** The game month, so the grass matches the season. */
  month: number;
}

/** Looks from in front and to one side, far enough back that the building fits as it turns. */
function Look({ reach, height }: { reach: number; height: number }) {
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const invalidate = useThree((s) => s.invalidate);
  // Worked out once: turning and zooming are the player's after that.
  const [start] = useState(() => {
    const half = (FOV * Math.PI) / 360;
    const narrow = Math.min(half, Math.atan(Math.tan(half) * (size.width / size.height)));
    const away = Math.hypot(reach, height / 2) / Math.sin(narrow);
    const target: [number, number, number] = [0, height / 2, 0];
    return {
      away,
      target,
      position: [away * 0.45, height / 2 + away * 0.37, away * 0.81] as const,
    };
  });

  useLayoutEffect(() => {
    camera.position.set(...start.position);
    camera.lookAt(...start.target);
    invalidate();
  }, [camera, start, invalidate]);

  return (
    <OrbitControls
      makeDefault
      target={start.target}
      enablePan={false}
      minDistance={start.away * 0.5}
      maxDistance={start.away * 2}
      maxPolarAngle={Math.PI * 0.47}
    />
  );
}

export function Preview3D({ template, month }: Preview3DProps) {
  const { dpr, antialias, windows } = QUALITY[loadQuality()];
  const palette = usePalette(month);
  const light = daylight(DEFAULT_HOUR);
  const item: SceneItem = {
    id: 'preview',
    template,
    centre: { x: 0, y: 0 },
    rotation: 0,
    bounds: { x: 0, y: 0, ...template.footprint },
  };
  // The designer only makes the kinds that are drawn as buildings.
  if (!hasBuilding(item)) return null;
  const { reach, height } = buildingSize(item.template);

  return (
    <Canvas
      flat
      frameloop="demand"
      dpr={dpr}
      gl={{ antialias }}
      camera={{ fov: FOV, near: 1, far: 5000 }}
      onCreated={keepForOffline}
    >
      <color attach="background" args={[mix(palette.outside, light.sky, light.skyAmount)]} />
      <ambientLight color={light.ambientColor} intensity={light.ambient} />
      <directionalLight position={light.sun} color={light.sunColor} intensity={light.sunlight} />
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[reach * 1.6, 48]} />
        <meshLambertMaterial color={palette.grass} />
      </mesh>
      {/* Lifted a hair, so the porch floor doesn't flicker against the grass. */}
      <group position={[0, 0.05, 0]}>
        <Building item={item} side={0} windows={windows} />
      </group>
      <Look reach={reach} height={height} />
    </Canvas>
  );
}
