import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import { createInitialPlotState, projectPlotForBuilder, type BlueprintTarget } from '@gingerbread/domain';
import { BuildingBook } from '../components/BuildingBook';
import { getBuildStep } from '@gingerbread/domain';
import { PlotWorkspace } from '../components/PlotWorkspace';

vi.mock('../three/PlotScene', () => ({
  PlotScene: ({ guidedTarget, onPlaceGuidedTarget }: {
    guidedTarget?: BlueprintTarget;
    onPlaceGuidedTarget: (target: BlueprintTarget) => void;
  }) => guidedTarget && (
    <button onClick={() => onPlaceGuidedTarget(guidedTarget)}>Target</button>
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
      <PlotWorkspace plot={plot} displayedBricks={[]} isNight={false} isMuted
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
    expect(execute).toHaveBeenCalledTimes(1);
    expect(execute).toHaveBeenCalledWith(expect.objectContaining({
      actorSlot: 'A', targetId: getBuildStep([], 1)!.A!.targetId, rotation: 0,
    }));
    await screen.findByText('Try again.');
    fireEvent.click(screen.getByText('Target'));
    await waitFor(() => expect(execute).toHaveBeenCalledTimes(2));
  });
});
