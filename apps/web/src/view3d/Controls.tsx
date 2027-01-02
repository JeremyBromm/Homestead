import { OrbitControls } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { plotSide, type GameState } from '@homestead/sim';
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ComponentRef,
  type RefObject,
} from 'react';
import { flyStep, startCamera, type Camera3D } from '../scene/camera3d';

/**
 * One finger turns, two fingers zoom and slide, and it stays above the ground. Where the
 * camera is gets written to `saved`, so 3D comes back as it was left. While `flying`, it
 * circles what has been built until the view is touched.
 */
export function Controls({
  game,
  saved,
  flying,
  onStop,
}: {
  game: GameState;
  saved: RefObject<Camera3D | null>;
  flying: boolean;
  onStop: () => void;
}) {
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

  const goal = useMemo(
    () => (flying ? startCamera(game, size.width / size.height) : null),
    [flying, game, size],
  );
  // Frames are only drawn on request, so ask for the first one.
  useEffect(() => {
    if (flying) invalidate();
  }, [flying, invalidate]);
  useFrame((_, delta) => {
    const orbit = controls.current;
    if (!goal || !orbit || !saved.current) return;
    // A long gap, such as the app being in the background, must not jump the camera.
    const next = flyStep(saved.current, goal, Math.min(delta, 0.05));
    camera.position.set(...next.position);
    orbit.target.set(...next.target);
    orbit.update();
    saved.current = next;
    invalidate();
  });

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
      // A finger or the mouse wheel takes over from the fly-over.
      onStart={onStop}
      onChange={() => {
        const target = controls.current?.target;
        if (target)
          saved.current = { position: camera.position.toArray(), target: target.toArray() };
      }}
    />
  );
}
