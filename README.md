# AUVRON Autonomy Lab

**Version:** 0.1.0  
**Stage:** Early research prototype  
**Type:** Browser-based, simulation-only autonomous mobility demonstrator

AUVRON Autonomy Lab is a lightweight 2D driving-simulation workspace for inspecting an early driving-decision loop. It demonstrates synthetic actor observations, lane selection, basic speed control, simulated safety responses, telemetry and JSON run-report export.

> **Safety and claim boundary:** This is not a real autonomous-driving system. Vehicles, pedestrians, observations and dynamics are synthetic. There is no physical vehicle connection, trained perception model, road testing or evidence of roadworthiness. Do not use this software to control a real vehicle or make real-world safety claims.

## Open the application

For local use on Windows, double-click `START_AUVRON.bat`. It starts the Python web server, waits for the server to respond, and then opens the application in your browser. Keep the AUVRON Local Server window open while using the app.

For any platform, from the repository root run:

```bash
python -m http.server 8000
```

On Windows, `py -3 -m http.server 8000` is also supported. Then open <http://127.0.0.1:8000>.

The application uses native browser ES modules. Serve it over HTTP rather than opening `index.html` directly with `file://`.

### Optional: publish with GitHub Pages

GitHub Pages must be enabled once in the repository settings by an account with repository administration permission:

1. Open **Settings → Pages** in this repository.
2. Under **Build and deployment**, select **Deploy from a branch**.
3. Select branch **main** and folder **/ (root)**, then save.
4. After GitHub Pages publishes the site, open the URL shown on that Settings page.

The project workflow validates tests and browser behaviour; it does not create or configure the GitHub Pages site.

## Requirements

- A modern desktop browser.
- Python 3 for the local web server.
- Node.js 18+ only for running the automated unit and simulation tests.

## Run the tests

From the repository root:

```bash
npm test
```

The suite contains eight tests: four lane-planner unit tests and four 30-second synthetic scenario regression tests.

The GitHub Actions workflow also launches the app in headless Chromium, verifies the logo and local assets, starts and pauses the simulation, changes scenarios and checks for uncaught JavaScript errors.

## Scenarios

- **Highway obstacle:** a slower synthetic vehicle appears in the ego lane; the planner looks for an available adjacent lane.
- **Urban crossing:** a synthetic pedestrian moves across the road; the planner responds with a simulated yield / stop action.
- **Road blocked:** three synthetic lane obstructions exercise the speed-reduction and stop response.
- **Dense traffic:** multiple synthetic vehicles exercise lane-occupancy comparison.

## Current system behaviour

1. The simulation updates actor positions in a fixed 2D scene.
2. A virtual observation function exposes actors inside a 65 m forward horizon.
3. A deterministic lane-selection function evaluates the nearest actor in each lane.
4. The controller animates ego lateral movement and speed changes.
5. The event stream records synthetic observations, planner decisions and collision events.
6. A JSON report exports the run summary and event history.

## Repository structure

```text
.
├── index.html
├── styles.css
├── main.js
├── simulation.js
├── planner.js
├── auvron-mark.svg
├── package.json
├── START_AUVRON.bat
├── planner.test.mjs
├── simulation.test.mjs
├── browser-smoke.mjs
├── DEMO_SCRIPT.md
├── TECHNICAL_SCOPE.md
├── YC_FACT_SHEET.md
└── LICENSE
```

## Known limitations

- The world is a 2D synthetic scene, not a physics-based vehicle simulator.
- Virtual observations read simulator actor state; this is not computer vision or sensor fusion.
- The planner is a lane-occupancy heuristic, not a production motion planner.
- The controller is a simplified kinematic animation, not a validated vehicle-dynamics model.
- Pedestrian motion and traffic actor generation are illustrative.
- There is no camera image pipeline, LiDAR point cloud, ROS 2 integration, CARLA integration, HD map, localization, V2X, hardware-in-the-loop or physical vehicle interface.
- Performance figures shown in the UI are local simulation telemetry, not real sensor or model benchmarks.

## Recommended next engineering gates

1. Add deterministic scenario seeds and repeatable runs.
2. Integrate a higher-fidelity simulator after confirming hardware requirements.
3. Add a separately evaluated camera-based perception model with a disclosed dataset, metrics and inference latency.
4. Replace lane heuristics with a tested trajectory planner and explicit constraints.
5. Establish scenario suites, failure analysis and validation criteria.
6. Recruit a co-founder or advisor with autonomous systems, robotics or vehicle engineering experience.

## Honest product description

"AUVRON is developing a simulation-first autonomous mobility software platform. Our current prototype is a lightweight 2D environment that demonstrates synthetic actor observations, lane-selection decisions, simple speed control and run telemetry. We are using it to establish a reproducible development and validation workflow before adding higher-fidelity simulation and separately evaluated perception models."

## License

See [LICENSE](./LICENSE) for the terms applying to this repository.
