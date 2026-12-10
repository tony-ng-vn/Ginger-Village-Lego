import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Camera,
  Gift,
  Lock,
  Mail,
  Package,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  MAX_SURPRISE_NOTE_LENGTH,
  type ProjectedSurprise,
  type SurpriseAnchor,
  type SurpriseVessel,
} from '@gingerbread/domain';
import { blobToDataUrl, compressSurprisePhoto } from '../lib/photoCompression';

const VESSEL_META: Record<SurpriseVessel, { label: string; icon: typeof Gift }> = {
  keepsake_box: { label: 'Keepsake Box', icon: Package },
  folded_letter: { label: 'Folded Letter', icon: Mail },
  photo_frame: { label: 'Photo Frame', icon: Camera },
  mailbox_note: { label: 'Mailbox Note', icon: Gift },
};

export interface SurpriseComposerSubmitPayload {
  readonly anchorId: string;
  readonly vessel: SurpriseVessel;
  readonly note: string;
  readonly sealedUntilLightsOn: boolean;
  readonly compressedPhotoBlob: Blob | null;
  readonly removeExistingPhoto?: boolean;
}

interface SurpriseComposerModalProps {
  anchor: SurpriseAnchor;
  editingSurprise?: ProjectedSurprise | null;
  lightsOnAlready: boolean;
  onClose: () => void;
  onSubmit: (payload: SurpriseComposerSubmitPayload) => Promise<void>;
  onDelete?: (surpriseId: string) => Promise<void>;
}

export function SurpriseComposerModal({
  anchor,
  editingSurprise = null,
  lightsOnAlready,
  onClose,
  onSubmit,
  onDelete,
}: SurpriseComposerModalProps) {
  const defaultVessel =
    editingSurprise?.vessel && anchor.allowedVessels.includes(editingSurprise.vessel)
      ? editingSurprise.vessel
      : anchor.allowedVessels[0] ?? 'keepsake_box';

  const [vessel, setVessel] = useState<SurpriseVessel>(defaultVessel);
  const [note, setNote] = useState(editingSurprise?.note ?? '');
  const [sealedUntilLightsOn, setSealedUntilLightsOn] = useState(
    editingSurprise?.sealedUntilLightsOn ?? false,
  );
  const [compressedBlob, setCompressedBlob] = useState<Blob | null>(null);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string | null>(null);
  const [photoInfo, setPhotoInfo] = useState<string | null>(null);
  const [compressing, setCompressing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handlePhotoChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setCompressing(true);
    try {
      const result = await compressSurprisePhoto(file);
      const preview = await blobToDataUrl(result.blob);
      setCompressedBlob(result.blob);
      setPhotoPreviewUrl(preview);
      setPhotoInfo(
        `${result.width}x${result.height} · ${Math.max(1, Math.round(result.bytes / 1024))} KB (EXIF stripped)`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not process photo.');
      setCompressedBlob(null);
      setPhotoPreviewUrl(null);
      setPhotoInfo(null);
    } finally {
      setCompressing(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = note.trim();
    if (!trimmed) {
      setError('Write a personal holiday note (1–500 characters).');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await onSubmit({
        anchorId: anchor.anchorId,
        vessel,
        note: trimmed,
        sealedUntilLightsOn,
        compressedPhotoBlob: compressedBlob,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save Surprise.');
      setSubmitting(false);
    }
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Hide a Surprise">
      <form className="modal-card" onSubmit={handleSubmit}>
        <div className="modal-header">
          <h2 className="modal-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Gift size={20} /> {editingSurprise ? 'Edit Wrapped Surprise' : 'Hide a Surprise'}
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
          Spot: <strong>{anchor.label}</strong> ({anchor.layer === 'interior' ? 'Inside House' : 'Snowy Yard'}).{' '}
          Surprises stay strictly private to your Pair Link, even if your House is displayed in the Village.
        </p>

        <div className="field-group">
          <span className="field-label">Choose a Vessel</span>
          <div className="vessel-grid">
            {(['keepsake_box', 'folded_letter', 'photo_frame', 'mailbox_note'] as SurpriseVessel[]).map(
              (v) => {
                const Icon = VESSEL_META[v].icon;
                const allowed = anchor.allowedVessels.includes(v);
                return (
                  <button
                    key={v}
                    type="button"
                    disabled={!allowed}
                    className={`vessel-option ${vessel === v ? 'selected' : ''}`}
                    onClick={() => setVessel(v)}
                  >
                    <Icon size={16} />
                    <span>{VESSEL_META[v].label}</span>
                  </button>
                );
              },
            )}
          </div>
        </div>

        <div className="field-group">
          <label className="field-label" htmlFor="surprise-note">
            <span>Personal Note</span>
            <span>
              {note.trim().length}/{MAX_SURPRISE_NOTE_LENGTH}
            </span>
          </label>
          <textarea
            id="surprise-note"
            data-testid="surprise-note-input"
            className="cozy-textarea"
            rows={4}
            maxLength={MAX_SURPRISE_NOTE_LENGTH}
            placeholder="Write a warm holiday message for your partner to discover..."
            value={note}
            onChange={(e) => setNote(e.target.value)}
            required
          />
        </div>

        <div className="field-group">
          <label className="field-label" htmlFor="surprise-photo">
            <span>Optional Keepsake Photo (auto-compressed & EXIF stripped)</span>
          </label>
          <input
            id="surprise-photo"
            data-testid="surprise-photo-input"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handlePhotoChange}
            disabled={compressing || submitting}
          />
          {compressing && <p className="helper-text">Compressing photo on your device...</p>}
          {photoInfo && <p className="helper-text">{photoInfo}</p>}
          {photoPreviewUrl && (
            <img src={photoPreviewUrl} alt="Compressed Surprise preview" className="keepsake-photo" />
          )}
        </div>

        {!lightsOnAlready && (
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontSize: '0.88rem', fontWeight: 700 }}>
            <input
              type="checkbox"
              data-testid="surprise-seal-checkbox"
              checked={sealedUntilLightsOn}
              onChange={(e) => setSealedUntilLightsOn(e.target.checked)}
            />
            <Lock size={15} /> Keep sealed until Lights On (Stage 4 finale)
          </label>
        )}

        {error && <p className="error-text">{error}</p>}

        <div className="modal-actions" style={{ justifyContent: editingSurprise && onDelete ? 'space-between' : 'flex-end' }}>
          {editingSurprise && onDelete && (
            <button
              type="button"
              className="btn btn-cream"
              onClick={async () => {
                setSubmitting(true);
                try {
                  await onDelete(editingSurprise.surpriseId);
                  onClose();
                } catch (err) {
                  setError(err instanceof Error ? err.message : 'Could not delete Surprise.');
                  setSubmitting(false);
                }
              }}
              disabled={submitting}
            >
              <Trash2 size={15} /> Remove
            </button>
          )}
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="btn btn-cream" onClick={onClose} disabled={submitting}>
              Cancel
            </button>
            <button
              type="submit"
              className="btn btn-primary"
              data-testid="surprise-submit-btn"
              disabled={submitting || compressing}
            >
              <Sparkles size={16} />
              {submitting ? 'Wrapping...' : editingSurprise ? 'Save Changes' : 'Wrap & Hide'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}

interface KeepsakeViewModalProps {
  surprise: ProjectedSurprise;
  authorName: string;
  loadPhotoUrl?: (surpriseId: string) => Promise<string | null>;
  onClose: () => void;
}

export function KeepsakeViewModal({
  surprise,
  authorName,
  loadPhotoUrl,
  onClose,
}: KeepsakeViewModalProps) {
  const [photoSrc, setPhotoSrc] = useState<string | null>(null);
  const [loadingPhoto, setLoadingPhoto] = useState(false);

  useEffect(() => {
    let active = true;
    let objectUrlToRevoke: string | null = null;
    if (surprise.photoObjectKey && loadPhotoUrl) {
      setLoadingPhoto(true);
      void loadPhotoUrl(surprise.surpriseId)
        .then((url) => {
          if (!active) {
            if (url && url.startsWith('blob:')) URL.revokeObjectURL(url);
            return;
          }
          if (url && url.startsWith('blob:')) {
            objectUrlToRevoke = url;
          }
          setPhotoSrc(url);
        })
        .catch(() => {
          if (active) setPhotoSrc(null);
        })
        .finally(() => {
          if (active) setLoadingPhoto(false);
        });
    }
    return () => {
      active = false;
      if (objectUrlToRevoke) {
        URL.revokeObjectURL(objectUrlToRevoke);
      }
    };
  }, [surprise.surpriseId, surprise.photoObjectKey, loadPhotoUrl]);

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Unwrapped Surprise">
      <div className="modal-card" data-testid="keepsake-modal">
        <div className="modal-header">
          <h2 className="modal-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Sparkles size={20} /> Surprise from {authorName}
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

        <div className="keepsake-note-box" data-testid="keepsake-note-text">
          {surprise.note}
        </div>

        {loadingPhoto && <p className="helper-text">Loading keepsake photo...</p>}
        {photoSrc && (
          <img
            src={photoSrc}
            alt={`Surprise keepsake from ${authorName}`}
            className="keepsake-photo"
            data-testid="keepsake-photo-img"
          />
        )}

        <p className="helper-text">
          Strictly private to your Pair Link. You can reopen this keepsake anytime on your Plot.
        </p>

        <div className="modal-actions">
          <button
            type="button"
            className="btn btn-primary"
            data-testid="keepsake-close-btn"
            onClick={onClose}
          >
            Close Keepsake
          </button>
        </div>
      </div>
    </div>
  );
}
