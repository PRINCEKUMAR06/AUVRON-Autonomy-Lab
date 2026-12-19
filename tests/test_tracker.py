from services.perception.tracker import GreedyIoUTracker, box_iou


def test_iou_for_identical_boxes_is_one():
    assert box_iou([0, 0, 10, 10], [0, 0, 10, 10]) == 1.0


def test_tracker_keeps_id_for_overlapping_detection():
    tracker = GreedyIoUTracker(iou_threshold=0.2)
    first = tracker.update([{"bbox": [0, 0, 40, 80], "confidence": 0.9}])
    second = tracker.update([{"bbox": [2, 1, 42, 81], "confidence": 0.88}])
    assert first[0]["track_id"] == second[0]["track_id"]


def test_tracker_creates_separate_ids_for_separate_people():
    tracker = GreedyIoUTracker()
    results = tracker.update([
        {"bbox": [0, 0, 20, 40], "confidence": 0.9},
        {"bbox": [100, 0, 120, 40], "confidence": 0.9},
    ])
    assert len({item["track_id"] for item in results}) == 2


def test_tracker_expires_missing_track():
    tracker = GreedyIoUTracker(max_age=2)
    first = tracker.update([{"bbox": [0, 0, 20, 40], "confidence": 0.9}])[0]["track_id"]
    tracker.update([])
    tracker.update([])
    tracker.update([])
    assert first not in tracker.tracks
