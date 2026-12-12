import { useState, type FormEvent } from 'react';
import { MAX_NICKNAME_LENGTH } from '@gingerbread/domain';

interface StartHouseModalProps {
  onClose: () => void;
  onCreate: (nickname: string, title?: string) => Promise<void>;
}

export function StartHouseModal({ onClose, onCreate }: StartHouseModalProps) {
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
      setError(err instanceof Error ? err.message : 'Could not create your Plot.');
      setSubmitting(false);
    }
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Start a House">
      <form className="modal-card" onSubmit={handleSubmit}>
        <div className="modal-header">
          <h2 className="modal-title">Who is building?</h2>
        </div>

        <p className="helper-text">
          You will get a private invitation to send to the other builder.
        </p>

        <div className="field-group">
          <label className="field-label" htmlFor="creator-nickname">
            <span>Your name</span>
            <span>
              {nickname.trim().length}/{MAX_NICKNAME_LENGTH}
            </span>
          </label>
          <input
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
            <span>House name, if you have one</span>
          </label>
          <input
            id="house-title-opt"
            data-testid="create-title-input"
            className="cozy-input"
            type="text"
            maxLength={60}
            placeholder="e.g. Peppermint Cottage"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </div>

        {error && <p className="error-text">{error}</p>}

        <div className="modal-actions">
          <button type="button" className="btn btn-cream" onClick={onClose} disabled={submitting}>
            Cancel
          </button>
          <button
            type="submit"
            className="btn btn-primary"
            data-testid="create-plot-submit"
            disabled={submitting}
          >
            {submitting ? 'Getting ready...' : 'Make invitation'}
          </button>
        </div>
      </form>
    </div>
  );
}
