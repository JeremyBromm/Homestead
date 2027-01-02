import { useEffect, useState } from 'react';
import type { Account, AccountService } from '../cloud/types';

const loadAccount = () => import('../cloud/account').then((m) => m.account);

/** Why signing in failed, or nothing if the player just closed the window. */
function problemText(error: unknown): string {
  const code = (error as { code?: string } | null)?.code;
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') return '';
  if (code === 'auth/popup-blocked') {
    return 'Your browser blocked the sign-in window. Allow pop-ups and try again.';
  }
  return 'Couldn’t sign in. Check your connection and try again.';
}

/**
 * Sign in and out. Firebase is downloaded when this is first shown, so it is ready before
 * the tap: Google's window is blocked if it has to wait for a download.
 */
export function AccountSection({ load = loadAccount }: { load?: () => Promise<AccountService> }) {
  const [service, setService] = useState<AccountService | null>(null);
  // Undefined until Firebase has said whether someone is signed in.
  const [account, setAccount] = useState<Account | null | undefined>(undefined);
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let stop: (() => void) | undefined;
    let gone = false;
    load().then(
      (loaded) => {
        if (gone) return;
        setService(loaded);
        stop = loaded.watch(setAccount);
      },
      () => {
        if (!gone) setProblem('Couldn’t reach sign-in. Check your connection.');
      },
    );
    return () => {
      gone = true;
      stop?.();
    };
  }, [load]);

  function run(action: Promise<void>) {
    setBusy(true);
    setProblem('');
    action.then(
      () => setBusy(false),
      (error: unknown) => {
        setBusy(false);
        setProblem(problemText(error));
      },
    );
  }

  return (
    <section className="card account" aria-labelledby="account-title">
      <h2 id="account-title">Account</h2>
      {account ? (
        <>
          <p>Signed in as {account.email}.</p>
          <button disabled={busy} onClick={() => run(service!.signOut())}>
            Sign out
          </button>
        </>
      ) : (
        <>
          <p className="muted">
            Sign in to get ready for cloud saves and playing together. For now your game stays on
            this device.
          </p>
          <button
            className="primary"
            disabled={busy || account === undefined}
            onClick={() => run(service!.signIn())}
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
