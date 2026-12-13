import { describe, expect, it } from 'vitest';
import {
  canViewerReadSurprisePhoto, deleteSurprise, placeSurprise, projectPlotForBuilder,
  projectPublicHouse, setPlotPublished, unwrapSurprise, updateSurprise,
} from '../index.js';
import { NOW, makeClaimedPlot, finishAllStages, value } from './house.js';

const left = 'anchor_interior_hearth_left';
const author = { actorSlot: 'A', now: NOW } as const;
const partner = { actorSlot: 'B', now: NOW } as const;

describe('Wrapped surprises and privacy', () => {
  it('rejects invalid notes and the mailbox before its stage opens', () => {
    const state = makeClaimedPlot();
    for (const note of ['    ', 'x'.repeat(501)]) {
      expect(placeSurprise(state, {
        ...author, surpriseId: 's-invalid', vessel: 'folded_letter', anchorId: left, note,
      })).toMatchObject({ ok: false, error: { code: 'INVALID_SURPRISE_NOTE' } });
    }
    expect(placeSurprise(state, {
      ...author, surpriseId: 's-mailbox-early', vessel: 'mailbox_note',
      anchorId: 'anchor_exterior_mailbox', note: 'Happy holidays!',
    })).toMatchObject({ ok: false, error: { code: 'SURPRISE_ANCHOR_LOCKED' } });
  });

  it('allows only the author to change a wrapped note and locks it after opening', () => {
    const owner = { ...author, surpriseId: 's-1' };
    const guest = { ...partner, surpriseId: 's-1' };
    const placed = value(placeSurprise(makeClaimedPlot(), {
      ...owner, vessel: 'photo_frame', anchorId: 'anchor_interior_hearth_right',
      note: '  Our snowy cabin trip!  ', photoObjectKey: 'plot-surprise/s-1.webp', sealedUntilLightsOn: false,
    }));
    expect(placed.surprise?.note).toBe('Our snowy cabin trip!');
    const { state } = value(updateSurprise(placed.state, { ...owner, note: 'Updated cozy memory!' }));
    const forbidden = { ok: false, error: { code: 'SURPRISE_FORBIDDEN' } };
    expect(updateSurprise(state, { ...guest, note: 'Sneaky edit' })).toMatchObject(forbidden);
    expect(deleteSurprise(state, guest)).toMatchObject(forbidden);
    expect(unwrapSurprise(state, owner)).toMatchObject(forbidden);

    const opened = value(unwrapSurprise(state, guest));
    expect(opened.surprise).toMatchObject({ unwrappedAt: NOW, note: 'Updated cozy memory!' });
    const locked = { ok: false, error: { code: 'SURPRISE_ALREADY_UNWRAPPED' } };
    expect(updateSurprise(opened.state, { ...owner, note: 'Too late' })).toMatchObject(locked);
    expect(deleteSurprise(opened.state, owner)).toMatchObject(locked);

    const draft = { ...author, surpriseId: 's-temp' };
    const second = value(placeSurprise(opened.state, {
      ...draft, vessel: 'keepsake_box', anchorId: left, note: 'Draft note',
    }));
    const deleted = value(deleteSurprise(second.state, draft));
    expect(deleted.state.surprises.map(s => s.surpriseId)).toEqual(['s-1']);
  });

  it('keeps the contents private until the partner unwraps the gift after the finale', () => {
    const surpriseId = 's-sealed';
    const contents = { note: 'Meet me at the train station Dec 24!', photoObjectKey: 'plot-surprise/s-sealed.webp' };
    const { state } = value(placeSurprise(makeClaimedPlot(), {
      ...author, surpriseId, vessel: 'keepsake_box', anchorId: left, ...contents, sealedUntilLightsOn: true,
    }));
    expect(projectPlotForBuilder(state, 'A').surprises[0]).toMatchObject({ ...contents, isSealed: true });
    expect(canViewerReadSurprisePhoto(state, surpriseId, 'A')).toBe(true);

    const before = projectPlotForBuilder(state, 'B');
    const hidden = { note: null, photoObjectKey: null };
    expect(before.surprises[0]).toMatchObject({ ...hidden, isSealed: true, canUnwrap: false });
    for (const secret of ['Meet me at the train station', 's-sealed.webp', 'super-secret-pair-key-hash']) {
      expect(JSON.stringify(before)).not.toContain(secret);
    }
    expect(canViewerReadSurprisePhoto(state, surpriseId, 'B')).toBe(false);
    const request = { ...partner, surpriseId };
    expect(unwrapSurprise(state, request)).toMatchObject({ ok: false, error: { code: 'SURPRISE_SEALED' } });

    const finished = finishAllStages(state);
    expect(finished.lightsOnFinaleTriggered).toBe(true);
    expect(projectPlotForBuilder(finished, 'B').surprises[0]).toMatchObject({
      ...hidden, isSealed: false, canUnwrap: true,
    });
    expect(canViewerReadSurprisePhoto(finished, surpriseId, 'B')).toBe(false);
    const opened = value(unwrapSurprise(finished, request)).state;
    expect(projectPlotForBuilder(opened, 'B').surprises[0]).toMatchObject(contents);
    expect(canViewerReadSurprisePhoto(opened, surpriseId, 'B')).toBe(true);
  });

  it('keeps both opened and sealed surprises out of the public house', () => {
    const first = value(placeSurprise(makeClaimedPlot(), {
      ...author, surpriseId: 'priv-s1', vessel: 'photo_frame', anchorId: left,
      note: 'PRIVATE_NOTE_ALPHA_SECRET', photoObjectKey: 'plot-surprise/priv-s1.webp', sealedUntilLightsOn: false,
    }));
    const opened = value(unwrapSurprise(first.state, { ...partner, surpriseId: 'priv-s1' }));
    const second = value(placeSurprise(opened.state, {
      ...partner, surpriseId: 'priv-s2', vessel: 'folded_letter', anchorId: 'anchor_exterior_porch',
      note: 'PRIVATE_NOTE_BETA_SEALED', photoObjectKey: 'plot-surprise/priv-s2.webp', sealedUntilLightsOn: true,
    }));
    const house = projectPublicHouse(value(setPlotPublished(second.state, { isPublished: true, now: NOW })));
    expect(house).toMatchObject({ publicId: 'pub-surprise', isPublished: true, isSeededSample: false });
    for (const key of ['surprises', 'pairKeyHash', 'plotId', 'events']) expect(key in house).toBe(false);
    const serialized = JSON.stringify(house);
    for (const secret of ['priv-s1', 'priv-s2', 'PRIVATE_NOTE_ALPHA_SECRET', 'PRIVATE_NOTE_BETA_SEALED',
      'super-secret-pair-key-hash', 'plot-surprise']) {
      expect(serialized).not.toContain(secret);
    }
  });
});
