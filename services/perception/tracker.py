"""IoU tracker for short demo clips.

Track IDs are temporary frame associations, not real-world identities.
"""
from __future__ import annotations


def box_iou(a, b) -> float:
    ax1, ay1, ax2, ay2 = map(float, a)
    bx1, by1, bx2, by2 = map(float, b)
    x1, y1 = max(ax1, bx1), max(ay1, by1)
    x2, y2 = min(ax2, bx2), min(ay2, by2)
    intersection = max(0.0, x2 - x1) * max(0.0, y2 - y1)
    area_a = max(0.0, ax2 - ax1) * max(0.0, ay2 - ay1)
    area_b = max(0.0, bx2 - bx1) * max(0.0, by2 - by1)
    union = area_a + area_b - intersection
    return intersection / union if union else 0.0


class GreedyIoUTracker:
    def __init__(self, iou_threshold: float = 0.25, max_age: int = 8):
        self.iou_threshold = iou_threshold
        self.max_age = max_age
        self.next_id = 1
        self.tracks: dict[int, dict] = {}

    def update(self, detections: list[dict]) -> list[dict]:
        candidates = []
        for track_id, track in self.tracks.items():
            for index, detection in enumerate(detections):
                overlap = box_iou(track["bbox"], detection["bbox"])
                if overlap >= self.iou_threshold:
                    candidates.append((overlap, track_id, index))
        candidates.sort(reverse=True)
        assigned_tracks: set[int] = set()
        assigned_detections: set[int] = set()
        result: list[dict] = []

        for _, track_id, index in candidates:
            if track_id in assigned_tracks or index in assigned_detections:
                continue
            detection = dict(detections[index])
            detection["track_id"] = track_id
            self.tracks[track_id] = {"bbox": detection["bbox"], "missed": 0}
            assigned_tracks.add(track_id)
            assigned_detections.add(index)
            result.append(detection)

        for track_id in list(self.tracks):
            if track_id not in assigned_tracks:
                self.tracks[track_id]["missed"] += 1
                if self.tracks[track_id]["missed"] > self.max_age:
                    del self.tracks[track_id]

        for index, detection in enumerate(detections):
            if index in assigned_detections:
                continue
            track_id = self.next_id
            self.next_id += 1
            self.tracks[track_id] = {"bbox": detection["bbox"], "missed": 0}
            tracked = dict(detection)
            tracked["track_id"] = track_id
            result.append(tracked)
        return sorted(result, key=lambda item: item["track_id"])
