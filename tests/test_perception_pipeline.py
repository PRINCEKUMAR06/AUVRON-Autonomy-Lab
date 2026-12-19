import cv2
import numpy as np

from services.perception.pipeline import process_video


class FakeDetector:
    def detect(self, frame):
        return [{
            "bbox": [10.0, 10.0, 40.0, 80.0],
            "confidence": 0.91,
            "class_id": 0,
            "class_name": "person",
        }]


def test_video_pipeline_creates_annotated_mp4(tmp_path):
    source = tmp_path / "source.avi"
    output = tmp_path / "annotated.mp4"
    writer = cv2.VideoWriter(
        str(source), cv2.VideoWriter_fourcc(*"MJPG"), 10.0, (160, 120)
    )
    assert writer.isOpened()
    for index in range(10):
        frame = np.zeros((120, 160, 3), dtype=np.uint8)
        cv2.circle(frame, (25 + index, 45), 8, (255, 255, 255), -1)
        writer.write(frame)
    writer.release()

    progress = []
    result = process_video(source, output, FakeDetector(), progress.append)
    assert output.exists() and output.stat().st_size > 100
    assert result["frames_processed"] >= 1
    assert result["detections_total"] >= 1
    assert result["unique_temporary_tracks"] == 1
    assert result["model"] == "YOLOX-Nano"
    assert progress[-1] <= 95
