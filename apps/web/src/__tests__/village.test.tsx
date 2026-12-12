// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react';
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
