import { useEffect } from 'react';
import { useStore } from 'zustand';
import type { SessionStore } from '../cloud/session';
import type { SyncState } from '../cloud/sync';
import { TogetherSection } from './TogetherSection';

const STATUS = {
  off: '',
  saving: 'Saving to the cloud…',
  saved: 'Saved to the cloud. Sign in on another device to carry on there.',
  choose: 'Choose which game to keep.',
};
const statusText = (sync: SyncState) =>
  sync.status === 'problem' ? sync.message : STATUS[sync.status];

/**
 * Sign in and out. Firebase is downloaded when this is first shown, so it is ready before
 * the tap: Google's window is blocked if it has to wait for a download.
 */
export function AccountSection({ session }: { session: SessionStore }) {
  const { ready, account, sync, open, problem, busy, connect, signIn, signOut } = useStore(session);

  useEffect(connect, [connect]);

  return (
    <section className="card account" aria-labelledby="account-title">
      <h2 id="account-title">Account</h2>
      {account ? (
        <>
          <p>Signed in as {account.email}.</p>
          {/* This is about the game on this device, not a shared one. */}
          {!open && (
            <p className={sync.status === 'problem' ? 'bad' : 'muted'}>{statusText(sync)}</p>
          )}
          <TogetherSection session={session} />
          <button disabled={busy} onClick={signOut}>
            Sign out
          </button>
        </>
      ) : (
        <>
          <p className="muted">
            Family members can sign in to save their game to the cloud and carry on from another
            device.
          </p>
          <button
            className="primary"
            disabled={busy || !ready || account !== null}
            onClick={signIn}
          >
            Sign in with Google
          </button>
        </>
      )}
      {problem && (
        <p className="bad" role="alert">
          {problem}
        </p>
      )}
    </section>
  );
}
