/**
 * The plot in 3D. Everything here, with three.js, is downloaded only when 3D is first
 * opened, so nothing outside this folder may import from it except through `lazy`.
 */
import { OrbitControls } from '@react-three/drei';
import { Canvas } from '@react-three/fiber';
import { plotSide, type GameState } from '@homestead/sim';
import { sceneItems } from '../scene/model';
import { usePalette } from '../scene/usePalette';
import { Building, hasBuilding } from './Building';
import { Feature } from './Feature';
import { Ground } from './Ground';

/** Asks the offline worker to keep the 3D files, now that this player uses them. */
function keepForOffline() {
  void navigator.serviceWorker?.ready.then((r) => r.active?.postMessage('keep-3d'));
}

export default function View3D({ game, photo }: { game: GameState; photo: string | null }) {
  const side = plotSide(game.plot.acres);
  const palette = usePalette();

  return (
    // `flat` keeps colours the same as on the 2D map. Frames are drawn only on a change.
    <Canvas
      flat
      frameloop="demand"
      dpr={[1, 2]}
      // Looking north from above the near edge, so it lines up with the 2D map.
      camera={{ position: [0, side * 0.8, side * 1.1], fov: 45, near: 1, far: side * 20 }}
      onCreated={({ camera, size }) => {
        // A tall screen sees less to the sides, so start further back to fit the plot.
        camera.position.multiplyScalar(Math.max(1, 1.3 / (size.width / size.height)));
        camera.lookAt(0, 0, 0);
        keepForOffline();
      }}
    >
      <color attach="background" args={[palette.outside]} />
      <ambientLight intensity={2} />
      <directionalLight position={[-1, 2, 1]} intensity={1.5} />
      <Ground side={side} palette={palette} photo={photo} opacity={game.plot.photo?.opacity} />
      {sceneItems(game).map((item) =>
        hasBuilding(item) ? (
          <Building key={item.id} item={item} side={side} />
        ) : (
          <Feature key={item.id} item={item} side={side} palette={palette} />
        ),
      )}
      {/* One finger turns, two fingers zoom and slide. It stays above the ground. */}
      <OrbitControls
        makeDefault
        minDistance={40}
        maxDistance={side * 4}
        maxPolarAngle={Math.PI * 0.47}
      />
    </Canvas>
  );
}
