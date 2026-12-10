import { useState, type FormEvent } from 'react';
import { Check, Copy, Share2, Users, X } from 'lucide-react';
import {
  MAX_NICKNAME_LENGTH,
  type BuilderProfile,
  type BuilderSlot,
} from '@gingerbread/domain';

interface JoinPartnerModalProps {
  slotAName: string;
  houseTitle: string;
  onClaimB: (nickname: string) => Promise<void>;
  onSelectExistingA: () => void;
}

export function JoinPartnerModal({
  slotAName,
  houseTitle,
  onClaimB,
  onSelectExistingA,
}: JoinPartnerModalProps) {
  const [nickname, setNickname] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = nickname.trim();
    if (!trimmed) {
      setError('Please pick a nickname to claim Kit B.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await onClaimB(trimmed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to join this Plot.');
      setSubmitting(false);
    }
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Join Gingerbread House">
      <form className="modal-card" onSubmit={handleSubmit}>
        <h2 className="modal-title">Join {slotAName}&apos;s Gingerbread House!</h2>
        <p className="helper-text">
          Welcome to <strong>{houseTitle}</strong>. Pick your Builder nickname to claim{' '}
          <strong>Kit B</strong> and start building together across all 4 Stages.
        </p>

        <div className="field-group">
          <label className="field-label" htmlFor="join-nickname">
            <span>Your Builder Nickname (Kit B)</span>
            <span>
              {nickname.trim().length}/{MAX_NICKNAME_LENGTH}
            </span>
          </label>
          <input
            id="join-nickname"
            data-testid="join-nickname-input"
            className="cozy-input"
            type="text"
            maxLength={MAX_NICKNAME_LENGTH}
            placeholder="e.g. Theo"
            value={nickname}
            onChange={(e) => setNickname(e.target.value)}
            autoFocus
            required
          />
        </div>

        {error && <p className="error-text">{error}</p>}

        <div className="modal-actions" style={{ justifyContent: 'space-between' }}>
          <button
            type="button"
            className="btn btn-cream"
            data-testid="resume-slot-a-btn"
            onClick={onSelectExistingA}
            disabled={submitting}
          >
            I&apos;m {slotAName} (Kit A)
          </button>
          <button
            type="submit"
            className="btn btn-primary"
            data-testid="join-claim-btn"
            disabled={submitting}
          >
            {submitting ? 'Joining...' : 'Claim Kit B & Enter'}
          </button>
        </div>
      </form>
    </div>
  );
}

interface ChooseBuilderModalProps {
  houseTitle: string;
  builderA: BuilderProfile;
  builderB: BuilderProfile;
  onChoose: (slot: BuilderSlot) => void;
}

export function ChooseBuilderModal({
  houseTitle,
  builderA,
  builderB,
  onChoose,
}: ChooseBuilderModalProps) {
  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Which Builder are you?">
      <div className="modal-card">
        <h2 className="modal-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Users size={22} /> Which Builder are you?
        </h2>
        <p className="helper-text">
          Both Builder slots on <strong>{houseTitle}</strong> are claimed. Pick your Builder slot to
          resume on this device.
        </p>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          <button
            type="button"
            className="btn btn-primary"
            data-testid="pick-builder-a-btn"
            onClick={() => onChoose('A')}
          >
            {builderA.nickname} (Kit A)
          </button>
          <button
            type="button"
            className="btn btn-holly"
            data-testid="pick-builder-b-btn"
            onClick={() => onChoose('B')}
          >
            {builderB.nickname} (Kit B)
          </button>
        </div>
      </div>
    </div>
  );
}

interface SharePairLinkModalProps {
  pairUrl: string;
  partnerJoined: boolean;
  onClose: () => void;
  onCopied: () => void;
}

export function SharePairLinkModal({
  pairUrl,
  partnerJoined,
  onClose,
  onCopied,
}: SharePairLinkModalProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(pairUrl);
    } catch {
      // Fallback selection copy
      const input = document.createElement('input');
      input.value = pairUrl;
      document.body.appendChild(input);
      input.select();
      document.execCommand('copy');
      document.body.removeChild(input);
    }
    setCopied(true);
    onCopied();
    setTimeout(() => setCopied(false), 2000);
  };

  const handleShare = async () => {
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          title: 'Build a Gingerbread House with me!',
          text: 'Open our private Pair Link to claim Kit B and decorate our Gingerbread House together.',
          url: pairUrl,
        });
      } catch {
        // User cancelled native share
      }
    }
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Share Pair Link">
      <div className="modal-card">
        <div className="modal-header">
          <h2 className="modal-title">Your Private Pair Link</h2>
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            onClick={onClose}
            aria-label="Close"
          >
            <X size={20} />
          </button>
        </div>
        <p className="helper-text">
          {partnerJoined
            ? 'Bookmark or save this Pair Link to revisit your House and private Surprises anytime on any device.'
            : 'Send this private Pair Link to your partner so they can claim Kit B! Save it for yourself too — there are no passwords.'}
        </p>

        <input
          className="cozy-input"
          type="text"
          readOnly
          value={pairUrl}
          data-testid="pair-link-input"
          onFocus={(e) => e.currentTarget.select()}
        />

        <div className="modal-actions">
          {typeof navigator !== 'undefined' && typeof navigator.share === 'function' && (
            <button type="button" className="btn btn-holly" onClick={handleShare}>
              <Share2 size={16} /> Share
            </button>
          )}
          <button
            type="button"
            className="btn btn-primary"
            data-testid="pair-link-copy-btn"
            onClick={handleCopy}
          >
            {copied ? <Check size={16} /> : <Copy size={16} />}
            {copied ? 'Copied!' : 'Copy Pair Link'}
          </button>
        </div>
      </div>
    </div>
  );
}
