import { expect, type APIRequestContext } from '@playwright/test';

// The pair journey still plays every page. These tests begin after the lights come on.
export async function finishedHouse(request: APIRequestContext) {
  const response = await request.post('/api/e2e/finished');
  expect(response.status()).toBe(201);
  const { pairKey } = await response.json();
  return '/plot/' + pairKey;
}
