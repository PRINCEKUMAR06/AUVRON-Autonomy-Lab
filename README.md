# Auvron

Auvron is an offline 3D driving prototype for a fictional battery-electric fastback. The application opens directly into an autonomous drive. All vehicle readings and road users are simulated.

## Live demo and source

- **Open the simulator website:** [AUVRON Autonomous Driving Simulator](https://princekumar06.github.io/AUVRON-Autonomy-Lab/Auvron.html)
- **View the HTML source:** [Auvron.html](https://github.com/PRINCEKUMAR06/AUVRON-Autonomy-Lab/blob/main/Auvron.html)
- **Original drive demonstration video (MP4):** [Auvron-drive.mp4](https://raw.githubusercontent.com/PRINCEKUMAR06/AUVRON-Autonomy-Lab/main/Auvron-drive.mp4)

The video link uses the original MP4 filename and will work once `Auvron-drive.mp4` is present in the repository root. Keep the original file; do not replace it with a lower-quality compressed copy.

## Open the simulator

Open **Auvron.html** in a recent version of Chrome or Edge with WebGL 2 and hardware acceleration enabled. The file includes the renderer, assets, audio, and simulation. No internet connection, server, or account is required.

To rebuild the HTML from this folder, run `node build.cjs` with Node.js 20 or later. The build only uses Node's standard library. It writes **Auvron.html** in this folder.

## Try a drive

1. Click the speaker or press **M**. The sound responds to wheel speed, torque demand, regeneration, and weather. Browsers require a user gesture for sound.
2. In Coastal cruise, watch the first crosswalk. The car should brake, wait for the person to clear its lane, then accelerate. A work zone follows on this run.
3. Click the small map and choose a destination. The car drives clockwise, stops at the selected marker, and holds. Click **Continue drive** to return to the continuous loop. If the selected marker is too close for braking, navigation uses its next occurrence.
4. Open **Events** to place a hazard ahead. A clear stretch of road may be required. Try a stalled vehicle, cargo, a cyclist, a person crossing, or a red signal.
5. Use **Live data** to inspect vehicle motion and battery data, track nearby objects, or review the trip. Choose **Perception** and then **CSV** for the object log. The other tabs export vehicle samples. Export before switching scenarios or restarting.
6. Choose **LiDAR** from the camera menu for a synthetic ranging view, or drag the scene to orbit the car. A mouse wheel adjusts zoom.
7. The settings menu adjusts target speed, traffic, time scale, sound level, object labels, planned path, and render resolution. If motion is slow, lower the resolution.

## Scenarios and inputs

Eight built-in scenarios cover a coastal drive, pedestrian crossing, lane closure, sudden braking, red light, rain, night, and fog. The conditions menu also supports sunset.

Choose **Build a scenario** in the scenario menu to start on one of four roads and set weather, traffic, and speed. Add up to twelve events at 0–900 seconds. Events are sorted by simulation time. They wait up to 16 seconds for available space, and the trip log identifies skipped requests. A blank timeline leaves ordinary traffic and signals active. Changing presets clears the current log. Save your setup as JSON to reuse it. The examples folder contains five tested setups.

| Control | Action |
| --- | --- |
| P | Switch between automatic and manual control |
| W / S or up / down | Accelerate or brake and take manual control |
| A / D or left / right | Steer and take manual control |
| E | Apply or release emergency stop |
| Space | Pause or resume |
| R | Restart the scenario |
| M | Enable sound or mute |
| C | Cycle chase, orbit, hood, overhead, front, and LiDAR |
| L | Toggle labels and path |
| T | Open or close live data |
| F / H | Toggle fullscreen or hide the controls |
| ? / Esc | Show help or dismiss a menu |

Touch controls appear in manual mode. Lane-edge assistance and automatic braking remain active. Manual takeover cancels destination navigation. A contact stops the run and offers a CSV export and restart.

## Model and limits

- The closed test circuit has a 1.57 km centerline, two lanes per direction, six signals, and four destination markers. The car follows the two clockwise lanes. The opposite carriageway is background traffic. The simulation does not support arbitrary maps, reverse driving, free off-road travel, or every possible traffic situation.
- Physics uses a fixed 60 Hz step. A kinematic bicycle model follows a path in road coordinates. The planner considers curve speed, adjacent lane gaps, estimated stopping distance, crossing pedestrians, traffic signals, and lead speeds. The simulation clock can slow down under heavy rendering load.
- Vehicle assumptions include 2,025 kg, a 2.91 m wheelbase, an 82 kWh pack, and a 9.24 reduction ratio. Estimated power accounts for traction, aerodynamic drag, rolling resistance, drivetrain efficiency, accessories, and limited regenerative recovery. Negative pack power means net charging. Pack voltage, thermal behavior, and estimated driving range use simplified relationships.
- The driver uses scene positions, object classes and motion within a range that varies with weather. It has no camera recognition, learned perception model or connection to physical hardware. A separate 10 Hz planar scan casts 1,080 horizontal rays against traffic and obstacle footprints. Each ray keeps the nearest intersection. The display extends the hits vertically for readability. Track boxes can remain visible through occlusion. Roads and grid markings provide context.
- The simulated sound combines a generated road and motor layer with speed-dependent shaft and electrical harmonics, air, and tire noise. The GLB file is a static exterior model with wheel pivots. The HTML runs the driving logic, lights, audio, and animations.
- This prototype is for simulation and visualization only. The checks below describe a limited synthetic test set. They do not establish performance on public roads.

## Logs and automated checks

The vehicle CSV contains 28 fields at 5 Hz. Distances are in metres, speed in km/h, acceleration in m/s², steering in degrees, power in kW, energy in kWh, voltage in V, and temperature in °C. The track CSV uses 12 fields per tracked object and sample, including range, bearing, speed, closing rate, in-path time to contact, ray hits, and an alert flag. A blank time-to-contact field means no closing estimate was available. The log retains up to an hour in memory and trims older entries in blocks.

Run `node test-model.mjs 600 validation.json` for the eight 10-minute simulated runs, four navigation stops, manual controls, brake hold, regeneration, and pause checks. Run `node stress.mjs 36 160 0` for the 36 deterministic custom cases. The included results in **tests/** were captured with these settings.

The 44 autonomous runs totaled approximately 70.9 km of simulated travel, with no recorded ego-vehicle contacts or red-light violations. Of 308 scheduled event requests in the custom runs, 26 were skipped by the event placement checks. The record for each run includes its settings, event sequence, and results.

## Source guide

| File | Role |
| --- | --- |
| src/sim.mjs | Road model, traffic, ranging, planner, dynamics and logging |
| src/world.mjs | Coastal city, vegetation, sky, weather and signals |
| src/vehicle.mjs | Car body, wheels and articulated road users |
| src/geometry.mjs | Mesh construction, materials and batching |
| src/render.mjs and src/scan.mjs | Cameras, tracking boxes, planned path and scan view |
| src/app.mjs and src/lab.mjs | Interaction, scenario editor and simulation clock |
| src/data.mjs | Route map, radar and telemetry panels |
| src/sound.mjs | Web Audio drive synthesis and sample loop |
| src/ui.html and CSS | Layout and responsive controls |

Three.js, Lucide, Inter, and Space Grotesk license notices are in **vendor/licenses.txt** and embedded in the built HTML. The processed road layer in **assets/road.pcm** is signed 16-bit little-endian mono audio at 24 kHz generated with Sound.
