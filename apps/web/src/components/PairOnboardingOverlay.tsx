import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type FormEvent } from 'react';
import { ApiClientError, forgetDevice, makeBuilderKey, restoreBuilder } from '../lib/api';
import { Arrival } from './Arrival';
import { BuilderPortrait } from './BuilderPortrait';
import {
  MAX_NICKNAME_LENGTH,
  type BuilderProfile,
  type BuilderSlot,
} from '@gingerbread/domain';

interface JoinPartnerModalProps {
  slotAName: string;
  houseTitle: string;
  onClaimB: (nickname: string) => Promise<void>;
  onBack: () => void;
  onSelectExistingA?: () => Promise<void>;
}

export function JoinPartnerModal({
  slotAName,
  houseTitle,
  onClaimB,
  onSelectExistingA,
  onBack,
}: JoinPartnerModalProps) {
  const [nickname, setNickname] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = nickname.trim();
    if (!trimmed) {
      setError('Enter your name to join.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await onClaimB(trimmed);
    } catch {
      setError("We couldn't connect. Try joining again.");
      setSubmitting(false);
    }
  };

  async function resume() {
    setSubmitting(true);
    try {
      await onSelectExistingA?.();
    } catch {
      setSubmitting(false);
      setError('Could not open your house. Please try again.');
    }
  }

  return (
    <Arrival title={houseTitle} instruction={slotAName + ' saved you a seat.'}>
      <form className="invitation-note join-note" onSubmit={handleSubmit}>
        <BuilderPortrait slot="B" />
        <label className="field-label" htmlFor="join-nickname">What should we call you?</label>
        <input id="join-nickname" data-testid="join-nickname-input" className="cozy-input"
          maxLength={MAX_NICKNAME_LENGTH} placeholder="Your name" value={nickname}
          onChange={e => setNickname(e.target.value)} required autoComplete="nickname" />
        {error && <p role="alert" className="error-text">{error}</p>}
        <button type="submit" className="brick-button" data-seat="B" data-testid="join-claim-btn"
          disabled={submitting} aria-busy={submitting}>{submitting ? 'Opening the book...' : 'Build together'}</button>
        {onSelectExistingA && (
          <button type="button" className="text-link" data-testid="resume-slot-a-btn"
            onClick={resume} disabled={submitting}>Return as {slotAName} on this older invitation</button>
        )}
        <button type="button" className="text-link" onClick={onBack} disabled={submitting}>Back to clearing</button>
      </form>
    </Arrival>
  );
}

interface ChooseBuilderProps {
  houseTitle: string;
  builderA: BuilderProfile;
  builderB: BuilderProfile;
  online: readonly BuilderSlot[];
  onChoose: (slot: BuilderSlot) => Promise<void>;
}

export function ChooseBuilderModal({ houseTitle, builderA, builderB, online, onChoose }: ChooseBuilderProps) {
  const [joining, setJoining] = useState<BuilderSlot | null>(null);
  const [error, setError] = useState(false);
  async function takeSeat(slot: BuilderSlot) {
    setError(false);
    setJoining(slot);
    try {
      await onChoose(slot);
    } catch {
      setJoining(null);
      setError(true);
    }
  }

  return (
    <Arrival title={houseTitle} instruction={error ? 'Could not connect. Pick your builder to retry.' :
      joining ? 'Opening the book...' : 'Choose your builder'}>
      <div className="builder-pair" role="group" aria-label="Choose your builder">
        {(['A', 'B'] as const).map(slot => {
          const name = (slot === 'A' ? builderA : builderB).nickname;
          return (
            <button type="button" key={slot} className="take-seat" data-seat={slot}
              data-testid={slot === 'A' ? 'pick-builder-a-btn' : 'pick-builder-b-btn'}
              onClick={() => takeSeat(slot)} disabled={!!joining} aria-busy={joining === slot}>
              <BuilderPortrait slot={slot} />
              <span className="brick-button">{name}</span>
              {online.includes(slot) && <span className="at-table">Here now</span>}
            </button>
          );
        })}
      </div>
    </Arrival>
  );
}

function PaperDialog({ label, onClose, children }: {
  label: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const node = dialog.current!;
    node.showModal();
    return () => node.close();
  }, []);

  return (
    <dialog ref={dialog} className="invitation-dialog" aria-label={label}
      onCancel={event => {
        event.preventDefault();
        onClose();
      }}>
      <div className="invitation-note">
        {children}
      </div>
    </dialog>
  );
}

function useCopyLink(pairUrl: string) {
  const input = useRef<HTMLInputElement>(null);
  const [notice, setNotice] = useState<'copied' | 'manual' | null>(null);

  useEffect(() => {
    if (notice !== 'copied') return;
    const timer = setTimeout(() => setNotice(null), 2000);
    return () => clearTimeout(timer);
  }, [notice]);

  function selectLink() {
    const field = input.current;
    if (!field) return;
    field.focus({ preventScroll: true });
    field.select();
    field.setSelectionRange(0, field.value.length);
  }

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(pairUrl);
    } catch {
      if (!input.current) return;
      selectLink();
      try {
        if (!document.execCommand('copy')) return setNotice('manual');
      } catch {
        return setNotice('manual');
      }
    }
    setNotice('copied');
  }

  function copyManually() {
    selectLink();
    setNotice('manual');
  }

  return { input, handleCopy, notice, copyManually };
}

interface SharePairLinkModalProps {
  personal: boolean;
  pairUrl: string;
  partnerJoined: boolean;
  onClose: () => void;
}

export function SharePairLinkModal({
  pairUrl,
  personal,
  partnerJoined,
  onClose,
}: SharePairLinkModalProps) {
  const { input, handleCopy, notice, copyManually } = useCopyLink(pairUrl);

  async function handleShare() {
    try {
      await navigator.share({
        title: 'Build a Gingerbread House with me!',
        text: 'I have half the pieces. Will you build the other half?',
        url: pairUrl,
      });
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return;
      copyManually();
    }
  }

  return (
    <PaperDialog label="Share Pair Link" onClose={onClose}>
      <div className="invitation-picture" aria-hidden="true" />
      <h2>{partnerJoined ? 'Your house' : 'A seat for two'}</h2>
      <p role="status">
        {notice === 'manual' ? 'Copy the selected link and send it to your partner.' :
          partnerJoined ? 'Keep this link to come back to your house.' :
          'Send this link to your partner. You each have half the pieces.'}
      </p>
      <input
        ref={input}
        className="cozy-input"
        type="text"
        aria-label="Invitation link"
        readOnly
        value={pairUrl}
        data-testid="pair-link-input"
        onFocus={(e) => e.currentTarget.select()}
      />

      <div className="invitation-actions">
        {typeof navigator.share === 'function' && (
          <button type="button" className="brick-button" data-seat="B" onClick={handleShare}>Share</button>
        )}
        <button type="button" className="brick-button" data-testid="pair-link-copy-btn" onClick={handleCopy}
          autoFocus aria-live="polite">
          {notice === 'copied' ? 'Copied' : 'Copy invitation'}
        </button>
      </div>
      <small>{personal
        ? partnerJoined ? 'Only your saved devices can return. Use My builder key to switch devices.'
          : 'The first person to join takes the other seat. Your own seat stays on this device.'
        : 'Anyone with this older link can return as either builder.'}</small>
      <button type="button" className="text-link" onClick={onClose} aria-label="Close">Back to the book</button>
    </PaperDialog>
  );
}

interface BuilderKeyModalProps {
  pairKey: string;
  pairUrl: string;
  name: string;
  slot: BuilderSlot;
  onClose: () => void;
  onLeave: () => void;
}

export function BuilderKeyModal({ pairKey, pairUrl, name, slot, onClose, onLeave }: BuilderKeyModalProps) {
  const [key, setKey] = useState('');
  const [leaving, setLeaving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const { input, handleCopy, notice } = useCopyLink(key);

  async function update(action: 'leave' | 'key') {
    setBusy(true);
    setError(false);
    try {
      if (action === 'leave') {
        await forgetDevice(pairKey, slot);
        onLeave();
      } else {
        const { token } = await makeBuilderKey(pairKey, slot);
        setKey(pairUrl + '#key=' + token);
      }
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <PaperDialog label="My builder key" onClose={onClose}>
      <BuilderPortrait slot={slot} />
      <h2>{leaving ? 'Change builder?' : 'Your seat, ' + name}</h2>
      {leaving ? (
        <>
          <p>This signs you out here. Both seats and the house stay saved.</p>
          <p>Save your private link first if this is your only device.</p>
        </>
      ) : (
        <p>This device remembers you. Save a private link to return as {name} on another device.</p>
      )}
      {key ? (
        <>
          <small>Keep this link to yourself. Anyone who uses it can take your seat. It works once.</small>
          <input className="cozy-input" ref={input} readOnly aria-label="Your one-use link"
            onFocus={event => event.currentTarget.select()} value={key} />
          <button className="brick-button" data-seat={slot} onClick={handleCopy} aria-live="polite">
            {notice === 'copied' ? 'Copied' : 'Copy my private link'}
          </button>
          {notice === 'manual' && <p role="status">Copy the selected link and keep it private.</p>}
        </>
      ) : (
        <>
          <button className="brick-button" data-seat={slot} disabled={busy} onClick={() => update('key')}>
            Make a private link
          </button>
          <small>A new link replaces your last unused one.</small>
        </>
      )}
      {error && <p className="error-text" role="alert">Could not update this device. Please try again.</p>}
      <button className="text-link" disabled={busy} onClick={() => leaving ? update('leave') : setLeaving(true)}>
        {leaving ? 'Forget me here' : 'Change builder'}
      </button>
      <button className="text-link" onClick={onClose} disabled={busy}>Back to the book</button>
    </PaperDialog>
  );
}

export function RestoreBuilder({ pairKey, token, onOpen }: {
  pairKey: string;
  token: string;
  onOpen: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function useKey() {
    setBusy(true);
    setError('');
    try {
      await restoreBuilder(pairKey, token);
      onOpen();
    } catch (e) {
      setError(e instanceof ApiClientError && e.status === 403
        ? 'This link no longer works. Make a fresh one on your other device.'
        : 'Could not confirm the transfer. Open the invitation to check your seat.');
      setBusy(false);
    }
  }

  return (
    <Arrival title="Welcome home" instruction="Your private builder key">
      <div className="invitation-note join-note">
        <p>Use this one-time link on your own device. If a friend sent it, ask for the invitation instead.</p>
        {error && <p role="alert" className="error-text">{error}</p>}
        <button className="brick-button" disabled={busy} onClick={useKey}>Use my key</button>
        <button className="text-link" disabled={busy} onClick={onOpen}>Open invitation</button>
      </div>
    </Arrival>
  );
}
