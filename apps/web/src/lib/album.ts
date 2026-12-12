import { housePlans, type HousePlan } from './housePlans';

// Each finish has its own key so two tabs can finish different plans at once.
// Never store the invitation, room identifier or either builder's name here.
const key = (plan: HousePlan) => 'ginger:finished:v1:' + plan.id;
const inMemory = new Set<HousePlan>();

export function recordFinish(plan: HousePlan) {
  try {
    localStorage.setItem(key(plan), '1');
  } catch {
    inMemory.add(plan);
  }
}

function complete(plan: HousePlan) {
  if (inMemory.has(plan)) return true;
  try {
    return localStorage.getItem(key(plan)) === '1';
  } catch {
    return false;
  }
}

export function nextPlan(plan: HousePlan) {
  return housePlans[housePlans.indexOf(plan) + 1];
}

export function albumStatus() {
  const done = housePlans.map(complete);
  return housePlans.map((plan, i) => ({
    plan, finished: done[i]!, open: i === 0 || done[i]! || done[i - 1]!,
  }));
}
