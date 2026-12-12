import test from 'node:test';
import assert from 'node:assert/strict';
import { chooseLane } from '../src/planner.js';

test('keeps current lane when the forward corridor is clear', () => {
  const result = chooseLane({ currentLane: 1, actors: [{ id: 'V1', lane: 0, distanceM: 20 }], laneCount: 3 });
  assert.equal(result.targetLane, 1);
  assert.equal(result.action, 'CRUISE');
});

test('selects an unoccupied adjacent lane when current lane is threatened', () => {
  const result = chooseLane({ currentLane: 1, actors: [{ id: 'V1', lane: 1, distanceM: 28 }], laneCount: 3 });
  assert.notEqual(result.targetLane, 1);
  assert.equal(result.action, 'LANE CHANGE');
});

test('reduces speed when no adjacent lane is clear', () => {
  const result = chooseLane({ currentLane: 1, actors: [
    { id: 'V1', lane: 0, distanceM: 20 },
    { id: 'V2', lane: 1, distanceM: 34 },
    { id: 'V3', lane: 2, distanceM: 19 }
  ], laneCount: 3 });
  assert.equal(result.targetLane, 1);
  assert.equal(result.action, 'REDUCE SPEED');
});

test('requests a safe stop when the current lane is critically blocked and adjacent lanes are occupied', () => {
  const result = chooseLane({ currentLane: 1, actors: [
    { id: 'V1', lane: 0, distanceM: 15 },
    { id: 'V2', lane: 1, distanceM: 8 },
    { id: 'V3', lane: 2, distanceM: 12 }
  ], laneCount: 3 });
  assert.equal(result.action, 'SAFE STOP');
  assert.equal(result.safety, 'STOPPING');
});
