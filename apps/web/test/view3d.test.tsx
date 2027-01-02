import { findTemplate, plotSide } from '@homestead/sim';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { App } from '../src/App';
import { createGameStore } from '../src/store';
import { fencePosts } from '../src/scene/model';
import type { Preview3DProps } from '../src/view3d/Preview3D';
import type { View3DProps } from '../src/view3d/View3D';

// jsdom has no WebGL: the real views are covered by the browser tests.
vi.mock('../src/map/MapScene', () => ({ MapScene: () => null }));
// Stands in for 3D, keeping what it was given so a test can act through it.
const given = vi.hoisted(() => ({ props: null as View3DProps | null }));
vi.mock('../src/view3d/View3D', () => ({
  default: (props: View3DProps) => {
    given.props = props;
    return <p>the 3D view</p>;
  },
  Preview3D: ({ template }: Preview3DProps) => (
    <p>
      3D preview: {template.footprint.w} by {template.footprint.h}
    </p>
  ),
}));

afterEach(() => {
  cleanup();
  history.replaceState(null, '', '/');
  localStorage.clear();
});

const memory = () => {
  const saved = new Map<string, string>();
  return {
    get: async (key: string) => saved.get(key),
    set: async (key: string, value: string) => void saved.set(key, value),
    del: async (key: string) => void saved.delete(key),
  };
};

const open = async (url: string) => {
  history.replaceState(null, '', url);
  const store = createGameStore(memory(), () => 1);
  render(<App store={store} />);
  await screen.findByRole('banner');
  return store;
};

it('switches to 3D and back without changing the game', async () => {
  const store = await open('/');
  const before = store.getState().game;
  const map = screen.getByRole('img', { name: /^map of/i });

  fireEvent.click(screen.getByRole('button', { name: '3D' }));
  expect(await screen.findByText('the 3D view')).toBeTruthy();
  expect(map.closest<HTMLElement>('.map')!.hidden).toBe(true);

  fireEvent.click(screen.getByRole('button', { name: '2D' }));
  expect(screen.queryByText('the 3D view')).toBeNull();
  expect(map.closest<HTMLElement>('.map')!.hidden).toBe(false);
  expect(store.getState().game).toBe(before);
});

const switchTo3d = async () => {
  fireEvent.click(screen.getByRole('button', { name: '3D' }));
  await screen.findByText('the 3D view');
};

it('offers the selection bar for what is tapped in 3D', async () => {
  const store = await open('/');
  await switchTo3d();
  const item = store.getState().game!.items[0]!;
  act(() => given.props!.onSelect(item.id));
  fireEvent.click(screen.getByRole('button', { name: 'Rotate' }));
  expect(store.getState().game!.items[0]!.rotation).toBe((item.rotation + 90) % 360);
});

it('builds in the middle of what 3D is looking at', async () => {
  const store = await open('/');
  await switchTo3d();
  const side = plotSide(store.getState().game!.plot.acres);
  // Looking at 100 ft east and 150 ft south of the top-left corner.
  given.props!.camera.current = {
    position: [0, 100, 100],
    target: [100 - side / 2, 0, 150 - side / 2],
  };
  fireEvent.click(screen.getAllByRole('button', { name: /coop, 15 hens/i })[0]!);
  const game = store.getState().game!;
  const placed = game.items.at(-1)!;
  const { w, h } = findTemplate(game, placed.templateId).footprint;
  expect(placed.x).toBe(Math.round(100 - w / 2));
  expect(placed.y).toBe(Math.round(150 - h / 2));
});

it('keeps the 3D camera while 2D is showing', async () => {
  await open('/');
  await switchTo3d();
  const left = {
    position: [1, 2, 3],
    target: [4, 0, 5],
  } satisfies View3DProps['camera']['current'];
  given.props!.camera.current = left;
  fireEvent.click(screen.getByRole('button', { name: '2D' }));
  await switchTo3d();
  expect(given.props!.camera.current).toBe(left);
});

it('remembers the 3D quality on this device', async () => {
  await open('/');
  expect(screen.queryByRole('button', { name: /^quality/i })).toBeNull();
  await switchTo3d();
  expect(given.props!.quality).toBe('standard');
  fireEvent.click(screen.getByRole('button', { name: 'Quality: Standard' }));
  expect(given.props!.quality).toBe('low');

  cleanup();
  await open('/');
  await switchTo3d();
  expect(given.props!.quality).toBe('low');
});

it('shows the frame rate only when asked to', async () => {
  await open('/');
  expect(screen.queryByRole('status', { name: 'Frame rate' })).toBeNull();
  cleanup();
  await open('/?fps');
  expect(screen.getByRole('status', { name: 'Frame rate' }).textContent).toMatch(/frames/);
});

it('keeps the time of day out of the game', async () => {
  const store = await open('/');
  expect(screen.queryByRole('slider', { name: /time of day/i })).toBeNull();
  await switchTo3d();
  const before = store.getState().game;
  expect(given.props!.hour).toBe(14);
  fireEvent.change(screen.getByRole('slider', { name: /time of day/i }), {
    target: { value: '18.5' },
  });
  expect(given.props!.hour).toBe(18.5);
  expect(screen.getByText('6:30 pm')).toBeTruthy();
  expect(store.getState().game).toBe(before);

  // It is still that time after a look at the map.
  fireEvent.click(screen.getByRole('button', { name: '2D' }));
  await switchTo3d();
  expect(given.props!.hour).toBe(18.5);
});

it('shows a design in 3D before it is added', async () => {
  const store = await open('/');
  const before = store.getState().game;
  fireEvent.click(screen.getByRole('tab', { name: 'Design' }));
  fireEvent.change(screen.getByLabelText('Width (ft)'), { target: { value: '60' } });
  fireEvent.click(screen.getByRole('button', { name: 'See in 3D' }));
  expect(await screen.findByText('3D preview: 60 by 32')).toBeTruthy();
  expect(screen.getByRole('dialog', { name: 'Our dream home' })).toBeTruthy();

  fireEvent.click(screen.getByRole('button', { name: 'Close' }));
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(store.getState().game).toBe(before);
});

it('offers a porch on homes only, and remembers the choices', async () => {
  const store = await open('/');
  fireEvent.click(screen.getByRole('tab', { name: 'Design' }));
  fireEvent.change(screen.getByLabelText('Type'), { target: { value: 'barn' } });
  expect(screen.queryByRole('checkbox', { name: 'Front porch' })).toBeNull();
  fireEvent.change(screen.getByLabelText('Type'), { target: { value: 'cabin' } });
  expect(screen.getByRole('checkbox', { name: 'Front porch' })).toBeTruthy();
  fireEvent.change(screen.getByLabelText('Roof style'), { target: { value: 'hip' } });
  fireEvent.click(screen.getByRole('button', { name: 'Sage siding' }));
  fireEvent.click(screen.getByRole('button', { name: /add to build list/i }));
  expect(store.getState().game!.customTemplates.at(-1)!.design).toMatchObject({
    roofStyle: 'hip',
    siding: '#8fa585',
    porch: true,
  });
});

it('flies over until stopped, and not after a look at the map', async () => {
  await open('/');
  expect(screen.queryByRole('button', { name: 'Fly over' })).toBeNull();
  await switchTo3d();
  expect(given.props!.flying).toBe(false);
  fireEvent.click(screen.getByRole('button', { name: 'Fly over' }));
  expect(given.props!.flying).toBe(true);
  fireEvent.click(screen.getByRole('button', { name: 'Stop' }));
  expect(given.props!.flying).toBe(false);

  // A touch on the view stops it too.
  fireEvent.click(screen.getByRole('button', { name: 'Fly over' }));
  act(() => given.props!.onStopFlying());
  expect(screen.getByRole('button', { name: 'Fly over' })).toBeTruthy();

  fireEvent.click(screen.getByRole('button', { name: 'Fly over' }));
  fireEvent.click(screen.getByRole('button', { name: '2D' }));
  await switchTo3d();
  expect(given.props!.flying).toBe(false);
});

it('stands fence posts all round the plot', () => {
  const posts = fencePosts(48);
  expect(fencePosts(48, 24)).toHaveLength(12);
  expect(posts).toHaveLength(16);
  expect(new Set(posts.map(String)).size).toBe(16);
  expect(posts.every(([x, z]) => Math.abs(x) === 24 || Math.abs(z) === 24)).toBe(true);
});
