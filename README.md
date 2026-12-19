# AUVRON Autonomy Lab

**Live pedestrian-perception prototype:** [Open the AUVRON YOLOX-Nano cloud demo](https://auvron-autonomy-perception.onrender.com/perception)  
**Cloud service health:** [GET /health](https://auvron-autonomy-perception.onrender.com/health)  
**Source code:** [GitHub repository](https://github.com/PRINCEKUMAR06/AUVRON-Autonomy-Lab)


**Version:** 0.2.0  
**Stage:** Early research prototype  
**Focus:** Simulation observability and cloud-hosted pedestrian perception

AUVRON Autonomy Lab contains two deliberately separate demonstrators:

1. **Driving simulation (`/`)** — a browser-based 2D synthetic environment for inspecting scripted actors, lane-selection heuristics, simulated speed responses, event telemetry and JSON run reports.
2. **Pedestrian perception (`/perception`)** — a cloud API and browser interface that run a pretrained YOLOX-Nano ONNX object detector on short uploaded videos, associate person detections across sampled frames with a lightweight IoU tracker, and return an annotated MP4 plus frame-level JSON.

The perception model is a general COCO-pretrained checkpoint. It is not AUVRON-trained, not fine-tuned for Indian traffic, and not a validated ADAS or autonomous-driving stack.

> **Safety and claim boundary:** This is a research demonstrator, not a real autonomous-driving system. It has no physical vehicle connection, no sensor-fusion stack, no validated motion planner, no distance or time-to-collision estimation, no roadworthiness evidence and no safety certification. Do not use it to control a vehicle or make real-world safety claims.

## Cloud demo

The cloud app is deployed as a Python web service. Open the public deployment URL provided by the Render service, then select **Pedestrian perception** from the landing page or navigate to `/perception`.

The perception page supports:
- MP4, MOV, MKV, AVI and WEBM input.
- Maximum upload size: 25 MB.
- Maximum source clip duration: 20 seconds.
- Maximum source resolution: 4K.
- YOLOX-Nano, ONNX Runtime CPU inference; COCO class 0 (`person`) only.
- Sampled-frame processing at approximately 6 inference frames per second, capped at 120 processed frames.
- Person bounding boxes, confidence values, temporary track IDs, frame timestamps and annotated MP4 output.
- Frame-by-frame JSON results and an inference timing summary.

The free cloud service is CPU-based and may cold-start after inactivity. The ONNX file is downloaded on first model initialisation and checked against a pinned SHA-256 digest. Job metadata and outputs are held in the service's temporary local filesystem and in-memory process state; they are not durable and may disappear after restart or redeploy. Only one clip is intended to process at a time. Do not upload confidential, sensitive or identifiable footage.

## Model and tracking

The demo uses [YOLOX-Nano](https://github.com/Megvii-BaseDetection/YOLOX) through an ONNX checkpoint listed in [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md). It applies letterbox preprocessing, person-class confidence filtering and non-maximum suppression. A simple greedy IoU tracker assigns temporary track IDs between adjacent sampled frames.

This tracker is not ByteTrack or DeepSORT. IDs may change after occlusion or missed detections, and they do not identify a person. Reported inference latency is measured by the running service and will vary with hardware, load, frame dimensions and cloud cold starts.

## Run locally

Requirements: Python 3.11 and Node.js 18+.

Start the web application:

```bash
python -m http.server 8000
```

Open <http://127.0.0.1:8000> for the simulation. The Python perception API needs its dependencies:

```bash
python -m pip install -r services/perception/requirements.txt
uvicorn services.perception.app:app --reload --port 8000
```

Use the API-backed service at <http://127.0.0.1:8000/perception>. Do not run the static server and API server on the same port simultaneously; when testing perception, use the Uvicorn command.

The first model warm-up downloads the ONNX checkpoint. The model file is cached under `services/perception/.cache/` unless `AUVRON_YOLOX_MODEL_PATH` is set.

## API endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/health` | Service health check |
| GET | `/api/model/status` | Model and runtime status |
| POST | `/api/model/warmup` | Download, verify and initialise model |
| POST | `/api/jobs` | Upload a video and queue inference |
| GET | `/api/jobs/{job_id}` | Processing status |
| GET | `/api/jobs/{job_id}/results` | Summary and frame-level detections |
| GET | `/api/jobs/{job_id}/video` | Annotated MP4 |

Example upload:

```bash
curl -X POST http://127.0.0.1:8000/api/jobs \
  -F "file=@driving-clip.mp4"
```

## Validation

Existing simulator checks:

```bash
npm test
```

Perception unit, API and video-pipeline tests:

```bash
python -m pip install -r services/perception/requirements.txt
python -m pytest -q tests/test_yolox_detector.py tests/test_tracker.py tests/test_perception_pipeline.py tests/test_perception_api.py
```

Real-model smoke test (downloads the pinned ONNX checkpoint and executes inference on a COCO image):

```bash
python -m services.perception.model_smoke
```

GitHub Actions runs the existing browser/simulation validation and a separate perception workflow. The perception workflow tests model preprocessing/decoding, tracking, the FastAPI upload checks, MP4 annotation and actual YOLOX ONNX inference. These are software smoke tests, not a dataset accuracy benchmark or safety validation.

## Repository structure

```text
.
├── index.html / styles.css / main.js
├── simulation.js / planner.js
├── perception.html / perception.css / perception.js
├── services/
│   └── perception/
│       ├── app.py
│       ├── yolox_detector.py
│       ├── tracker.py
│       ├── pipeline.py
│       └── model_smoke.py
├── tests/
├── .github/workflows/
├── render.yaml
├── THIRD_PARTY_NOTICES.md
└── LICENSE
```

## Known limitations and next engineering gates

- The 2D simulation uses synthetic actors and a deterministic lane-occupancy heuristic; its visual detections are not produced by YOLOX.
- The YOLOX module processes uploaded videos separately; it is not connected to the simulator's decision loop.
- The model is pretrained on COCO and has not been evaluated or fine-tuned for Indian road scenes.
- The tracker is a basic IoU association algorithm without motion prediction or appearance embeddings.
- Cloud CPU throughput is limited; the free service may sleep, and storage/state are ephemeral.
- No camera calibration, depth estimation, distance, TTC, collision probability, trajectory prediction, sensor fusion, ROS 2, CARLA, hardware-in-the-loop or physical vehicle interface is provided.
- No benchmark score should be claimed without a held-out labelled evaluation set and documented methodology.

Recommended next gates: build a permissioned Indian-road dataset evaluation; measure precision/recall/mAP and latency by scenario; test occlusion, night and adverse weather; persist jobs and artefacts; then evaluate stronger tracking and simulation integration.

## Licence

The repository application source uses the MIT licence in [LICENSE](./LICENSE). Third-party model terms are listed separately in [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md).
