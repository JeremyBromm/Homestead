import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Account, AccountService } from '../src/cloud/types';
import { AccountSection } from '../src/panes/AccountSection';

afterEach(cleanup);

function fake(signIn: () => Promise<void> = async () => {}) {
  let tell: (account: Account | null) => void = () => {};
  const stop = vi.fn();
  const service: AccountService = {
    watch: (listener) => {
      tell = listener;
      listener(null);
      return stop;
    },
    signIn: vi.fn(signIn),
    signOut: vi.fn(async () => tell(null)),
  };
  return { service, stop, load: async () => service, tell: (a: Account | null) => tell(a) };
}
const signInButton = () =>
  screen.getByRole<HTMLButtonElement>('button', { name: 'Sign in with Google' });

describe('the account section', () => {
  it('signs in and out', async () => {
    const { service, stop, load, tell } = fake();
    const view = render(<AccountSection load={load} />);
    await vi.waitFor(() => expect(signInButton().disabled).toBe(false));

    await act(async () => fireEvent.click(signInButton()));
    expect(service.signIn).toHaveBeenCalled();
    act(() => tell({ email: 'dad@example.com' }));
    expect(screen.getByText('Signed in as dad@example.com.')).toBeTruthy();

    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Sign out' })));
    expect(signInButton()).toBeTruthy();

    view.unmount();
    expect(stop).toHaveBeenCalled();
  });

  it.each([
    ['auth/popup-blocked', /allow pop-ups/i],
    ['auth/network-request-failed', /check your connection/i],
  ])('says why %s failed', async (code, message) => {
    const { load } = fake(async () => {
      throw Object.assign(new Error(code), { code });
    });
    render(<AccountSection load={load} />);
    await vi.waitFor(() => expect(signInButton().disabled).toBe(false));
    await act(async () => fireEvent.click(signInButton()));
    expect(screen.getByRole('alert').textContent).toMatch(message);
    expect(signInButton().disabled).toBe(false);
  });

  it('says nothing when the window is just closed', async () => {
    const { load } = fake(async () => {
      throw { code: 'auth/popup-closed-by-user' };
    });
    render(<AccountSection load={load} />);
    await vi.waitFor(() => expect(signInButton().disabled).toBe(false));
    await act(async () => fireEvent.click(signInButton()));
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('says so if sign-in cannot be downloaded', async () => {
    render(<AccountSection load={() => Promise.reject(new Error('offline'))} />);
    expect((await screen.findByRole('alert')).textContent).toMatch(/reach sign-in/);
    expect(signInButton().disabled).toBe(true);
  });
});
