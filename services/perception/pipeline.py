"""Bounded video processing, YOLOX inference, tracking and H.264 rendering."""
from __future__ import annotations

import subprocess
import time
from pathlib import Path
from typing import Callable

import cv2
import imageio_ffmpeg

from .tracker import GreedyIoUTracker

MAX_VIDEO_SECONDS = 20
MAX_PROCESSED_FRAMES = 120
TARGET_INFERENCE_FPS = 6
MAX_OUTPUT_SIDE = 960


def process_video(
    input_path: str | Path,
    output_path: str | Path,
    detector,
    on_progress: Callable[[int], None] | None = None,
) -> dict:
    input_path = str(input_path)
    output_path = str(output_path)
    capture = cv2.VideoCapture(input_path)
    if not capture.isOpened():
        raise ValueError("The uploaded file could not be decoded as a video.")

    fps = float(capture.get(cv2.CAP_PROP_FPS) or 0)
    if fps <= 0 or fps > 240:
        fps = 25.0
    frame_count = int(capture.get(cv2.CAP_PROP_FRAME_COUNT) or 0)
    duration = frame_count / fps if frame_count > 0 else 0
    if duration > MAX_VIDEO_SECONDS:
        capture.release()
        raise ValueError("Video is longer than the " + str(MAX_VIDEO_SECONDS) + "-second demo limit.")
    width = int(capture.get(cv2.CAP_PROP_FRAME_WIDTH) or 0)
    height = int(capture.get(cv2.CAP_PROP_FRAME_HEIGHT) or 0)
    if width <= 0 or height <= 0:
        capture.release()
        raise ValueError("The video has invalid frame dimensions.")

    scale = min(1.0, MAX_OUTPUT_SIDE / max(width, height))
    output_width = max(2, int(width * scale) // 2 * 2)
    output_height = max(2, int(height * scale) // 2 * 2)
    frame_step = max(1, int(round(fps / TARGET_INFERENCE_FPS)))
    output_fps = fps / frame_step
    ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()
    command = [
        ffmpeg, "-y", "-loglevel", "error",
        "-f", "rawvideo", "-pix_fmt", "bgr24",
        "-s", str(output_width) + "x" + str(output_height),
        "-r", str(round(output_fps, 6)), "-i", "-",
        "-an", "-c:v", "libx264", "-preset", "ultrafast",
        "-crf", "27", "-pix_fmt", "yuv420p", "-movflags", "+faststart",
        output_path,
    ]

    tracker = GreedyIoUTracker()
    process = subprocess.Popen(command, stdin=subprocess.PIPE, stderr=subprocess.PIPE)
    frame_index = 0
    processed = 0
    detections_total = 0
    max_pedestrians = 0
    track_ids: set[int] = set()
    inference_times: list[float] = []
    frame_results: list[dict] = []
    started = time.perf_counter()

    try:
        while processed < MAX_PROCESSED_FRAMES:
            ok, frame = capture.read()
            if not ok:
                break
            if frame_index % frame_step == 0:
                if frame.shape[1] != output_width or frame.shape[0] != output_height:
                    frame = cv2.resize(
                        frame, (output_width, output_height), interpolation=cv2.INTER_AREA
                    )
                infer_started = time.perf_counter()
                detections = detector.detect(frame)
                inference_times.append((time.perf_counter() - infer_started) * 1000)
                tracked = tracker.update(detections)
                detections_total += len(tracked)
                max_pedestrians = max(max_pedestrians, len(tracked))

                for item in tracked:
                    track_id = int(item["track_id"])
                    track_ids.add(track_id)
                    x1, y1, x2, y2 = [int(round(value)) for value in item["bbox"]]
                    confidence = float(item["confidence"])
                    cv2.rectangle(frame, (x1, y1), (x2, y2), (70, 220, 170), 2)
                    label = "PERSON " + str(track_id).zfill(2) + "  " + format(confidence, ".2f")
                    cv2.putText(
                        frame, label, (x1, max(18, y1 - 7)),
                        cv2.FONT_HERSHEY_SIMPLEX, 0.48, (70, 220, 170), 1, cv2.LINE_AA
                    )

                timestamp = frame_index / fps
                cv2.putText(
                    frame, "AUVRON YOLOX  |  " + format(timestamp, "05.2f") + "s",
                    (12, 24), cv2.FONT_HERSHEY_SIMPLEX, 0.55,
                    (235, 245, 250), 1, cv2.LINE_AA
                )
                if process.stdin is None:
                    raise RuntimeError("Video encoder input was not created.")
                process.stdin.write(frame.tobytes())
                frame_results.append({
                    "timestamp_seconds": round(timestamp, 3),
                    "pedestrians": [
                        {
                            "track_id": item["track_id"],
                            "confidence": item["confidence"],
                            "bbox": item["bbox"],
                        }
                        for item in tracked
                    ],
                })
                processed += 1
                if on_progress:
                    on_progress(min(95, int(processed / MAX_PROCESSED_FRAMES * 95)))
            frame_index += 1
    except Exception:
        capture.release()
        if process.stdin:
            process.stdin.close()
        process.kill()
        process.wait(timeout=10)
        raise
    finally:
        capture.release()

    if process.stdin:
        process.stdin.close()
    stderr = process.stderr.read() if process.stderr else b""
    return_code = process.wait(timeout=60)
    if return_code != 0:
        raise RuntimeError(
            "Video encoding failed: " + stderr.decode("utf-8", errors="replace")[-1200:]
        )
    if processed == 0 or not Path(output_path).exists() or Path(output_path).stat().st_size == 0:
        raise RuntimeError("No video frames were processed.")

    elapsed = time.perf_counter() - started
    return {
        "model": "YOLOX-Nano",
        "model_pretraining": "COCO object-detection checkpoint; person class only",
        "frames_processed": processed,
        "source_fps": round(fps, 2),
        "inference_sample_fps": round(output_fps, 2),
        "source_duration_seconds": round(duration or (frame_index / fps), 2),
        "detections_total": detections_total,
        "max_pedestrians_in_frame": max_pedestrians,
        "unique_temporary_tracks": len(track_ids),
        "average_inference_ms_per_frame": round(sum(inference_times) / len(inference_times), 2),
        "processing_wall_time_seconds": round(elapsed, 2),
        "tracking_note": "Temporary IoU associations; not identity tracking.",
        "detections_by_frame": frame_results,
    }
