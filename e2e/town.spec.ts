import { expect, test } from '@playwright/test';
import { CANONICAL_BLUEPRINT } from '../packages/domain/src/blueprint';

test('a new town grows in groups and revisiting the gallery keeps the same locks', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/');
  await page.getByRole('link', { name: 'Our town' }).click();
  await expect(page.getByText('Hearth Square', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Build Hearth Cottage' })).toBeVisible();
  await page.evaluate(() => {
    for (const id of ['cottage', 'beacon']) localStorage.setItem('ginger:finished:v1:' + id, '1');
  });
  await page.reload();
  await expect(page.getByText('Windmill Hill', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Play our tune' }).click();
  await expect(page.getByRole('button', { name: 'Stop tune' })).toBeVisible();
  await page.getByRole('link', { name: 'House plans' }).click();
  await page.getByRole('button', { name: /Toadstool Hollow/ }).click();
  await expect(page.getByRole('button', { name: 'Build together' })).toBeVisible();
  await page.getByRole('button', { name: /Bumble Lodge/ }).click();
  await expect(page.getByRole('button', { name: 'Build together' })).toHaveCount(0);
});

test('both builders pick their own piece and a partner can light up the answer', async ({ browser, page, request }) => {
  const { pairKey } = await (await request.post('/api/plots', { data: { nickname: 'Wren' } })).json();
  const room = '/api/plots/' + pairKey;
  await request.post(room + '/claim', { data: { nickname: 'Jo', slot: 'B' } });
  for (const t of CANONICAL_BLUEPRINT.slice(0, 32)) {
    const placed = await request.post(room + '/commands', { data: { slot: t.kit, command: {
      type: 'place_brick', actorSlot: t.kit, brickId: 'house-moon-' + t.targetId,
      targetId: t.targetId, brickKind: t.brickKind, grid: t.grid, rotation: t.requiredRotation,
    } } });
    expect(placed.ok()).toBe(true);
    await placed.dispose();
  }
  const { plot } = await (await request.get(room + '?slot=A')).json();
  const partner = await browser.newPage({ viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true });
  try {
    await Promise.all([page, partner].map(async (p, i) => {
      await request.post(room + '/ack-replay', { data: { slot: i ? 'B' : 'A', lastSeenSeq: plot.latestSeq } });
      await p.goto('/plot/' + pairKey);
      await p.getByTestId(i ? 'pick-builder-b-btn' : 'pick-builder-a-btn').click();
      await expect(p.getByRole('group', { name: 'Choose a piece' }).getByRole('button')).toHaveCount(4);
      await expect(p.getByTestId('pick-brick')).toHaveCount(0);
    }));
    await page.getByRole('button', { name: 'Help Jo' }).click();
    await expect(partner.getByRole('button', { name: /Hearth Fireplace/ })).toHaveAttribute('data-hint', 'true');
    await expect(partner.getByRole('button', { name: /Hearth Fireplace/ }))
      .toHaveAccessibleDescription('Try this piece', { timeout: 2600 });
    await partner.getByRole('button', { name: /Hearth Fireplace/ }).tap();
    await partner.getByTestId('place-brick').tap();
    await page.locator('.piece-choice').filter({ hasNot: page.getByAltText(/Festive Rug/) }).first().click();
    await expect(page.getByTestId('place-brick')).toHaveCount(0);
    await page.getByRole('button', { name: /Festive Rug/ }).press('Enter');
    await page.getByTestId('place-brick').click();
    await expect(partner.getByTestId('book-step')).toHaveText('Step 18 of 115');
  } finally {
    await partner.close();
  }
});
