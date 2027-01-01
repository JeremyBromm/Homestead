// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { Redraw } from '../src/map/Redraw';
import { frameDrawn, frameStats } from '../src/scene/frames';

const app = vi.hoisted(() => ({ render: vi.fn(), canvas: null as unknown as HTMLCanvasElement }));
vi.mock('@pixi/react', () => ({ useApplication: () => ({ app, isInitialised: true }) }));

beforeEach(() => {
  vi.useFakeTimers();
  app.canvas = document.createElement('canvas');
  app.render.mockClear();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const nextFrames = () => vi.advanceTimersByTime(100);

it('draws the map once for a change, and not again until the next', () => {
  const view = render(<Redraw />);
  view.rerender(<Redraw />);
  nextFrames();
  expect(app.render).toHaveBeenCalledTimes(1);
  nextFrames();
  expect(app.render).toHaveBeenCalledTimes(1);

  view.rerender(<Redraw />);
  nextFrames();
  expect(app.render).toHaveBeenCalledTimes(2);
});

it('draws nothing while hidden, and catches up when shown', () => {
  const view = render(<Redraw paused />);
  view.rerender(<Redraw paused />);
  nextFrames();
  expect(app.render).not.toHaveBeenCalled();

  view.rerender(<Redraw />);
  nextFrames();
  expect(app.render).toHaveBeenCalledTimes(1);
});

it('draws again when the graphics memory comes back', () => {
  render(<Redraw />);
  nextFrames();
  app.canvas.dispatchEvent(new Event('webglcontextrestored'));
  nextFrames();
  expect(app.render).toHaveBeenCalledTimes(2);
});

it('measures the rate from the gaps between frames, and knows when nothing is drawn', () => {
  // Later than anything the tests above drew, which the counter still remembers.
  const before = frameStats().total;
  // A drag at 50 frames a second, after a long rest.
  frameDrawn(100_000);
  for (let t = 108_000; t <= 108_400; t += 20) frameDrawn(t);
  expect(frameStats(108_400)).toEqual({ fps: 50, total: before + 22 });
  expect(frameStats(109_000).fps).toBeNull();
});
