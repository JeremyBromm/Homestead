import { useThree } from '@react-three/fiber';
import { useEffect, useState } from 'react';
import { SRGBColorSpace, Texture, TextureLoader } from 'three';
import type { Palette } from '../scene/colors';
import { fencePosts } from '../scene/model';

const FLAT = [-Math.PI / 2, 0, 0] as const;
const POST = { height: 5, width: 1.4 };

function usePhotoTexture(url: string | null): Texture | null {
  const [loaded, setLoaded] = useState<{ url: string; texture: Texture } | null>(null);
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    if (!url) return;
    const texture = new TextureLoader().load(url, () => {
      setLoaded({ url, texture });
      invalidate();
    });
    texture.colorSpace = SRGBColorSpace;
    return () => texture.dispose();
  }, [url, invalidate]);
  // Never hand back the previous photo's texture.
  return loaded && loaded.url === url ? loaded.texture : null;
}

/** Grass, the plot photo, and the fence around the edge. The plot is centred on the origin. */
export function Ground({
  side,
  palette,
  photo,
  opacity = 1,
}: {
  side: number;
  palette: Palette;
  photo: string | null;
  opacity?: number;
}) {
  const texture = usePhotoTexture(photo);
  const posts = fencePosts(side);

  return (
    <>
      <mesh rotation={FLAT} position={[0, -0.5, 0]}>
        <planeGeometry args={[side * 7, side * 7]} />
        <meshLambertMaterial color={palette.outside} />
      </mesh>
      <mesh rotation={FLAT}>
        <planeGeometry args={[side, side]} />
        <meshLambertMaterial color={palette.grass} />
      </mesh>
      {texture && (
        <mesh rotation={FLAT} position={[0, 0.1, 0]}>
          <planeGeometry args={[side, side]} />
          <meshLambertMaterial map={texture} transparent opacity={opacity} />
        </mesh>
      )}
      {/* All the posts are one draw call. Keyed, so a new plot size gets a new buffer. */}
      <instancedMesh
        key={posts.length}
        args={[undefined, undefined, posts.length]}
        ref={(mesh) => {
          if (!mesh) return;
          const matrix = mesh.matrix.clone();
          posts.forEach(([x, z], i) => {
            mesh.setMatrixAt(i, matrix.makeTranslation(x, POST.height / 2, z));
          });
          mesh.instanceMatrix.needsUpdate = true;
          mesh.computeBoundingSphere();
        }}
      >
        <boxGeometry args={[POST.width, POST.height, POST.width]} />
        <meshLambertMaterial color="#e8e2d0" />
      </instancedMesh>
      {[-1, 1].map((end) => (
        <group key={end}>
          <mesh position={[0, POST.height * 0.7, (end * side) / 2]}>
            <boxGeometry args={[side, 0.8, 0.6]} />
            <meshLambertMaterial color="#e8e2d0" />
          </mesh>
          <mesh position={[(end * side) / 2, POST.height * 0.7, 0]}>
            <boxGeometry args={[0.6, 0.8, side]} />
            <meshLambertMaterial color="#e8e2d0" />
          </mesh>
        </group>
      ))}
    </>
  );
}
