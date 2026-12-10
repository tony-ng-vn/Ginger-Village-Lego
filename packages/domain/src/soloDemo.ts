import { claimBuilderSlot, createInitialPlotState } from './state.js';
import { placeSurprise } from './surprises.js';
import type { BuilderSlot, PlotState } from './types.js';

export const SOLO_DEMO_PLOT_ID = 'solo-demo-plot';
export const SOLO_DEMO_PUBLIC_ID = 'solo-demo-public';
export const SOLO_DEMO_SURPRISE_ID = 'solo-demo-elf-letter';

export interface SoloDemoSession {
  readonly plot: PlotState;
  readonly activeKit: BuilderSlot;
}

/**
 * Creates an isolated, client-only Solo Demo Plot pre-seeded with one charming hidden
 * interior Surprise from "Guildmas Elf" (Slot B) so solo Visitors starting in Kit A can
 * immediately experience Lift-off Roof, Surprise unwrapping, Kit A/B toggling across all
 * 4 balanced Stages, and the Stage 4 Cozy Night finale without touching any real Plot API.
 */
export function createSoloDemoState(now: string = new Date().toISOString()): SoloDemoSession {
  const basePlot = createInitialPlotState({
    plotId: SOLO_DEMO_PLOT_ID,
    publicId: SOLO_DEMO_PUBLIC_ID,
    pairKeyHash: null,
    creatorNickname: 'You (Kit A)',
    title: 'Solo Demo Gingerbread House',
    isSoloDemo: true,
    now,
  });

  const claimed = claimBuilderSlot(basePlot, {
    slot: 'B',
    nickname: 'Guildmas Elf (Kit B)',
    now,
  });

  if (!claimed.ok) {
    throw new Error(`Failed to initialize Solo Demo Slot B: ${claimed.error.message}`);
  }

  const seeded = placeSurprise(claimed.value.state, {
    surpriseId: SOLO_DEMO_SURPRISE_ID,
    actorSlot: 'B',
    vessel: 'folded_letter',
    anchorId: 'anchor_interior_hearth_left',
    note: 'Happy Guildmas! Try toggling Kit A & Kit B to finish all 4 Stages, use Lift-off Roof to peek inside, and watch the Cozy Night finale light up!',
    photoObjectKey: null,
    sealedUntilLightsOn: false,
    now,
  });

  if (!seeded.ok) {
    throw new Error(`Failed to seed Solo Demo Surprise: ${seeded.error.message}`);
  }

  return {
    plot: {
      ...seeded.value.state,
      title: 'Solo Demo Gingerbread House',
    },
    activeKit: 'A',
  };
}

export function switchSoloDemoKit(
  session: SoloDemoSession,
  nextKit?: BuilderSlot,
): SoloDemoSession {
  const activeKit: BuilderSlot = nextKit ?? (session.activeKit === 'A' ? 'B' : 'A');
  return {
    ...session,
    activeKit,
  };
}
