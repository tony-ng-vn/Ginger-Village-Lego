import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import { createInitialPlotState, projectPlotForBuilder, type BlueprintTarget } from '@gingerbread/domain';
import { BuildingBook } from '../components/BuildingBook';
import { getBuildStep } from '@gingerbread/domain';
import { RoomClock } from '../lib/roomClock';
import { cozyAudio } from '../lib/audio';
import { PlotWorkspace } from '../components/PlotWorkspace';

vi.mock('../three/PlotScene', () => ({
  PlotScene: ({ guidedTarget, onPlaceGuidedTarget, isNight }: {
    isNight: boolean;
    guidedTarget?: BlueprintTarget;
    onPlaceGuidedTarget: (target: BlueprintTarget) => void;
  }) => (
    <div data-testid="cottage" data-lit={isNight}>
      {guidedTarget && <button onClick={() => onPlaceGuidedTarget(guidedTarget)}>Target</button>}
    </div>
  ),
}));

describe('Building book', () => {
  it('asks for a shape match only while both the rug and the fireplace are missing', () => {
    const floor = [{ targetId: 's1_base_front' }, { targetId: 's1_base_back' }];
    const props = { hand: { current: null }, slot: 'A' as const, partner: 'June', held: true, partnerHolding: false, onPick: vi.fn() };
    const view = render(<BuildingBook step={getBuildStep(floor, 1)!} {...props} />);
    expect(screen.getByText('Match the shape')).toBeInTheDocument();
    const next = getBuildStep([...floor, { targetId: 's1_fireplace' }], 1)!;
    view.rerender(<BuildingBook step={next} {...props} />);
    expect(screen.getByText('Tap the glow')).toBeInTheDocument();
  });

  it('requires pickup and lets the builder retry the same piece after a failed placement', async () => {
    const plot = projectPlotForBuilder(createInitialPlotState({
      plotId: 'plot', publicId: 'public', pairKeyHash: 'hash',
      creatorNickname: 'Olive', now: new Date().toISOString(),
    }), 'A');
    const share = vi.fn();
    const execute = vi.fn().mockResolvedValue({ ok: false, errorMessage: 'Try again.' });
    render(
      <PlotWorkspace plot={plot} roomClock={new RoomClock()} displayedBricks={[]} isNight={false} isMuted
        onToggleNight={vi.fn()} onToggleMute={vi.fn()} onNavigateVillage={vi.fn()}
        onCursorMove={share} onExecuteCommand={execute} justPlacedMap={{}} bursts={[]} onTriggerBurst={vi.fn()} />,
    );
    expect(screen.queryByText('Target')).toBeNull();
    fireEvent.click(screen.getByTestId('pick-brick'));
    // The scene is mocked. No animation frame can have sent this pickup.
    expect(share).toHaveBeenLastCalledWith(expect.objectContaining({
      targetId: getBuildStep([], 1)!.A!.targetId,
      carry: { grip: 'held', points: [] },
    }));
    expect(execute).not.toHaveBeenCalled();
    const spot = screen.getByText('Target');
    fireEvent.click(spot);
    fireEvent.click(spot);
    // Even a second tap before the first frame should start the partner's walk.
    expect(share).toHaveBeenLastCalledWith(expect.objectContaining({
      carry: { grip: 'held', points: [[-3, .5, -3.5]] },
    }));
    expect(execute).toHaveBeenCalledTimes(1);
    expect(execute).toHaveBeenCalledWith(expect.objectContaining({
      actorSlot: 'A', targetId: getBuildStep([], 1)!.A!.targetId, rotation: 0,
    }));
    await screen.findByText('Try again.');
    expect(share).toHaveBeenLastCalledWith(expect.objectContaining({
      carry: { grip: 'held', points: [] },
    }));
    fireEvent.click(screen.getByText('Target'));
    await waitFor(() => expect(execute).toHaveBeenCalledTimes(2));
  });

  it('waits for the last snap before welcoming the pair, without replaying it for decorations', () => {
    const plot = projectPlotForBuilder(createInitialPlotState({
      plotId: 'home', publicId: 'public', pairKeyHash: 'hash',
      creatorNickname: 'Olive', now: new Date().toISOString(),
    }), 'A');
    vi.stubGlobal('ResizeObserver', class {
      observe() {}
      disconnect() {}
    });
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    const song = vi.spyOn(cozyAudio, 'playLightsOnFinale');
    const night = vi.fn();
    const show = (done: boolean, moving: string[]) => (
      <PlotWorkspace plot={{ ...plot, mode: done ? 'free_remix' : 'guided', lightsOnFinaleTriggered: done }}
        roomClock={new RoomClock()} displayedBricks={[]} isNight={false} isMuted={false} onToggleNight={night}
        onToggleMute={vi.fn()} onNavigateVillage={vi.fn()} onExecuteCommand={vi.fn()}
        justPlacedMap={Object.fromEntries(moving.map(id => [id, { at: 1, delay: 0 }]))} bursts={[]} onTriggerBurst={vi.fn()} />
    );
    const view = render(show(false, []));
    try {
      view.rerender(show(true, ['ruby', 'mint']));
      view.rerender(show(true, ['mint']));
      expect(screen.getByTestId('cottage')).toHaveAttribute('data-lit', 'true');
      expect(song).not.toHaveBeenCalled();
      expect(night).not.toHaveBeenCalled();
      expect(screen.queryByTestId('lights-on-finale-banner')).toBeNull();
      view.rerender(show(true, []));
      expect(screen.getByTestId('lights-on-finale-banner')).toBeVisible();
      view.rerender(show(true, ['gift']));
      expect(screen.getByTestId('lights-on-finale-banner')).toBeVisible();
      view.rerender(show(true, []));
      expect(song).toHaveBeenCalledTimes(1);
      expect(night).toHaveBeenCalledTimes(1);
      expect(vi.getTimerCount()).toBeGreaterThan(0);
      view.unmount();
      expect(vi.getTimerCount()).toBe(0);

      // Opening the same house later should keep the glow without restarting the finale.
      const resumed = render(show(true, []));
      expect(screen.getByTestId('cottage')).toHaveAttribute('data-lit', 'true');
      expect(song).toHaveBeenCalledTimes(1);
      fireEvent.keyDown(window, { key: 'n' });
      resumed.rerender(show(true, ['present']));
      expect(screen.getByTestId('cottage')).toHaveAttribute('data-lit', 'false');
      resumed.unmount();
    } finally {
      song.mockRestore();
      vi.useRealTimers();
      vi.unstubAllGlobals();
    }
  });
});
