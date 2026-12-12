/**
 * AUVRON lane-selection logic for the 2D synthetic environment.
 * Inputs are simulator observations, not real-world sensor measurements.
 */
export function chooseLane({ currentLane, actors, laneCount = 3, sensorRangeM = 65 }) {
  const relevant = actors.filter(a => a.distanceM >= 0 && a.distanceM <= sensorRangeM);
  const occupancy = Array.from({ length: laneCount }, (_, lane) => {
    const inLane = relevant.filter(a => a.lane === lane);
    const nearest = inLane.reduce((best, a) => !best || a.distanceM < best.distanceM ? a : best, null);
    return { lane, actors: inLane, nearestDistanceM: nearest?.distanceM ?? Infinity };
  });

  const crossingPedestrian = relevant.filter(a => a.kind === 'PEDESTRIAN' && a.distanceM < 48);
  if (crossingPedestrian.length) {
    const pedestrian = crossingPedestrian.reduce((best, a) => !best || a.distanceM < best.distanceM ? a : best, null);
    return {
      targetLane: currentLane,
      action: 'SAFE STOP',
      reason: `Crossing pedestrian detected ${pedestrian.distanceM.toFixed(1)} m ahead. Yielding until the crossing area is clear.`,
      safety: 'STOPPING',
      nearestDistanceM: pedestrian.distanceM,
      occupancy
    };
  }

  const current = occupancy[currentLane];
  const currentThreat = current.nearestDistanceM < 42;
  if (!currentThreat) {
    return {
      targetLane: currentLane,
      action: 'CRUISE',
      reason: 'Current lane is clear inside the planner safety horizon.',
      safety: 'NOMINAL',
      nearestDistanceM: current.nearestDistanceM,
      occupancy
    };
  }

  const candidates = occupancy
    .filter(item => item.lane !== currentLane)
    .map(item => ({
      ...item,
      safe: item.nearestDistanceM > 34,
      score: item.nearestDistanceM - Math.abs(item.lane - currentLane) * 2
    }))
    .filter(item => item.safe)
    .sort((a, b) => b.score - a.score);

  if (candidates.length) {
    const best = candidates[0];
    return {
      targetLane: best.lane,
      action: 'LANE CHANGE',
      reason: `Hazard detected ${current.nearestDistanceM.toFixed(1)} m ahead. Lane ${best.lane + 1} has the largest available gap.`,
      safety: 'MANEUVER',
      nearestDistanceM: current.nearestDistanceM,
      occupancy
    };
  }

  const closest = current.nearestDistanceM;
  return {
    targetLane: currentLane,
    action: closest < 28 ? 'SAFE STOP' : 'REDUCE SPEED',
    reason: 'Adjacent lanes are occupied inside the safety horizon. Holding lane and reducing speed.',
    safety: closest < 28 ? 'STOPPING' : 'CAUTION',
    nearestDistanceM: closest,
    occupancy
  };
}

export function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}
