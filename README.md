# AUVRON Autonomy Lab

**Version:** 0.1.0  
**Stage:** Early research prototype  
**Type:** Browser-based, simulation-only autonomous mobility demonstrator

AUVRON Autonomy Lab is a lightweight 2D driving-simulation workspace intended to make an early autonomy decision loop observable. It demonstrates synthetic actor observations, lane selection, basic speed control, simulated safety responses, telemetry and run-report export.

> **Safety and claim boundary:** This is not a real autonomous-driving system. Vehicles, pedestrians, sensor observations and dynamics are synthetic. There is no physical vehicle connection, no validated perception model, no road testing, and no evidence of roadworthiness. Do not use this software to control a real vehicle or make safety claims.

## Run locally

Requirements: a modern desktop browser and Python 3.10+ (for the local static server). No npm install or external runtime dependency is required.

```bash
cd auvron-autonomy-lab
python -m http.server 8000
```

Open <http://localhost:8000>.

On Windows, double-click `START_AUVRON.bat`. Alternatively, `npm run serve` works when Node.js and Python are installed. ES modules generally require HTTP serving rather than opening `index.html` directly with `file://`.

## Scenarios

- **Highway obstacle:** a slower vehicle appears in the ego lane; the planner looks for an available adjacent lane.
- **Urban crossing:** a synthetic pedestrian moves across the road; the planner observes its lane occupancy.
- **Road blocked:** three lane obstructions test the speed-reduction and stop response.
- **Dense traffic:** multiple synthetic vehicles exercise lane-occupancy comparison.

## Current system behaviour

1. The simulation updates actor positions in a fixed 2D scene.
2. A virtual observation function exposes actors inside a 65 m forward horizon.
3. A deterministic lane-selection function evaluates the nearest actor in each lane.
4. The controller smooths ego lateral movement and speed changes.
5. The event stream records detections, planner decisions and collision events.
6. A JSON report exports the run summary and event history.

## Architecture

```text
index.html
  ├── src/main.js          UI, canvas renderer, telemetry and event log
  ├── src/simulation.js    Synthetic world, actor motion, controller and run report
  ├── src/planner.js       Deterministic lane-selection policy
  ├── src/styles.css       Responsive dark interface
  ├── tests/planner.test.mjs
  └── assets/auvron-mark.svg
```

## Tests

Planner and scenario regression tests use Node's built-in test runner:

```bash
npm test
```

Eight tests cover planner decisions and 30-second scenario runs. No third-party test package is required.

## Known limitations

- The world is a 2D synthetic scene, not a physics-based vehicle simulator.
- Virtual observations read the simulator's actor state; this is not computer vision or sensor fusion.
- The planner is a simple lane-occupancy heuristic, not a production motion planner.
- The controller is a simplified kinematic animation, not a validated vehicle-dynamics model.
- Pedestrian motion and traffic actor generation are illustrative.
- There is no camera image pipeline, LiDAR point cloud, ROS 2 integration, CARLA integration, HD map, localization, V2X, hardware-in-the-loop, or physical vehicle interface.
- Performance figures shown in the UI are local simulation telemetry, not real sensor or model benchmarks.

## Recommended next engineering gates

1. **Reproducibility:** deterministic scenario seeds, repeatable runs and automated regression tests.
2. **Simulation fidelity:** integrate a recognised simulator such as CARLA after confirming hardware requirements; keep the browser UI as an observability layer.
3. **Perception:** add a separately evaluated camera-based model with a disclosed dataset, metrics and inference latency.
4. **Planning:** replace lane heuristics with a tested trajectory planner and explicit safety constraints.
5. **Validation:** create scenario suites, collision and near-miss definitions, baseline comparisons and failure analysis.
6. **Team:** recruit a co-founder or advisor with autonomous systems, robotics or vehicle engineering experience.

## Honest YC description

"AUVRON is developing a simulation-first autonomous mobility software platform. Our current prototype is a lightweight 2D environment that demonstrates synthetic actor observations, lane-selection decisions, simple speed control and run telemetry. We are using it to establish a reproducible development and validation workflow before adding higher-fidelity simulation and separately evaluated perception models."

## License

Copyright (c) 2026 AUVRON. All rights reserved unless a separate open-source license is added by the founder. Review third-party assets, datasets and dependencies before public release.
