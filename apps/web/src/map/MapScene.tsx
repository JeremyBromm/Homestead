import {
  findTemplate,
  itemBounds,
  plotSide,
  type GameState,
  type PlacedItem,
} from '@homestead/sim';
import { Application, extend, useApplication } from '@pixi/react';
import { Container, Graphics, Sprite, Text, Texture } from 'pixi.js';
import { useCallback, useEffect, useState } from 'react';
import type { Camera, Size } from './camera';
import { PALETTES, drawBuilding, drawGround, drawOutline, drawSurvey, type Palette } from './draw';

extend({ Container, Graphics, Sprite, Text });

export interface MapSceneProps {
  game: GameState;
  photo: string | null;
  camera: Camera;
  size: Size;
  selectedId: string | null;
}

function Resizer({ size }: { size: Size }) {
  const { app, isInitialised } = useApplication();
  useEffect(() => {
    if (isInitialised) app.renderer.resize(size.width, size.height);
  }, [app, isInitialised, size]);
  return null;
}

function usePalette(): Palette {
  const [dark, setDark] = useState(() => matchMedia('(prefers-color-scheme: dark)').matches);
  useEffect(() => {
    const query = matchMedia('(prefers-color-scheme: dark)');
    const change = () => setDark(query.matches);
    query.addEventListener('change', change);
    return () => query.removeEventListener('change', change);
  }, []);
  return dark ? PALETTES.dark : PALETTES.light;
}

function usePhotoTexture(url: string | null): Texture | null {
  const [loaded, setLoaded] = useState<{ url: string; texture: Texture } | null>(null);
  useEffect(() => {
    if (!url) return;
    let texture: Texture | undefined;
    const image = new Image();
    image.onload = () => {
      texture = Texture.from(image);
      setLoaded({ url, texture });
    };
    image.src = url;
    return () => {
      image.onload = null;
      // Destroyed after React has taken the sprite off the stage.
      if (texture) queueMicrotask(() => texture?.destroy(true));
    };
  }, [url]);
  // Never hand back the previous photo's texture.
  return loaded && loaded.url === url ? loaded.texture : null;
}

function Building({
  item,
  game,
  palette,
}: {
  item: PlacedItem;
  game: GameState;
  palette: Palette;
}) {
  const template = findTemplate(game, item.templateId);
  const { w, h } = template.footprint;
  const draw = useCallback(
    (g: Graphics) => drawBuilding(g, template, palette),
    [template, palette],
  );
  return (
    <pixiGraphics
      draw={draw}
      x={item.x + w / 2}
      y={item.y + h / 2}
      pivot={{ x: w / 2, y: h / 2 }}
      angle={item.rotation}
    />
  );
}

/** The dashed box around the selected item. */
function Outline({ item, game }: { item: PlacedItem; game: GameState }) {
  const box = itemBounds(item, findTemplate(game, item.templateId).footprint);
  const draw = useCallback(
    (g: Graphics) => {
      g.clear();
      drawOutline(g, box.w + 4, box.h + 4);
    },
    [box.w, box.h],
  );
  return <pixiGraphics draw={draw} x={box.x - 2} y={box.y - 2} />;
}

export function MapScene({ game, photo, camera, size, selectedId }: MapSceneProps) {
  const selected = game.items.find((i) => i.id === selectedId);
  const palette = usePalette();
  const texture = usePhotoTexture(photo);
  const side = plotSide(game.plot.acres);
  const ground = useCallback((g: Graphics) => drawGround(g, side, palette), [side, palette]);
  const survey = useCallback((g: Graphics) => drawSurvey(g, side), [side]);

  return (
    <Application
      width={size.width}
      height={size.height}
      background={palette.outside}
      antialias
      autoDensity
      resolution={window.devicePixelRatio || 1}
    >
      <Resizer size={size} />
      <pixiContainer x={camera.x} y={camera.y} scale={camera.scale}>
        <pixiGraphics draw={ground} />
        {texture && (
          <pixiSprite
            texture={texture}
            width={side}
            height={side}
            alpha={game.plot.photo?.opacity ?? 1}
          />
        )}
        <pixiGraphics draw={survey} />
        <pixiText
          text={`100 ft · ${game.plot.acres} acres`}
          x={10}
          y={side + 26}
          resolution={3}
          style={{ fontFamily: 'Nunito', fontWeight: '800', fontSize: 11, fill: '#ffffff' }}
        />
        {game.items.map((item) => (
          <Building key={item.id} item={item} game={game} palette={palette} />
        ))}
        {selected && <Outline item={selected} game={game} />}
      </pixiContainer>
    </Application>
  );
}
