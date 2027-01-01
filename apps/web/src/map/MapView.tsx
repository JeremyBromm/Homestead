import { moveItem, plotSide, type GameState, type Id } from '@homestead/sim';
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { sceneItems } from '../scene/model';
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
import { hitTest, SLOP } from './hit';
import { MapScene } from './MapScene';
import { shrinkPhoto } from './photo';

export const LONG_PRESS_MS = 450;

/** What the finger that is down is doing. */
interface Press {
  start: Point;
  /** The item under it when it landed. */
  hit: Id | null;
  /** Feet from the item's x, y to the finger, once it is carrying the item. */
  grab: Point | null;
  moved: boolean;
  timer?: ReturnType<typeof setTimeout>;
}

export function MapView({
  hidden,
  game,
  photo,
  onPhoto,
  selectedId,
  onSelect,
  onMove,
  centreRef,
}: {
  /** Kept alive but not drawn, while another view is showing. */
  hidden?: boolean;
  game: GameState;
  photo: string | null;
  onPhoto: (dataUrl: string | null) => void;
  selectedId: Id | null;
  onSelect: (id: Id | null) => void;
  onMove: (id: Id, x: number, y: number) => void;
  /** Kept at the ground position in the middle of the view, where new buildings go. */
  centreRef: RefObject<Point | null>;
}) {
  const surface = useRef<HTMLDivElement>(null);
  const pointers = useRef(new Map<number, Point>());
  // Once the player has moved the map, resizes and new buildings leave it alone.
  const moved = useRef(false);
  const [size, setSize] = useState<Size | null>(null);
  const [camera, setCamera] = useState<Camera | null>(null);
  const [photoError, setPhotoError] = useState(false);
  const press = useRef<Press | null>(null);
  const [drag, setDrag] = useState<{ id: Id; x: number; y: number } | null>(null);
  const side = plotSide(game.plot.acres);
  // While an item is carried, show it where it would land. Nothing is saved until release.
  const moving = drag && moveItem(game, { type: 'move', itemId: drag.id, x: drag.x, y: drag.y });
  const shown = moving && moving.ok ? moving.state : game;

  useEffect(() => {
    centreRef.current =
      camera && size
        ? {
            x: (size.width / 2 - camera.x) / camera.scale,
            y: (size.height / 2 - camera.y) / camera.scale,
          }
        : null;
  }, [camera, size, centreRef]);
  useEffect(() => () => clearTimeout(press.current?.timer), []);

  const built = () =>
    builtArea(
      sceneItems(game).map((i) => i.bounds),
      side,
    );

  useEffect(() => {
    const element = surface.current;
    if (!element || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry!.contentRect;
      if (!width || !height) return;
      // Coming back from 3D reports the same size, which must not refit the map.
      setSize((s) => (s?.width === width && s.height === height ? s : { width, height }));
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

  const toGround = (at: Point): Point => ({
    x: (at.x - camera!.x) / camera!.scale,
    y: (at.y - camera!.y) / camera!.scale,
  });

  function carry(id: Id, from: Point): Point {
    const item = game.items.find((i) => i.id === id)!;
    const ground = toGround(from);
    return { x: ground.x - item.x, y: ground.y - item.y };
  }

  function onPointerDown(e: React.PointerEvent) {
    // Keeps drags coming if the finger leaves the map. It throws for a pointer that is
    // already gone, which must not stop the tap being handled.
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Nothing to capture.
    }
    const at = local(e);
    pointers.current.set(e.pointerId, at);
    if (!camera) return;

    if (pointers.current.size > 1) {
      // A second finger means zooming: put back whatever was being carried.
      clearTimeout(press.current?.timer);
      if (press.current) Object.assign(press.current, { grab: null, moved: true });
      setDrag(null);
      return;
    }
    const hit = hitTest(game, toGround(at), camera.scale);
    const started: Press = { start: at, hit, grab: null, moved: false };
    if (hit && hit === selectedId) started.grab = carry(hit, at);
    else if (hit) {
      // Holding an item picks it up; otherwise dragging across it just moves the map.
      started.timer = setTimeout(() => {
        started.grab = carry(hit, at);
        onSelect(hit);
        navigator.vibrate?.(10);
      }, LONG_PRESS_MS);
    }
    press.current = started;
  }

  function onPointerMove(e: React.PointerEvent) {
    let before = pointers.current.get(e.pointerId);
    if (!before || !size || !camera) return;
    const now = local(e);
    const others = [...pointers.current].filter(([id]) => id !== e.pointerId);

    if (!others.length) {
      const held = press.current;
      if (!held) {
        // The finger left over after a pinch.
        move((c) => pan(c, now.x - before!.x, now.y - before!.y));
      } else {
        if (!held.moved) {
          if (Math.hypot(now.x - held.start.x, now.y - held.start.y) < SLOP) return;
          held.moved = true;
          clearTimeout(held.timer);
          before = held.start;
        }
        if (held.grab && held.hit) {
          const ground = toGround(now);
          setDrag({ id: held.hit, x: ground.x - held.grab.x, y: ground.y - held.grab.y });
        } else {
          move((c) => pan(c, now.x - before!.x, now.y - before!.y));
        }
      }
    } else if (others.length === 1) {
      const other = others[0]![1];
      move((c) => pinch(c, [before!, other], [now, other], side, size));
    }
    pointers.current.set(e.pointerId, now);
  }

  function release(e: React.PointerEvent) {
    pointers.current.delete(e.pointerId);
    const held = press.current;
    if (!held) return;
    clearTimeout(held.timer);
    press.current = null;
    if (e.type === 'pointerup') {
      if (drag) onMove(drag.id, drag.x, drag.y);
      else if (!held.moved && !held.grab) onSelect(held.hit);
    }
    setDrag(null);
  }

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
    <div className="map" hidden={hidden}>
      <div
        ref={surface}
        className="map-surface"
        role="img"
        aria-label={`Map of ${game.name}: ${game.plot.acres} acres, ${game.items.length} buildings`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={release}
        onPointerCancel={release}
      >
        {size && camera && (
          <MapScene
            game={shown}
            photo={photo}
            camera={camera}
            size={size}
            selectedId={selectedId}
            paused={hidden}
          />
        )}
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
