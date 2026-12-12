import test from 'node:test';
import assert from 'node:assert/strict';
import { AutonomySimulation } from '../src/simulation.js';

function runScenario(name, seconds = 30) {
  const sim = new AutonomySimulation(name);
  sim.running = true;
  const steps = Math.round(seconds * 60);
  for (let i = 0; i < steps; i += 1) sim.update(1 / 60);
  return sim;
}

test('highway scenario changes lane without a simulated collision', () => {
  const sim = runScenario('highway');
  assert.ok(sim.laneChanges >= 1);
  assert.equal(sim.collisionCount, 0);
});

test('urban crossing scenario yields and avoids a simulated collision', () => {
  const sim = runScenario('urban');
  assert.ok(sim.safeStops >= 1);
  assert.equal(sim.collisionCount, 0);
});

test('blocked-road scenario performs a safe stop without a simulated collision', () => {
  const sim = runScenario('blocked');
  assert.ok(sim.safeStops >= 1);
  assert.equal(sim.collisionCount, 0);
});

test('dense-traffic scenario completes the test window without a simulated collision', () => {
  const sim = runScenario('dense');
  assert.equal(sim.collisionCount, 0);
});
