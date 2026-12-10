import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import { SOLO_DEMO_SURPRISE_ID } from '@gingerbread/domain';

vi.mock('../three/PlotScene', () => ({
  PlotScene: () => <div data-testid="mock-plot-canvas" />,
}));

import { SoloDemoPage } from '../pages/SoloDemoPage';

describe('SoloDemoPage isolated client-only workflow', () => {
  const fetchSpy = vi.fn();

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchSpy);
    fetchSpy.mockClear();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('runs 100% client-side with Kit A/B switcher, Stage 1 progression, and Surprise unwrapping without network calls', async () => {
    render(
      <SoloDemoPage
        isNight={false}
        onToggleNight={() => {}}
        isMuted={true}
        onToggleMute={() => {}}
        onNavigateVillage={() => {}}
        onNavigatePlot={() => {}}
      />,
    );

    expect(screen.getByTestId('solo-demo-workspace')).toBeInTheDocument();
    expect(screen.getByTestId('kit-switcher')).toBeInTheDocument();
    expect(screen.getByTestId('stage-badge')).toHaveTextContent('Stage 1');
    expect(screen.getByTestId('kit-a-progress')).toHaveTextContent('0/4');
    expect(screen.getByTestId('kit-b-progress')).toHaveTextContent('0/4');

    // Unwrap pre-hidden Guildmas Elf interior Surprise while on Kit A
    fireEvent.click(screen.getByTestId(`surprise-item-${SOLO_DEMO_SURPRISE_ID}`));
    expect(await screen.findByTestId('keepsake-modal')).toBeInTheDocument();
    expect(screen.getByTestId('keepsake-note-text')).toHaveTextContent(/Happy Guildmas/i);
    fireEvent.click(screen.getByTestId('keepsake-close-btn'));

    // Complete all 4 Kit A bricks in Stage 1 (rotating if needed)
    for (let i = 0; i < 16; i += 1) {
      const btn = screen.queryByTestId('snap-next-target-btn');
      if (!btn) break;
      fireEvent.click(btn);
    }

    // Stage 1 must NOT advance while Kit B still has 0/4 placed (ADR 0003)
    await waitFor(() => {
      expect(screen.getByTestId('kit-a-progress')).toHaveTextContent('4/4');
    });
    expect(screen.getByTestId('stage-badge')).toHaveTextContent('Stage 1');

    // Switch to Kit B and complete all 4 Kit B bricks -> Stage 2 unlocks!
    fireEvent.click(screen.getByTestId('kit-switch-b'));
    for (let i = 0; i < 20; i += 1) {
      const stageBadge = screen.getByTestId('stage-badge');
      if (stageBadge.textContent?.includes('Stage 2')) break;
      const btn = screen.queryByTestId('snap-next-target-btn');
      if (!btn) break;
      fireEvent.click(btn);
    }

    await waitFor(() => {
      expect(screen.getByTestId('stage-badge')).toHaveTextContent('Stage 2');
    });

    // Confirm ZERO network calls were made during Solo Demo play
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
