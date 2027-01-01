import { useThree } from '@react-three/fiber';
import { plotSide, type GameState, type Id } from '@homestead/sim';
import { useEffect, useRef } from 'react';
import { PerspectiveCamera, Plane, Raycaster, Vector2, Vector3, type Object3D } from 'three';
import { hitTest } from '../map/hit';
import { tapTracker } from '../scene/camera3d';
import { SELECTED } from '../scene/colors';
import { toWorld, type SceneItem } from '../scene/model';
import { Box } from './Box';

const GROUND = new Plane(new Vector3(0, 1, 0), 0);

const itemOf = (object: Object3D | null): Id | null =>
  object && ((object.userData.itemId as Id | undefined) ?? itemOf(object.parent));

/** Selects what is tapped: an item, or nothing. Turning and pinching select nothing. */
export function TapToSelect({
  game,
  onSelect,
}: {
  game: GameState;
  onSelect: (id: Id | null) => void;
}) {
  const get = useThree((s) => s.get);
  // The element the orbit controls listen on, which also captures the pointer.
  const element = useThree((s) => (s.events.connected as HTMLElement) ?? s.gl.domElement);
  const latest = useRef({ game, onSelect });
  useEffect(() => {
    latest.current = { game, onSelect };
  });

  useEffect(() => {
    const tracker = tapTracker();
    const at = (e: PointerEvent) => ({ x: e.clientX, y: e.clientY });

    function pick(e: PointerEvent) {
      const { camera, scene, size, gl } = get();
      const { game, onSelect } = latest.current;
      const rect = gl.domElement.getBoundingClientRect();
      const ray = new Raycaster();
      ray.setFromCamera(
        new Vector2(
          ((e.clientX - rect.left) / rect.width) * 2 - 1,
          1 - ((e.clientY - rect.top) / rect.height) * 2,
        ),
        camera,
      );
      for (const hit of ray.intersectObjects(scene.children)) {
        const id = itemOf(hit.object);
        if (id) return onSelect(id);
      }
      // Nothing solid there. As on the map, small items can be tapped a little wide.
      const ground = ray.ray.intersectPlane(GROUND, new Vector3());
      if (!ground) return onSelect(null);
      const half = plotSide(game.plot.acres) / 2;
      const fov = ((camera as PerspectiveCamera).fov * Math.PI) / 180;
      const pixelsPerFoot =
        size.height / (2 * camera.position.distanceTo(ground) * Math.tan(fov / 2));
      onSelect(hitTest(game, { x: ground.x + half, y: ground.z + half }, pixelsPerFoot));
    }

    const down = (e: PointerEvent) => e.button === 0 && tracker.down(e.pointerId, at(e));
    const move = (e: PointerEvent) => tracker.move(e.pointerId, at(e));
    const up = (e: PointerEvent) => tracker.up(e.pointerId) && pick(e);
    const cancel = (e: PointerEvent) => tracker.cancel(e.pointerId);
    element.addEventListener('pointerdown', down);
    element.addEventListener('pointermove', move);
    element.addEventListener('pointerup', up);
    element.addEventListener('pointercancel', cancel);
    return () => {
      element.removeEventListener('pointerdown', down);
      element.removeEventListener('pointermove', move);
      element.removeEventListener('pointerup', up);
      element.removeEventListener('pointercancel', cancel);
    };
  }, [element, get]);

  return null;
}

/** A frame on the ground around the selected item. */
export function Outline({ item, side }: { item: SceneItem; side: number }) {
  const { x, y, w, h } = item.bounds;
  const wide = w + 6;
  const deep = h + 6;
  const line = 2.5;
  return (
    <group position={toWorld({ x: x + w / 2, y: y + h / 2 }, side)}>
      {[-1, 1].map((end) => (
        <group key={end}>
          <Box size={[wide, 1, line]} at={[0, 0.6, (end * deep) / 2]} color={SELECTED} />
          <Box size={[line, 1, deep]} at={[(end * wide) / 2, 0.6, 0]} color={SELECTED} />
        </group>
      ))}
    </group>
  );
}
