import { expect, test } from '@playwright/test';

test('the invitation shows who sat down and remembers each choice', async ({ browser, request }) => {
  const create = await request.post('/api/plots', { data: { nickname: 'Ruby', title: 'Our little house' } });
  const { pairKey } = await create.json();
  await request.post('/api/plots/' + pairKey + '/claim', { data: { slot: 'B', nickname: 'Mint' } });
  const first = await browser.newPage({ viewport: { width: 744, height: 938 } });
  const second = await browser.newPage({
    viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce',
  });
  try {
    await Promise.all([first, second].map(page => page.goto('/plot/' + pairKey)));
    await first.getByTestId('pick-builder-a-btn').press('Enter');
    await expect(first.getByTestId('book-step')).toBeVisible();
    await expect(second.getByTestId('pick-builder-a-btn')).toContainText('Here now', { timeout: 6000 });
    await second.getByRole('button', { name: 'Mint', exact: true }).tap();
    await expect(first.getByText('Mint live')).toBeVisible();
    await second.reload();
    await expect(second.getByText('Ruby live')).toBeVisible();
    await expect(second.getByTestId('book-step')).toHaveText('Step 1 of 115');
  } finally {
    await first.context().close();
    await second.context().close();
  }
});
