// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { SEEDED_SAMPLE_HOUSES } from '@gingerbread/domain';
import { VillagePage } from '../pages/VillagePage';

vi.mock('../three/VillageScene', () => ({ VillageScene: () => null }));
vi.mock('../lib/useSceneFrame', () => ({ useSceneFrame: () => ({}) }));

afterEach(() => vi.unstubAllGlobals());

it('walks past the first page, retries a failed crossing and keeps the return path', async () => {
  const homes = Array.from({ length: 23 }, (_, i) => ({
    ...SEEDED_SAMPLE_HOUSES[0], publicId: String(i), title: 'Home ' + i, isSeededSample: false,
  }));
  let offline = true;
  vi.stubGlobal('fetch', async (url: string) => {
    const params = new URL(url, location.href).searchParams;
    const start = Number(params.get('cursor'));
    const end = start + Number(params.get('limit') ?? 20);
    if (start && offline) throw new Error('Offline');
    return Response.json({ houses: homes.slice(start, end), nextCursor: end < homes.length ? String(end) : null });
  });
  render(<VillagePage isNight={false} isMuted onToggleNight={vi.fn()} onToggleMute={vi.fn()} onCreate={vi.fn()} />);
  const go = (key: string) => fireEvent.keyDown(window, { key });
  await screen.findByText('Home 0');
  for (let i = 1; i < 4; i++) go('ArrowRight');
  fireEvent.click(screen.getByTestId('next-house-btn'));
  await screen.findByRole('status');
  expect(screen.getByTestId('focused-house-title').textContent).toBe('Home 3');
  offline = false;
  for (let i = 4; i < homes.length; i++) {
    go('ArrowRight');
    await screen.findByText('Home ' + i);
  }
  for (let i = 21; i >= 0; i--) {
    go('ArrowLeft');
    await screen.findByText('Home ' + i);
  }
});

it('keeps the confirmed count when a ring is refused and accepts a later retry', async () => {
  const house = { ...SEEDED_SAMPLE_HOUSES[0]!, publicId: 'teahouse', title: 'Cocoa Hall', isSeededSample: false, picturePlan: 'tea' };
  let attempts = 0;
  vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
    if (init.method !== 'POST') return Response.json({ houses: [house], nextCursor: null });
    if (++attempts === 1) return new Response(null, { status: 429 });
    return Response.json({ publicId: house.publicId, reactionCounts: { doorbell: 51, snowSparkles: 23 } });
  });
  render(<VillagePage isNight={false} isMuted onToggleNight={vi.fn()} onToggleMute={vi.fn()} onCreate={vi.fn()} />);
  await screen.findByText('Cocoa Hall');
  const bell = screen.getByTestId('doorbell-btn');
  fireEvent.click(bell);
  await screen.findByText(/try again in a little while/i);
  expect(screen.getByTestId('doorbell-count').textContent).toBe(String(house.reactionCounts.doorbell));
  await waitFor(() => expect(bell.hasAttribute('disabled')).toBe(false));
  fireEvent.click(bell);
  await screen.findByText('51');
  await screen.findByText('Ding-dong! An owl answers the bell.');
  expect(screen.getByTestId('sparkles-count').textContent).toBe('23');
  expect(attempts).toBe(2);
});

it('cancels an outstanding reaction when the visitor leaves', async () => {
  const house = { ...SEEDED_SAMPLE_HOUSES[0]!, title: 'Rose Hall' };
  let pending: AbortSignal | null | undefined;
  vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
    if (init.method !== 'POST') return Response.json({ houses: [house], nextCursor: null });
    pending = init.signal;
    return new Promise<Response>((_, reject) => pending?.addEventListener('abort', () => reject(new Error('Left'))));
  });
  const view = render(<VillagePage isNight={false} isMuted onToggleNight={vi.fn()} onToggleMute={vi.fn()} onCreate={vi.fn()} />);
  await screen.findByText('Rose Hall');
  fireEvent.click(screen.getByTestId('snow-sparkles-btn'));
  view.unmount();
  expect(pending?.aborted).toBe(true);
});
