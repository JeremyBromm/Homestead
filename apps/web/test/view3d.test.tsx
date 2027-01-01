import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { App } from '../src/App';
import { createGameStore } from '../src/store';
import { fencePosts } from '../src/scene/model';

// jsdom has no WebGL: the real views are covered by the browser tests.
vi.mock('../src/map/MapScene', () => ({ MapScene: () => null }));
vi.mock('../src/view3d/View3D', () => ({ default: () => <p>the 3D view</p> }));

afterEach(() => {
  cleanup();
  history.replaceState(null, '', '/');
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

it('has no 3D button unless asked for', async () => {
  await open('/');
  expect(screen.queryByRole('button', { name: '3D' })).toBeNull();
});

it('switches to 3D and back without changing the game', async () => {
  const store = await open('/?3d');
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

it('stands fence posts all round the plot', () => {
  const posts = fencePosts(48);
  expect(fencePosts(48, 24)).toHaveLength(12);
  expect(posts).toHaveLength(16);
  expect(new Set(posts.map(String)).size).toBe(16);
  expect(posts.every(([x, z]) => Math.abs(x) === 24 || Math.abs(z) === 24)).toBe(true);
});
