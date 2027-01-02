import { useState, type FormEvent } from 'react';
import { useStore } from 'zustand';
import { MAX_MEMBERS, type OpenHome, type SessionStore } from '../cloud/session';
import { ConfirmButton } from './ConfirmButton';

function Members({ session, open }: { session: SessionStore; open: OpenHome }) {
  const { account, busy, invite, uninvite } = useStore(session);
  const [email, setEmail] = useState('');
  const { info } = open;
  if (!info) return null;
  const owner = info.ownerUid === account?.uid;

  function submit(e: FormEvent) {
    e.preventDefault();
    invite(email);
    setEmail('');
  }

  return (
    <>
      <ul>
        {info.memberEmails.map((member) => (
          <li key={member}>
            <span>{member}</span>
            {owner && member !== account?.email.toLowerCase() && (
              <ConfirmButton
                label="Remove"
                confirm="Tap again to remove"
                onConfirm={() => uninvite(member)}
              />
            )}
          </li>
        ))}
      </ul>
      {owner && info.memberEmails.length < MAX_MEMBERS && (
        <form onSubmit={submit}>
          <label>
            Invite by Google email
            <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <button disabled={busy}>Invite</button>
          <p className="muted">
            They also need to be on your family list in Firebase. Then they sign in here and open
            this homestead.
          </p>
        </form>
      )}
    </>
  );
}

/** Playing one homestead with the family. */
export function TogetherSection({ session }: { session: SessionStore }) {
  const { homes, open, busy, openHome, leaveHome, share } = useStore(session);

  if (open) {
    return (
      <>
        <h3>Playing together: {open.info?.name ?? '…'}</h3>
        <Members session={session} open={open} />
        <button onClick={leaveHome}>Back to my own game</button>
      </>
    );
  }
  if (!homes) return null;
  return (
    <>
      <h3>Play together</h3>
      {homes.map((home) => (
        <button key={home.id} className="primary" onClick={() => openHome(home.id)}>
          Open {home.name}
        </button>
      ))}
      <ConfirmButton
        label="Share this homestead"
        confirm="Tap again to share a copy"
        onConfirm={() => !busy && share()}
      />
    </>
  );
}
