import { chooseLane, clamp } from './planner.js';

export const CONFIG = {
  width: 960,
  height: 560,
  roadLeft: 215,
  roadRight: 745,
  laneCenters: [303, 480, 657],
  egoY: 438,
  egoWidth: 50,
  egoHeight: 86,
  sensorRangePx: 260,
  sensorRangeM: 65,
  pxPerMeter: 4,
  targetSpeedKph: 54,
  routeLengthM: 1500
};

const scenarioDefinitions = {
  highway: {
    title: 'Highway obstacle',
    description: 'Detect a slower vehicle ahead and make a safe lane change when an adjacent lane is available.',
    actors: [
      { id: 'V-014', kind: 'VEHICLE', lane: 1, y: 208, speed: 0.48, color: '#d58c55' },
      { id: 'V-021', kind: 'VEHICLE', lane: 2, y: 92, speed: 0.82, color: '#6d9ebd' }
    ]
  },
  urban: {
    title: 'Urban crossing',
    description: 'Identify a crossing pedestrian and yield when the predicted crossing path enters the ego lane.',
    actors: [
      { id: 'P-003', kind: 'PEDESTRIAN', lane: 1, y: 185, speed: 0.18, color: '#e7b35b', crossing: true },
      { id: 'V-008', kind: 'VEHICLE', lane: 0, y: 110, speed: 0.72, color: '#6d9ebd' }
    ]
  },
  blocked: {
    title: 'Road blocked',
    description: 'Detect a multi-lane obstruction, assess that no safe lane is available and execute a controlled stop.',
    actors: [
      { id: 'B-101', kind: 'BLOCKER', lane: 0, y: 226, speed: 0, color: '#bd6a65' },
      { id: 'B-102', kind: 'BLOCKER', lane: 1, y: 226, speed: 0, color: '#bd6a65' },
      { id: 'B-103', kind: 'BLOCKER', lane: 2, y: 226, speed: 0, color: '#bd6a65' }
    ]
  },
  dense: {
    title: 'Dense traffic',
    description: 'Evaluate lane availability in traffic with multiple moving actors and changing forward gaps.',
    actors: [
      { id: 'V-031', kind: 'VEHICLE', lane: 0, y: 170, speed: 0.6, color: '#6d9ebd' },
      { id: 'V-032', kind: 'VEHICLE', lane: 1, y: 255, speed: 0.9, color: '#d58c55' },
      { id: 'V-033', kind: 'VEHICLE', lane: 2, y: 120, speed: 0.72, color: '#8d83bd' },
      { id: 'V-034', kind: 'VEHICLE', lane: 0, y: 20, speed: 0.55, color: '#8d83bd' },
      { id: 'V-035', kind: 'VEHICLE', lane: 2, y: -65, speed: 0.78, color: '#6d9ebd' }
    ]
  }
};

function copyActors(scenario) {
  return scenarioDefinitions[scenario].actors.map(a => ({ ...a, initialY: a.y, phase: Math.random() * Math.PI * 2, xOffset: a.crossing ? -290 : 0, crossed: false }));
}

export class AutonomySimulation {
  constructor(scenario = 'highway') {
    this.reset(scenario);
  }

  reset(scenario = 'highway') {
    this.scenario = scenarioDefinitions[scenario] ? scenario : 'highway';
    this.actors = copyActors(this.scenario);
    this.running = false;
    this.elapsed = 0;
    this.distanceTravelledM = 0;
    this.egoX = CONFIG.laneCenters[1];
    this.currentLane = 1;
    this.targetLane = 1;
    this.speedKph = 0;
    this.targetSpeedKph = CONFIG.targetSpeedKph;
    this.collisionCount = 0;
    this.laneChanges = 0;
    this.safeStops = 0;
    this.hazardsSeen = new Set();
    this.events = [];
    this.speedHistory = [];
    this.lastPlannerTime = 0;
    this.lastPlannerResult = { action: 'WAITING', reason: 'Start a scenario to observe the planner\'s decisions.', safety: 'NOMINAL', nearestDistanceM: Infinity, targetLane: 1 };
    this.collisionIds = new Set();
    this.addEvent('INFO', `Scenario loaded: ${scenarioDefinitions[this.scenario].title}.`);
  }

  addEvent(level, message) {
    this.events.unshift({ level, message, time: this.elapsed });
    this.events = this.events.slice(0, 40);
  }

  getScenarioDescription() { return scenarioDefinitions[this.scenario].description; }
  getScenarioTitle() { return scenarioDefinitions[this.scenario].title; }

  observe() {
    const detected = this.actors
      .filter(a => !a.crossed && a.y < CONFIG.egoY + 10 && a.y > CONFIG.egoY - CONFIG.sensorRangePx)
      .map(a => ({
        ...a,
        distanceM: Math.max(0, (CONFIG.egoY - a.y) / CONFIG.pxPerMeter),
        lane: a.crossing ? this.actorLaneAt(a) : a.lane,
        confidence: a.kind === 'PEDESTRIAN' ? 0.91 : 0.96
      }))
      .filter(a => a.distanceM <= CONFIG.sensorRangeM)
      .sort((a, b) => a.distanceM - b.distanceM);
    return detected;
  }

  actorLaneAt(actor) {
    if (!actor.crossing) return actor.lane;
    const x = CONFIG.laneCenters[actor.lane] + (actor.xOffset || 0);
    return CONFIG.laneCenters.reduce((bestLane, center, lane) => Math.abs(center - x) < Math.abs(CONFIG.laneCenters[bestLane] - x) ? lane : bestLane, 0);
  }

  update(dt) {
    if (!this.running) return;
    dt = clamp(dt, 0, 0.05);
    this.elapsed += dt;
    const observations = this.observe();

    if (this.elapsed - this.lastPlannerTime >= 0.12) {
      const previous = this.lastPlannerResult;
      const result = chooseLane({ currentLane: this.currentLane, actors: observations, laneCount: 3, sensorRangeM: CONFIG.sensorRangeM });
      this.lastPlannerResult = { ...result, targetLane: result.targetLane };
      this.targetLane = result.targetLane;
      this.lastPlannerTime = this.elapsed;

      observations.forEach(a => {
        if (!this.hazardsSeen.has(a.id) && a.distanceM < 45) {
          this.hazardsSeen.add(a.id);
          this.addEvent('DETECT', `${a.kind} ${a.id} detected at ${a.distanceM.toFixed(1)} m.`);
        }
      });
      if (result.action !== previous.action || result.targetLane !== previous.targetLane) {
        this.addEvent(result.safety === 'CAUTION' || result.safety === 'STOPPING' ? 'WARN' : 'PLAN', `${result.action}: ${result.reason}`);
      }
      if (result.action === 'SAFE STOP' && previous.action !== 'SAFE STOP') this.safeStops += 1;
    }

    const desiredSpeed = this.lastPlannerResult.action === 'SAFE STOP'
      ? 0
      : this.lastPlannerResult.action === 'REDUCE SPEED' ? 18
      : this.lastPlannerResult.action === 'LANE CHANGE' ? 42
      : CONFIG.targetSpeedKph;
    this.targetSpeedKph = desiredSpeed;
    const accelRate = desiredSpeed < this.speedKph ? 42 : 16;
    this.speedKph += clamp(desiredSpeed - this.speedKph, -accelRate * dt, accelRate * dt);

    const targetX = CONFIG.laneCenters[this.targetLane];
    const previousX = this.egoX;
    this.egoX += (targetX - this.egoX) * Math.min(1, dt * 1.65);
    if (Math.abs(targetX - previousX) > 1 && Math.abs(targetX - this.egoX) < 4 && this.currentLane !== this.targetLane) {
      this.currentLane = this.targetLane;
      this.laneChanges += 1;
      this.addEvent('PLAN', `Lane change completed. Ego vehicle now in lane ${this.currentLane + 1}.`);
    }

    const egoSpeedMps = this.speedKph / 3.6;
    this.distanceTravelledM += egoSpeedMps * dt;
    this.actors.forEach(actor => {
      if (actor.crossed) return;
      const egoSpeedMps = this.speedKph / 3.6;
      if (actor.crossing) {
        actor.xOffset = -290 + Math.min(620, this.elapsed * 130);
        if (CONFIG.laneCenters[actor.lane] + actor.xOffset > CONFIG.roadRight + 35) actor.crossed = true;
      }
      const actorSpeedMps = actor.crossing ? 0 : actor.speed * (CONFIG.targetSpeedKph / 3.6);
      const relativeRate = (egoSpeedMps - actorSpeedMps) * CONFIG.pxPerMeter;
      actor.y += relativeRate * dt;
      if (!actor.crossing && actor.y > CONFIG.height + 100) {
        actor.y = -80 - Math.random() * 100;
        actor.id = `${actor.kind === 'PEDESTRIAN' ? 'P' : 'V'}-${Math.floor(100 + Math.random() * 899)}`;
        actor.lane = Math.floor(Math.random() * 3);
        actor.initialY = actor.y;
      }
    });

    this.detectCollisions();
    if (Math.floor(this.elapsed * 4) !== Math.floor((this.elapsed - dt) * 4)) {
      this.speedHistory.push({ t: this.elapsed, speed: this.speedKph });
      if (this.speedHistory.length > 80) this.speedHistory.shift();
    }
  }

  detectCollisions() {
    for (const actor of this.actors) {
      if (actor.crossed) continue;
      const ax = CONFIG.laneCenters[actor.lane] + (actor.xOffset || 0);
      const sameCorridor = Math.abs(ax - this.egoX) < 48;
      const closeLongitudinally = Math.abs(CONFIG.egoY - actor.y) < 47;
      if (sameCorridor && closeLongitudinally && !this.collisionIds.has(actor.id)) {
        this.collisionIds.add(actor.id);
        this.collisionCount += 1;
        this.speedKph = 0;
        this.targetSpeedKph = 0;
        this.addEvent('ERROR', `Collision event with ${actor.id}. Run requires review.`);
      }
    }
  }

  getMetrics() {
    const observations = this.observe();
    const currentLaneActors = observations.filter(a => a.lane === this.currentLane);
    const nearest = currentLaneActors[0] || null;
    const confidence = observations.length ? observations.reduce((s, a) => s + a.confidence, 0) / observations.length : 0;
    return {
      observations,
      nearest,
      distanceM: nearest ? nearest.distanceM : null,
      confidence,
      progress: clamp((this.distanceTravelledM / CONFIG.routeLengthM) * 100, 0, 100),
      trackedCount: observations.length,
      safety: this.lastPlannerResult.safety
    };
  }

  buildReport() {
    const metrics = this.getMetrics();
    return {
      product: 'AUVRON Autonomy Lab',
      version: '0.1.0',
      reportType: 'simulation-run',
      disclaimer: 'Synthetic browser simulation only. Not validated for physical vehicle use.',
      scenario: this.scenario,
      scenarioTitle: this.getScenarioTitle(),
      generatedAt: new Date().toISOString(),
      durationSeconds: Number(this.elapsed.toFixed(2)),
      distanceTravelledMeters: Number(this.distanceTravelledM.toFixed(2)),
      finalSpeedKph: Number(this.speedKph.toFixed(2)),
      collisions: this.collisionCount,
      laneChanges: this.laneChanges,
      safeStops: this.safeStops,
      uniqueHazardsSeen: this.hazardsSeen.size,
      routeProgressPercent: Number(metrics.progress.toFixed(2)),
      finalPlannerDecision: this.lastPlannerResult,
      events: [...this.events].reverse()
    };
  }
}
