import { findTemplate, itemBounds, plotSide, type GameState } from '@homestead/sim';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  builtArea,
  fitBox,
  pan,
  pinch,
  zoomAt,
  type Camera,
  type Point,
  type Size,
} from './camera';
import { MapScene } from './MapScene';
import { shrinkPhoto } from './photo';

export function MapView({
  game,
  photo,
  onPhoto,
}: {
  game: GameState;
  photo: string | null;
  onPhoto: (dataUrl: string | null) => void;
}) {
  const surface = useRef<HTMLDivElement>(null);
  const pointers = useRef(new Map<number, Point>());
  // Once the player has moved the map, resizes and new buildings leave it alone.
  const moved = useRef(false);
  const [size, setSize] = useState<Size | null>(null);
  const [camera, setCamera] = useState<Camera | null>(null);
  const [photoError, setPhotoError] = useState(false);
  const side = plotSide(game.plot.acres);

  const built = () =>
    builtArea(
      game.items.map((i) => itemBounds(i, findTemplate(game, i.templateId).footprint)),
      side,
    );

  useEffect(() => {
    const element = surface.current;
    if (!element || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry!.contentRect;
      if (width && height) setSize({ width, height });
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (size && !moved.current) setCamera(fitBox(built(), size));
    // Refit when the view or the plot changes, not on every game update.
  }, [size, side]);

  const move = useCallback((change: (camera: Camera) => Camera) => {
    moved.current = true;
    setCamera((current) => current && change(current));
  }, []);

  const local = (e: { clientX: number; clientY: number }): Point => {
    const rect = surface.current!.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };

  // React's wheel handler is passive, so it can't stop the page scrolling.
  useEffect(() => {
    const element = surface.current;
    if (!element || !size) return;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const at = local(e);
      move((c) => zoomAt(c, e.deltaY > 0 ? 1 / 1.15 : 1.15, at, side, size));
    };
    element.addEventListener('wheel', wheel, { passive: false });
    return () => element.removeEventListener('wheel', wheel);
  }, [size, side, move]);

  function onPointerMove(e: React.PointerEvent) {
    const before = pointers.current.get(e.pointerId);
    if (!before || !size) return;
    const now = local(e);
    const others = [...pointers.current].filter(([id]) => id !== e.pointerId);
    pointers.current.set(e.pointerId, now);
    const other = others[0]?.[1];
    if (!other) move((c) => pan(c, now.x - before.x, now.y - before.y));
    else if (others.length === 1) {
      move((c) => pinch(c, [before, other], [now, other], side, size));
    }
  }
  const release = (e: React.PointerEvent) => pointers.current.delete(e.pointerId);

  const zoomButton = (factor: number) => () => {
    if (size) move((c) => zoomAt(c, factor, { x: size.width / 2, y: size.height / 2 }, side, size));
  };

  async function pick(input: HTMLInputElement) {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    setPhotoError(false);
    try {
      onPhoto(await shrinkPhoto(file));
    } catch {
      setPhotoError(true);
    }
  }

  return (
    <div className="map">
      <div
        ref={surface}
        className="map-surface"
        role="img"
        aria-label={`Map of ${game.name}: ${game.plot.acres} acres, ${game.items.length} buildings`}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture?.(e.pointerId);
          pointers.current.set(e.pointerId, local(e));
        }}
        onPointerMove={onPointerMove}
        onPointerUp={release}
        onPointerCancel={release}
      >
        {size && camera && <MapScene game={game} photo={photo} camera={camera} size={size} />}
      </div>
      <div className="map-photo">
        <input
          id="photo-input"
          className="visually-hidden"
          type="file"
          accept="image/*"
          onChange={(e) => void pick(e.currentTarget)}
        />
        <button onClick={() => document.getElementById('photo-input')!.click()}>
          {photo ? 'Change photo' : 'Add photo'}
        </button>
        {photo && <button onClick={() => onPhoto(null)}>Remove</button>}
        {photoError && (
          <button onClick={() => setPhotoError(false)}>Can’t read that image ✕</button>
        )}
      </div>
      <div className="map-buttons">
        <button aria-label="Zoom in" onClick={zoomButton(1.4)}>
          +
        </button>
        <button aria-label="Zoom out" onClick={zoomButton(1 / 1.4)}>
          −
        </button>
        <button
          aria-label="Fit plot"
          onClick={() => {
            moved.current = true;
            if (size) setCamera(fitBox({ x: 0, y: 0, w: side, h: side }, size));
          }}
        >
          ⤢
        </button>
      </div>
    </div>
  );
}
