import { useApplication } from '@pixi/react';
import { useCallback, useEffect, useRef } from 'react';
import { frameDrawn } from '../scene/frames';

/**
 * Draws the map when something on it changes, instead of every frame. It goes last inside
 * the Pixi application, so it runs after everything else there has been updated.
 */
export function Redraw({ paused }: { paused?: boolean }) {
  const { app, isInitialised } = useApplication();
  const pending = useRef<number | null>(null);

  // Any number of changes before the next frame make one drawing.
  const request = useCallback(() => {
    pending.current ??= requestAnimationFrame(() => {
      pending.current = null;
      app.render();
      frameDrawn();
    });
  }, [app]);

  // No dependencies: every update of the map comes through here.
  useEffect(() => {
    if (isInitialised && !paused) request();
  });

  // A phone can take the graphics memory back while the app is in the background.
  useEffect(() => {
    if (!isInitialised) return;
    const canvas = app.canvas;
    canvas.addEventListener('webglcontextrestored', request);
    document.addEventListener('visibilitychange', request);
    return () => {
      canvas.removeEventListener('webglcontextrestored', request);
      document.removeEventListener('visibilitychange', request);
    };
  }, [app, isInitialised, request]);

  useEffect(
    () => () => {
      if (pending.current !== null) cancelAnimationFrame(pending.current);
      pending.current = null;
    },
    [],
  );

  return null;
}
