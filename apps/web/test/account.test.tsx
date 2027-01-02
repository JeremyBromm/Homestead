import { createSampleGame, saveGame } from '@homestead/sim';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createSession, SIGNED_IN } from '../src/cloud/session';
import type { Account, AccountService } from '../src/cloud/types';
import { AccountSection } from '../src/panes/AccountSection';
import { SAVE_KEY, createGameStore } from '../src/store';

afterEach(() => {
  cleanup();
  localStorage.clear();
});

const dad = { uid: 'dad', email: 'dad@example.com' };

function fake(signIn: () => Promise<void> = async () => {}) {
  let tell: (account: Account | null) => void = () => {};
  const write = vi.fn(async () => {});
  const service: AccountService = {
    watch: (listener) => {
      tell = listener;
      listener(null);
      return () => {};
    },
    signIn: vi.fn(signIn),
    signOut: vi.fn(async () => tell(null)),
    cloud: () => ({
      read: async () => null,
      write,
      readPhoto: async () => null,
      writePhoto: async () => {},
      deletePhoto: async () => {},
    }),
    homes: () => ({
      list: async () => [],
      create: async () => 'h',
      room: () => {
        throw new Error('not used');
      },
    }),
  };
  return { service, write, load: async () => service, tell: (a: Account | null) => tell(a) };
}

async function show(load: () => Promise<AccountService>) {
  const data = new Map([[SAVE_KEY, saveGame(createSampleGame(1))]]);
  const storage = {
    get: async (k: string) => data.get(k),
    set: async (k: string, v: string) => void data.set(k, v),
    del: async (k: string) => void data.delete(k),
  };
  const store = createGameStore(storage, () => 1);
  await store.getState().load();
  render(<AccountSection session={createSession(store, storage, load, 0)} />);
}
const signInButton = () =>
  screen.getByRole<HTMLButtonElement>('button', { name: 'Sign in with Google' });
const ready = () => vi.waitFor(() => expect(signInButton().disabled).toBe(false));

describe('the account section', () => {
  it('signs in, saves to the cloud and signs out', async () => {
    const { service, write, load, tell } = fake();
    await show(load);
    await ready();

    await act(async () => fireEvent.click(signInButton()));
    expect(service.signIn).toHaveBeenCalled();
    act(() => tell(dad));
    expect(screen.getByText('Signed in as dad@example.com.')).toBeTruthy();
    expect(localStorage.getItem(SIGNED_IN)).toBe('1');
    expect(await screen.findByText(/^Saved to the cloud/)).toBeTruthy();
    expect(write).toHaveBeenCalledWith(expect.objectContaining({ name: 'Willow Creek' }), 0);

    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Sign out' })));
    expect(signInButton()).toBeTruthy();
    expect(localStorage.getItem(SIGNED_IN)).toBeNull();
  });

  it.each([
    ['auth/popup-blocked', /allow pop-ups/i],
    ['auth/network-request-failed', /check your connection/i],
  ])('says why %s failed', async (code, message) => {
    const { load } = fake(async () => {
      throw Object.assign(new Error(code), { code });
    });
    await show(load);
    await ready();
    await act(async () => fireEvent.click(signInButton()));
    expect(screen.getByRole('alert').textContent).toMatch(message);
    expect(signInButton().disabled).toBe(false);
  });

  it('says nothing when the window is just closed', async () => {
    const { load } = fake(async () => {
      throw { code: 'auth/popup-closed-by-user' };
    });
    await show(load);
    await ready();
    await act(async () => fireEvent.click(signInButton()));
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('says so if sign-in cannot be downloaded', async () => {
    await show(() => Promise.reject(new Error('offline')));
    expect((await screen.findByRole('alert')).textContent).toMatch(/reach sign-in/);
    expect(signInButton().disabled).toBe(true);
  });
});
