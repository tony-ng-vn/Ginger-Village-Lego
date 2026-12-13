import { housePlans, type HousePlan } from './housePlans';

// Each finish has its own key so two tabs can finish different plans at once.
// Never store the invitation, room identifier or either builder's name here.
const key = (plan: HousePlan, version = 2) => 'ginger:finished:v' + version + ':' + plan.id;
const inMemory = new Set<HousePlan>();

export function recordFinish(plan: HousePlan) {
  try {
    localStorage.setItem(key(plan), '1');
  } catch {
    inMemory.add(plan);
  }
}

function saved(plan: HousePlan, version: number) {
  try {
    return localStorage.getItem(key(plan, version)) === '1';
  } catch {
    return false;
  }
}

function district(name: string, start: number, end: number, choices: number, story: string) {
  return { name, plans: housePlans.slice(start, end), choices, story };
}

export const districts = [
  district('Hearth Square', 0, 1, 1, 'Give the first rabbit a warm doorstep.'),
  district('Peppermint Point', 1, 2, 2, 'Light the way home for the little fox.'),
  district('Windmill Hill', 2, 4, 2, 'Build two homes beside the sails.'),
  district('Lantern Lane', 4, 6, 3, 'Follow the bees to the lantern market.'),
  district('Midnight Station', 6, 9, 3, 'Bring the night train to town.'),
  district('Chestnut Wharf', 9, 12, 4, 'Make a place for tea by the water.'),
  district('Carousel Court', 12, 16, 4, 'Gather the neighbors for a birthday.'),
  district('Moonrise Ridge', 16, 21, 4, 'Finish the last street under the moon.'),
];

export function districtFor(plan: HousePlan) {
  return districts.find(d => d.plans.includes(plan))!;
}

export function townStatus() {
  const legacy = new Set(housePlans.filter(p => saved(p, 1)));
  const built = new Set(housePlans.filter(p => legacy.has(p) || inMemory.has(p) || saved(p, 2)));
  const next = housePlans.find(p => !built.has(p));
  const district = next ? districtFor(next) : districts[districts.length - 1]!;
  const entries = housePlans.map((plan, i) => {
    const finished = built.has(plan);
    // A guest keeps the next plan they earned under the old one-house rule.
    const unlocked = i > 0 && legacy.has(housePlans[i - 1]!);
    return { plan, finished, open: finished || unlocked || district.plans.includes(plan) };
  });
  return { entries, next, district, finished: built.size, level: districts.indexOf(district) + 1,
    count: district.plans.filter(p => built.has(p)).length };
}

export function albumStatus() {
  return townStatus().entries;
}

// A railway stamp never advances the shared building book or records a room key.
const stamp = (i: number) => 'ginger:rail:v1:' + i;
export function deliveries() {
  return districts.map((_, i) => {
    try { return localStorage.getItem(stamp(i)) === '1'; } catch { return false; }
  });
}

export function recordDelivery(i: number) {
  try { localStorage.setItem(stamp(i), '1'); } catch { /* The open board keeps its stamps in memory. */ }
}
