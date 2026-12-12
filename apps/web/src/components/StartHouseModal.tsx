import { useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { BuilderPortrait } from './BuilderPortrait';
import { MAX_NICKNAME_LENGTH } from '@gingerbread/domain';

interface StartHouseModalProps {
  planName?: string;
  onClose: () => void;
  onCreate: (nickname: string, title?: string) => Promise<void>;
}

export function StartHouseModal({ onClose, onCreate, planName }: StartHouseModalProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const node = dialog.current!;
    node.showModal();
    return () => node.close();
  }, []);

  const [nickname, setNickname] = useState('');
  const [title, setTitle] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = nickname.trim();
    if (!trimmed) {
      setError('Please enter your name.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await onCreate(trimmed, title.trim() || undefined);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not start the house.');
      setSubmitting(false);
    }
  };

  return (
    <dialog ref={dialog} className="invitation-dialog" aria-label="Start a house"
      onCancel={(event) => {
        event.preventDefault();
        if (!submitting) onClose();
      }}>
      <form className="invitation-note" onSubmit={handleSubmit}>
        <BuilderPortrait slot="A" />
        <h2>{planName ?? 'Start a house'}</h2>
        <div className="field-group">
          <label className="field-label" htmlFor="creator-nickname">
            <span>Your name</span>
            <span>
              {nickname.trim().length}/{MAX_NICKNAME_LENGTH}
            </span>
          </label>
          <input
            autoComplete="nickname"
            id="creator-nickname"
            data-testid="create-nickname-input"
            className="cozy-input"
            type="text"
            maxLength={MAX_NICKNAME_LENGTH}
            placeholder="e.g. Clara"
            value={nickname}
            onChange={(e) => setNickname(e.target.value)}
            autoFocus
            required
          />
        </div>

        <div className="field-group">
          <label className="field-label" htmlFor="house-title-opt">
            <span>House name, optional</span>
          </label>
          <input
            id="house-title-opt"
            data-testid="create-title-input"
            className="cozy-input"
            type="text"
            maxLength={60}
            placeholder={planName ?? 'e.g. Peppermint Cottage'}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </div>

        {error && <p className="error-text">{error}</p>}

        <button type="submit" className="brick-button" data-testid="create-plot-submit" disabled={submitting}>
          {submitting ? 'Getting ready...' : 'Make invitation'}
        </button>
        <button type="button" className="text-link" onClick={onClose} disabled={submitting}>Cancel</button>
      </form>
    </dialog>
  );
}
