"""Run the real pretrained model and the real video annotation pipeline."""
import tempfile
import urllib.request
from pathlib import Path

import cv2
import numpy as np

from .pipeline import process_video
from .yolox_detector import MODEL_NAME, YOLOXDetector

SAMPLE_URL = "https://ultralytics.com/images/bus.jpg"


def main():
    detector = YOLOXDetector(confidence_threshold=0.10)
    request = urllib.request.Request(
        SAMPLE_URL, headers={"User-Agent": "AUVRON-Autonomy-Lab-CI/0.2"}
    )
    with urllib.request.urlopen(request, timeout=45) as response:
        sample_bytes = response.read(8 * 1024 * 1024 + 1)
    if len(sample_bytes) > 8 * 1024 * 1024:
        raise RuntimeError("COCO smoke-test image exceeded its expected size.")
    frame = cv2.imdecode(np.frombuffer(sample_bytes, dtype=np.uint8), cv2.IMREAD_COLOR)
    if frame is None:
        raise RuntimeError("Could not decode the public bus/person example image.")

    detections = detector.detect(frame)
    assert detections, (
        "YOLOX-Nano did not detect pedestrians in the bus/person example image. "
        "Check model loading, preprocessing and prediction decoding."
    )
    assert all(
        item["class_name"] == "person"
        and len(item["bbox"]) == 4
        and 0 <= item["confidence"] <= 1
        for item in detections
    )

    with tempfile.TemporaryDirectory(prefix="auvron-yolox-smoke-") as directory:
        root = Path(directory)
        source = root / "person-sample.avi"
        output = root / "annotated.mp4"
        height, width = frame.shape[:2]
        writer = cv2.VideoWriter(
            str(source), cv2.VideoWriter_fourcc(*"MJPG"), 6.0, (width, height)
        )
        if not writer.isOpened():
            raise RuntimeError("Could not initialise the smoke-test video writer.")
        for _ in range(6):
            writer.write(frame)
        writer.release()

        result = process_video(source, output, detector)
        assert output.is_file() and output.stat().st_size > 100
        assert result["frames_processed"] == 6
        assert result["detections_total"] > 0
        assert result["unique_temporary_tracks"] > 0
        assert len(result["detections_by_frame"]) == 6

    print(
        f"PASS: {MODEL_NAME} executed on CPU and processed an actual six-frame video; "
        f"found {len(detections)} person boxes in the bus/person image, "
        f"{result['detections_total']} frame detections, "
        f"output={output.name}."
    )


if __name__ == "__main__":
    main()
