import { expect, it } from 'vitest';
import { districts } from '../lib/album';
import { stations, journey, connections, route, nextTurn, railPose } from '../lib/railway';

it('connects every neighborhood by real rails, starting with one turn and ending with a winding trip', () => {
  expect(stations).toHaveLength(districts.length);
  for (const [index, stop] of stations.entries()) {
    const turns = stop.tiles.map(t => t.turn);
    expect(route(stop, turns).arrived).toBe(false);
    const solve = () => {
      const id = nextTurn(stop, turns);
      expect(id).toBeDefined();
      turns[id!] = turns[id!]! + 1;
    };
    solve();
    if (!index) expect(route(stop, turns).arrived).toBe(true);
    // A child can spin every tile the wrong way and still recover with hints.
    for (const tile of stop.tiles) turns[tile.id] = tile.turn + tile.id * 7;
    for (let i = 0; i < turns.length * 3 && !route(stop, turns).arrived; i++) solve();
    const trip = route(stop, turns);
    expect(trip.arrived).toBe(true);
    expect(nextTurn(stop, turns)).toBeUndefined();
    expect(new Set(trip.visited).size).toBe(trip.visited.length);
    const path = journey(stop, trip.visited);
    expect(railPose(path, -1)).toMatchObject({ x: -1, z: stop.start });
    expect(railPose(path, Infinity)).toMatchObject({ x: 5, z: stop.end });
    let last = railPose(path, 0);
    for (let d = .01; d < path.length; d += .01) {
      const at = railPose(path, d);
      const gap = Math.hypot(at.x - last.x, at.z - last.z);
      if (Math.abs(gap - .01) > .0001 || Math.cos(at.yaw - last.yaw) < .9997)
        throw Error('Jump on route ' + index + ' at ' + d);
      last = at;
    }
  }
});

it('stops at a gap even when the rest of the track is connected', () => {
  const stop = stations[0]!;
  const turns = stop.tiles.map(t => t.answer);
  const first = stop.tiles.find(t => t.x === 0 && t.z === stop.start)!;
  turns[first.id] = first.answer + 1;
  expect(connections(first, turns[first.id]!)).not.toContain(3);
  expect(route(stop, turns).visited).toEqual([]);
  expect(nextTurn(stop, turns)).toBe(first.id);
});
