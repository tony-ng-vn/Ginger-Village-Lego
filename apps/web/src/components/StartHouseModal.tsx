import { useState, type FormEvent } from 'react';
import { Home, Sparkles, X } from 'lucide-react';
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
      setError('Please enter your nickname to claim Kit A.');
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
          <h2 className="modal-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Home size={22} /> Start a Gingerbread House
          </h2>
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
          No account or password needed! You will claim <strong>Kit A</strong> on a private{' '}
          <strong>Plot</strong> and get a <strong>Pair Link</strong> to share with your partner for{' '}
          <strong>Kit B</strong>.
        </p>

        <div className="field-group">
          <label className="field-label" htmlFor="creator-nickname">
            <span>Your Builder Nickname</span>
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
            <span>House Name (optional)</span>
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
            <Sparkles size={16} />
            {submitting ? 'Baking Plot...' : 'Create Private Plot'}
          </button>
        </div>
      </form>
    </div>
  );
}
