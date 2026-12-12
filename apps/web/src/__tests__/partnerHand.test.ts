// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { expect, it } from 'vitest';
import type { BuilderCursorState } from '@gingerbread/domain';
import { usePartnerHand } from '../lib/usePartnerHand';

it('streams points to the moving model without rendering the book again until the grip changes', () => {
  const drag: BuilderCursorState = {
    slot: 'B', targetId: 'piece_10_0_4', brickKind: 'butter_brick', grid: { x: 10, y: 0, z: 4 },
    rotation: 0, updatedAt: 'first', carry: { grip: 'drag', points: [[2, 3, 4]] },
  };
  let renders = 0;
  const { result } = renderHook(() => {
    renders++;
    return usePartnerHand();
  });
  act(() => result.current.update(drag));
  const first = renders;
  const held = result.current.cursor;
  act(() => result.current.update({ ...drag, updatedAt: 'moving', carry: { grip: 'drag', points: [[5, 4, 2]] } }));
  expect(renders).toBe(first);
  expect(held?.carry?.points.current).toEqual([[5, 4, 2]]);
  act(() => result.current.update({ ...drag, updatedAt: 'over', carry: { grip: 'aligned', points: [] } }));
  expect(result.current.cursor?.carry?.grip).toBe('aligned');
  act(() => result.current.update(null));
  expect(result.current.cursor).toBeNull();
});
