import type { ReactNode } from 'react';
import { Object3D } from 'three';

export interface Placing {
  at: [number, number, number];
  /** Stretches the shape, which is usually one foot across. */
  size?: number | [number, number, number];
}

/** Many copies of one shape in a single draw call. Give the geometry and material inside. */
export function Instances({ places, children }: { places: Placing[]; children: ReactNode }) {
  if (!places.length) return null;
  return (
    <instancedMesh
      // Keyed, so a different count gets a new buffer.
      key={places.length}
      args={[undefined, undefined, places.length]}
      ref={(mesh) => {
        if (!mesh) return;
        const one = new Object3D();
        places.forEach(({ at, size = 1 }, i) => {
          one.position.set(...at);
          if (typeof size === 'number') one.scale.setScalar(size);
          else one.scale.set(...size);
          one.updateMatrix();
          mesh.setMatrixAt(i, one.matrix);
        });
        mesh.instanceMatrix.needsUpdate = true;
        mesh.computeBoundingSphere();
      }}
    >
      {children}
    </instancedMesh>
  );
}
