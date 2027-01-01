import { OrbitControls } from '@react-three/drei';
import { useThree } from '@react-three/fiber';
import { plotSide, type GameState } from '@homestead/sim';
import { useLayoutEffect, useRef, useState, type ComponentRef, type RefObject } from 'react';
import { startCamera, type Camera3D } from '../scene/camera3d';

/**
 * One finger turns, two fingers zoom and slide, and it stays above the ground. Where the
 * camera is gets written to `saved`, so 3D comes back as it was left.
 */
export function Controls({ game, saved }: { game: GameState; saved: RefObject<Camera3D | null> }) {
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const invalidate = useThree((s) => s.invalidate);
  const controls = useRef<ComponentRef<typeof OrbitControls>>(null);
  // Worked out once: later buildings and resizes leave the camera alone.
  const [start] = useState(() => saved.current ?? startCamera(game, size.width / size.height));

  useLayoutEffect(() => {
    camera.position.set(...start.position);
    camera.lookAt(...start.target);
    saved.current = start;
    invalidate();
  }, [camera, start, saved, invalidate]);

  return (
    <OrbitControls
      ref={controls}
      makeDefault
      target={start.target}
      // Sliding stays level, so what it looks at is always a spot on the ground.
      screenSpacePanning={false}
      minDistance={40}
      maxDistance={plotSide(game.plot.acres) * 4}
      maxPolarAngle={Math.PI * 0.47}
      onChange={() => {
        const target = controls.current?.target;
        if (target)
          saved.current = { position: camera.position.toArray(), target: target.toArray() };
      }}
    />
  );
}
