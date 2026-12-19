"""AUVRON Autonomy Lab — cloud-hosted pedestrian perception API."""
from __future__ import annotations

import shutil
import tempfile
import threading
import time
import uuid
from pathlib import Path

import cv2
from fastapi import BackgroundTasks, FastAPI, File, HTTPException, UploadFile
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from .pipeline import MAX_VIDEO_SECONDS, process_video
from .yolox_detector import MODEL_NAME, YOLOXDetector

ROOT = Path(__file__).resolve().parents[2]
WORK_DIR = Path(tempfile.gettempdir()) / "auvron-autonomy-lab"
MAX_UPLOAD_BYTES = 25 * 1024 * 1024
ALLOWED_SUFFIXES = {".mp4", ".mov", ".mkv", ".avi", ".webm"}
JOBS: dict[str, dict] = {}
JOBS_LOCK = threading.Lock()
_DETECTOR = None
_DETECTOR_LOCK = threading.Lock()

app = FastAPI(
    title="AUVRON Pedestrian Perception API",
    version="0.2.0",
    description="YOLOX-Nano COCO-person detection and short-clip tracking demo.",
)


def get_detector():
    global _DETECTOR
    if _DETECTOR is None:
        with _DETECTOR_LOCK:
            if _DETECTOR is None:
                _DETECTOR = YOLOXDetector()
    return _DETECTOR


def _public_job(job: dict) -> dict:
    return {
        key: job.get(key)
        for key in ("job_id", "status", "progress", "created_at", "error", "summary")
    }


def _active_jobs() -> int:
    with JOBS_LOCK:
        return sum(1 for job in JOBS.values() if job["status"] in {"queued", "processing"})


def _validate_video(path: Path) -> tuple[float, int, int]:
    capture = cv2.VideoCapture(str(path))
    try:
        if not capture.isOpened():
            raise ValueError("The uploaded file could not be decoded as a video.")
        fps = float(capture.get(cv2.CAP_PROP_FPS) or 0)
        frame_count = int(capture.get(cv2.CAP_PROP_FRAME_COUNT) or 0)
        width = int(capture.get(cv2.CAP_PROP_FRAME_WIDTH) or 0)
        height = int(capture.get(cv2.CAP_PROP_FRAME_HEIGHT) or 0)
        if fps <= 0 or fps > 240 or frame_count <= 0 or width <= 0 or height <= 0:
            raise ValueError("The uploaded video has invalid or unsupported metadata.")
        duration = frame_count / fps
        if duration > MAX_VIDEO_SECONDS:
            raise ValueError(
                "Please upload a clip no longer than " + str(MAX_VIDEO_SECONDS) + " seconds."
            )
        return duration, width, height
    finally:
        capture.release()


def _run_job(job_id: str, input_path: Path, output_path: Path):
    with JOBS_LOCK:
        job = JOBS.get(job_id)
        if not job:
            input_path.unlink(missing_ok=True)
            return
        job["status"] = "processing"
        job["progress"] = 1
    try:
        detector = get_detector()

        def update_progress(value: int):
            with JOBS_LOCK:
                if job_id in JOBS:
                    JOBS[job_id]["progress"] = value

        result = process_video(input_path, output_path, detector, update_progress)
        summary = {key: value for key, value in result.items() if key != "detections_by_frame"}
        with JOBS_LOCK:
            JOBS[job_id].update(
                status="completed",
                progress=100,
                summary=summary,
                detections_by_frame=result["detections_by_frame"],
                video_path=str(output_path),
            )
    except Exception as exc:
        with JOBS_LOCK:
            if job_id in JOBS:
                JOBS[job_id].update(status="failed", progress=100, error=str(exc)[:500])
        output_path.unlink(missing_ok=True)
    finally:
        input_path.unlink(missing_ok=True)


@app.get("/perception")
def perception_page():
    return FileResponse(ROOT / "perception.html")


@app.get("/health")
def health():
    return {"status": "ok", "service": "auvron-pedestrian-perception", "version": "0.2.0"}


@app.get("/api/model/status")
def model_status():
    return {
        "model": MODEL_NAME,
        "model_loaded": _DETECTOR is not None,
        "inference": "cloud CPU via ONNX Runtime",
        "class": "COCO person (class 0)",
        "model_size_mb": 3.66,
        "license": "Apache-2.0; see THIRD_PARTY_NOTICES.md",
    }


@app.post("/api/model/warmup")
def model_warmup():
    try:
        detector = get_detector()
        return {
            "status": "ready",
            "model": MODEL_NAME,
            "runtime": "ONNX Runtime / CPUExecutionProvider",
            "input_name": detector.input_name,
            "input_size": list(detector.input_size),
        }
    except Exception as exc:
        raise HTTPException(status_code=503, detail="Model initialization failed: " + str(exc)) from exc


@app.post("/api/jobs")
async def create_job(background_tasks: BackgroundTasks, file: UploadFile = File(...)):
    suffix = Path(file.filename or "").suffix.lower()
    if suffix not in ALLOWED_SUFFIXES:
        raise HTTPException(
            status_code=400,
            detail="Upload an MP4, MOV, MKV, AVI or WEBM video.",
        )
    contents = await file.read(MAX_UPLOAD_BYTES + 1)
    if not contents:
        raise HTTPException(status_code=400, detail="The uploaded file is empty.")
    if len(contents) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=413, detail="Maximum video upload size is 25 MB.")
    if _active_jobs() >= 1:
        raise HTTPException(
            status_code=429,
            detail="The demo is processing another clip. Try again shortly.",
        )

    job_id = uuid.uuid4().hex
    job_dir = WORK_DIR / job_id
    job_dir.mkdir(parents=True, exist_ok=True)
    input_path = job_dir / ("input" + suffix)
    output_path = job_dir / "annotated.mp4"
    input_path.write_bytes(contents)

    try:
        duration, width, height = _validate_video(input_path)
        if width * height > 3840 * 2160:
            raise ValueError("Video resolution must not exceed 4K.")
    except ValueError as exc:
        shutil.rmtree(job_dir, ignore_errors=True)
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    with JOBS_LOCK:
        # Recheck under the same lock used for job-state transitions so two
        # simultaneous uploads cannot both reserve the single demo worker.
        if any(job["status"] in {"queued", "processing"} for job in JOBS.values()):
            shutil.rmtree(job_dir, ignore_errors=True)
            raise HTTPException(
                status_code=429,
                detail="The demo is processing another clip. Try again shortly.",
            )
        JOBS[job_id] = {
            "job_id": job_id,
            "status": "queued",
            "progress": 0,
            "created_at": time.time(),
            "error": None,
            "summary": None,
        }
    background_tasks.add_task(_run_job, job_id, input_path, output_path)
    return {
        "job_id": job_id,
        "status": "queued",
        "video_duration_seconds": round(duration, 2),
        "message": "Video accepted. Cloud YOLOX inference is queued.",
    }


@app.get("/api/jobs/{job_id}")
def job_status(job_id: str):
    with JOBS_LOCK:
        job = JOBS.get(job_id)
        if not job:
            raise HTTPException(
                status_code=404,
                detail="Job not found or expired after a service restart.",
            )
        return _public_job(job)


@app.get("/api/jobs/{job_id}/results")
def job_results(job_id: str):
    with JOBS_LOCK:
        job = JOBS.get(job_id)
        if not job:
            raise HTTPException(status_code=404, detail="Job not found.")
        if job["status"] != "completed":
            raise HTTPException(status_code=409, detail="Results are not ready.")
        return {
            "job_id": job_id,
            "summary": job["summary"],
            "detections_by_frame": job["detections_by_frame"],
            "annotated_video_url": "/api/jobs/" + job_id + "/video",
        }


@app.get("/api/jobs/{job_id}/video")
def job_video(job_id: str):
    with JOBS_LOCK:
        job = JOBS.get(job_id)
        video_path = Path(job["video_path"]) if job and job.get("video_path") else None
    if not video_path or not video_path.is_file():
        raise HTTPException(status_code=404, detail="Annotated video is unavailable.")
    return FileResponse(
        video_path,
        media_type="video/mp4",
        filename="auvron-pedestrian-detection.mp4",
    )


app.mount("/", StaticFiles(directory=str(ROOT), html=True), name="static")
