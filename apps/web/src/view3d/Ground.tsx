import { useThree } from '@react-three/fiber';
import { useEffect, useState } from 'react';
import { SRGBColorSpace, Texture, TextureLoader } from 'three';
import type { Palette } from '../scene/colors';
import { surroundingTrees } from '../scene/layout';
import { toWorld } from '../scene/model';
import { Fence } from './Fence';
import { Trees } from './Trees';

const FLAT = [-Math.PI / 2, 0, 0] as const;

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
  const trees = surroundingTrees(side).map(({ x, y, r }) => {
    const [wx, , wz] = toWorld({ x, y }, side);
    return { x: wx, z: wz, r };
  });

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
      <Fence w={side} d={side} color="#e8e2d0" height={5} />
      <Trees trees={trees} leaves={palette.leaves} />
    </>
  );
}
