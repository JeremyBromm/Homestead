import { CATALOG, createSampleGame, findTemplate, itemBounds, plotSide } from '@homestead/sim';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../src/App';
import { builtArea, fitBox } from '../src/map/camera';
import { hitTest } from '../src/map/hit';
import { LONG_PRESS_MS } from '../src/map/MapView';
import { svgShapes } from '../src/map/Thumbnail';
import { createGameStore } from '../src/store';

vi.mock('../src/map/MapScene', () => ({ MapScene: () => null }));

const view = { width: 390, height: 400 };

beforeEach(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(private report: (entries: { contentRect: typeof view }[]) => void) {}
      observe() {
        this.report([{ contentRect: view }]);
      }
      disconnect() {}
    },
  );
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

async function open() {
  const store = createGameStore(
    { get: async () => undefined, set: async () => {}, del: async () => {} },
    () => 1,
  );
  render(<App store={store} />);
  await screen.findByText('Willow Creek');
  // Let the map measure itself and set its view before anyone taps it.
  await act(async () => {});
  const game = () => store.getState().game!;
  // Where the fitted camera puts the middle of an item on screen.
  const start = game();
  const boxes = start.items.map((i) => itemBounds(i, findTemplate(start, i.templateId).footprint));
  const camera = fitBox(builtArea(boxes, plotSide(start.plot.acres)), view);
  const screenOf = (templateId: string) => {
    const box = boxes[start.items.findIndex((i) => i.templateId === templateId)]!;
    return {
      clientX: (box.x + box.w / 2) * camera.scale + camera.x,
      clientY: (box.y + box.h / 2) * camera.scale + camera.y,
    };
  };
  const item = (templateId: string) => game().items.find((i) => i.templateId === templateId)!;
  return { store, game, camera, screenOf, item, map: screen.getByRole('img') };
}

const down = (el: Element, at: object, pointerId = 1) =>
  fireEvent.pointerDown(el, { pointerId, ...at });
const up = (el: Element, at: object, pointerId = 1) =>
  fireEvent.pointerUp(el, { pointerId, ...at });
const shift = (at: { clientX: number; clientY: number }, dx: number, dy = 0) => ({
  clientX: at.clientX + dx,
  clientY: at.clientY + dy,
});
const selection = () => screen.queryByRole('group', { name: /^Selected/ });
const tap = (el: Element, at: object) => {
  down(el, at);
  up(el, at);
};

describe('the map', () => {
  it('selects on tap and clears on a tap on grass', async () => {
    const { map, screenOf } = await open();
    tap(map, screenOf('house'));
    expect(selection()!.getAttribute('aria-label')).toBe('Selected: Farmhouse');
    tap(map, { clientX: 2, clientY: 2 });
    expect(selection()).toBeNull();
  });

  it('drags a selected item, but only pans across an unselected one', async () => {
    const { map, screenOf, item, camera } = await open();
    const at = screenOf('house');
    const before = item('house');

    down(map, at);
    fireEvent.pointerMove(map, { pointerId: 1, ...shift(at, 40) });
    up(map, shift(at, 40));
    expect(item('house')).toEqual(before);

    // The map has panned by 40 px, so the house is now there.
    const now = shift(at, 40);
    tap(map, now);
    down(map, now);
    fireEvent.pointerMove(map, { pointerId: 1, ...shift(now, 30) });
    up(map, shift(now, 30));
    expect(item('house').x).toBe(Math.round(before.x + 30 / camera.scale));
    expect(item('house').y).toBe(before.y);
  });

  it('picks an item up after a long press', async () => {
    const { map, screenOf, item, camera } = await open();
    const at = screenOf('garden');
    const before = item('garden');
    vi.useFakeTimers();
    down(map, at);
    act(() => void vi.advanceTimersByTime(LONG_PRESS_MS));
    fireEvent.pointerMove(map, { pointerId: 1, ...shift(at, 0, 20) });
    up(map, shift(at, 0, 20));
    expect(item('garden').y).toBe(Math.round(before.y + 20 / camera.scale));
    expect(selection()).not.toBeNull();
  });

  it('leaves the item where it was when a second finger starts a pinch', async () => {
    const { map, screenOf, item } = await open();
    const at = screenOf('house');
    const before = item('house');
    tap(map, at);
    down(map, at);
    fireEvent.pointerMove(map, { pointerId: 1, ...shift(at, 30) });
    down(map, shift(at, 100), 2);
    fireEvent.pointerMove(map, { pointerId: 2, ...shift(at, 160) });
    up(map, shift(at, 160), 2);
    up(map, shift(at, 30));
    expect(item('house')).toEqual(before);
  });

  it('gives small items a finger-sized target', () => {
    const game = createSampleGame(1);
    const well = game.items.find((i) => i.templateId === 'well')!;
    // 20 ft from a 10 ft well, at 0.8 px per foot: 16 px away.
    expect(hitTest(game, { x: well.x + 25, y: well.y + 5 }, 0.8)).toBe(well.id);
    expect(hitTest(game, { x: well.x + 25, y: well.y + 5 }, 8)).toBeNull();
  });
});

describe('building', () => {
  it('places from the Build tab, then rotates, duplicates and removes', async () => {
    const { game } = await open();
    fireEvent.click(screen.getByRole('button', { name: /Pond/ }));
    expect(game().items.at(-1)!.templateId).toBe('pond');
    expect(screen.getByText(/Pond placed for \$8,000\./)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Rotate' }));
    expect(game().items.at(-1)!.rotation).toBe(90);
    fireEvent.click(screen.getByRole('button', { name: 'Duplicate' }));
    expect(game().items.filter((i) => i.templateId === 'pond')).toHaveLength(2);
    // Built this month, so one tap gives everything back.
    fireEvent.click(screen.getByRole('button', { name: /^Remove, \$8,000 back/ }));
    expect(game().items.filter((i) => i.templateId === 'pond')).toHaveLength(1);
  });

  it('asks twice before tearing down at a loss', async () => {
    const { game, store, map, screenOf } = await open();
    act(() => void store.getState().dispatch({ type: 'advanceMonth' }));
    act(() => store.setState({ game: { ...game(), pendingEvent: null } }));
    tap(map, screenOf('house'));
    const remove = screen.getByRole('button', { name: /^Remove/ });
    const count = game().items.length;
    fireEvent.click(remove);
    expect(game().items).toHaveLength(count);
    fireEvent.click(remove);
    expect(game().items).toHaveLength(count - 1);
  });

  it('designs a building and places it, keeping the form between tabs', async () => {
    const { game, store } = await open();
    act(() => store.setState({ game: { ...game(), mode: 'plan' } }));
    fireEvent.click(screen.getByRole('tab', { name: 'Design' }));
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Loft' } });
    fireEvent.click(screen.getByRole('tab', { name: 'Build' }));
    fireEvent.click(screen.getByRole('tab', { name: 'Design' }));
    expect(screen.getByLabelText<HTMLInputElement>('Name').value).toBe('Loft');

    fireEvent.click(screen.getByRole('button', { name: /Add to Build list/ }));
    expect(game().customTemplates.map((t) => t.name)).toEqual(['Loft']);
    expect(game().items.at(-1)!.templateId).toBe(game().customTemplates[0]!.id);
  });
});

describe('thumbnails', () => {
  it('draw every building as SVG paths', () => {
    for (const t of CATALOG) {
      const shapes = svgShapes(t);
      expect(shapes.length, t.id).toBeGreaterThan(0);
      for (const s of shapes) {
        expect(s.d, t.id).toMatch(/^M/);
        expect(s.fill ?? s.stroke, t.id).toBeTruthy();
      }
    }
  });
});
