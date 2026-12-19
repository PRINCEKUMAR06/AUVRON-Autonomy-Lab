"""Download and execute YOLOX-Nano on a known COCO pedestrian image."""
import urllib.request

import cv2
import numpy as np

from .yolox_detector import MODEL_NAME, YOLOXDetector

SAMPLE_URL = "https://images.cocodataset.org/train2017/000000139011.jpg"


def main():
    # Lower the smoke-test threshold slightly; this is an execution test, not
    # an accuracy benchmark. The normal demo default remains 0.35.
    detector = YOLOXDetector(confidence_threshold=0.20)
    request = urllib.request.Request(
        SAMPLE_URL, headers={"User-Agent": "AUVRON-Autonomy-Lab-CI/0.2"}
    )
    with urllib.request.urlopen(request, timeout=45) as response:
        sample_bytes = response.read(8 * 1024 * 1024 + 1)
    if len(sample_bytes) > 8 * 1024 * 1024:
        raise RuntimeError("COCO smoke-test image exceeded its expected size.")
    frame = cv2.imdecode(np.frombuffer(sample_bytes, dtype=np.uint8), cv2.IMREAD_COLOR)
    if frame is None:
        raise RuntimeError("Could not decode the COCO smoke-test image.")
    detections = detector.detect(frame)
    assert detections, (
        "YOLOX-Nano did not detect any pedestrians in the selected COCO image. "
        "Check model loading, preprocessing and prediction decoding."
    )
    assert all(
        item["class_name"] == "person"
        and len(item["bbox"]) == 4
        and 0 <= item["confidence"] <= 1
        for item in detections
    )
    print(
        f"PASS: {MODEL_NAME} loaded and executed on CPU; "
        f"detected {len(detections)} person instances in the COCO sample."
    )


if __name__ == "__main__":
    main()
