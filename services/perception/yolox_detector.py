"""YOLOX-Nano ONNX pedestrian detector.

YOLOX's official ONNX path uses BGR image input, stride/grid decoding,
objectness × class confidence, then NMS. COCO class 0 is person.
"""
from __future__ import annotations

import hashlib
import os
import urllib.request
from pathlib import Path
from typing import Any

import cv2
import numpy as np

MODEL_URL = "https://huggingface.co/hr16/yolox-onnx/resolve/main/yolox_nano.onnx"
MODEL_SHA256 = "c789161ed43c8269fcd4e67c67eeeb4e80c622da2eb296a20bc6007bd18a0b7d"
MODEL_NAME = "YOLOX-Nano (COCO pretrained)"
INPUT_SIZE = (640, 640)
PERSON_CLASS_ID = 0


def _sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def ensure_model(model_path: str | Path | None = None) -> Path:
    target = Path(
        model_path
        or os.getenv("AUVRON_YOLOX_MODEL_PATH")
        or (Path(__file__).parent / ".cache" / "yolox_nano.onnx")
    )
    target.parent.mkdir(parents=True, exist_ok=True)
    if target.exists() and _sha256(target) == MODEL_SHA256:
        return target

    temporary = target.with_suffix(target.suffix + ".download")
    try:
        request = urllib.request.Request(
            MODEL_URL, headers={"User-Agent": "AUVRON-Autonomy-Lab/0.2"}
        )
        with urllib.request.urlopen(request, timeout=90) as response, temporary.open("wb") as output:
            while True:
                chunk = response.read(1024 * 1024)
                if not chunk:
                    break
                output.write(chunk)
        actual = _sha256(temporary)
        if actual != MODEL_SHA256:
            raise RuntimeError(
                "YOLOX model checksum mismatch: expected "
                + MODEL_SHA256 + ", received " + actual
            )
        temporary.replace(target)
        return target
    finally:
        temporary.unlink(missing_ok=True)


def letterbox(image_bgr: np.ndarray, input_size: tuple[int, int] = INPUT_SIZE):
    """Match YOLOX ValTransform: keep OpenCV BGR channel order and pad with 114."""
    if image_bgr is None or image_bgr.ndim != 3 or image_bgr.shape[2] != 3:
        raise ValueError("Expected a valid three-channel BGR image")
    height, width = image_bgr.shape[:2]
    target_h, target_w = input_size
    ratio = min(target_w / width, target_h / height)
    resized_w = max(1, int(width * ratio))
    resized_h = max(1, int(height * ratio))
    resized = cv2.resize(image_bgr, (resized_w, resized_h), interpolation=cv2.INTER_LINEAR)
    canvas = np.full((target_h, target_w, 3), 114, dtype=np.uint8)
    canvas[:resized_h, :resized_w] = resized
    tensor = np.ascontiguousarray(canvas.transpose(2, 0, 1)[None], dtype=np.float32)
    return tensor, ratio


def demo_postprocess(outputs: np.ndarray, input_size: tuple[int, int]) -> np.ndarray:
    """Decode raw YOLOX head outputs using the official grid/stride transform."""
    predictions = np.asarray(outputs, dtype=np.float32)
    if predictions.ndim == 2:
        predictions = predictions[None, ...]
    if predictions.ndim != 3:
        raise ValueError("Unexpected YOLOX output rank: " + str(predictions.ndim))

    target_h, target_w = input_size
    strides = [8, 16, 32]
    expected = sum((target_h // stride) * (target_w // stride) for stride in strides)
    if predictions.shape[1] != expected:
        p6_strides = [8, 16, 32, 64]
        p6_expected = sum(
            (target_h // stride) * (target_w // stride) for stride in p6_strides
        )
        if predictions.shape[1] == p6_expected:
            strides = p6_strides
        else:
            raise ValueError(
                "YOLOX output anchor count "
                + str(predictions.shape[1])
                + " does not match input size "
                + str(input_size)
                + " (expected "
                + str(expected)
                + " for P5 or "
                + str(p6_expected)
                + " for P6)."
            )

    grids = []
    expanded_strides = []
    for stride in strides:
        hsize, wsize = target_h // stride, target_w // stride
        xv, yv = np.meshgrid(np.arange(wsize), np.arange(hsize))
        grid = np.stack((xv, yv), axis=2).reshape(1, -1, 2)
        grids.append(grid)
        expanded_strides.append(np.full((1, grid.shape[1], 1), stride, dtype=np.float32))

    grid_values = np.concatenate(grids, axis=1).astype(np.float32)
    stride_values = np.concatenate(expanded_strides, axis=1)
    decoded = predictions.copy()
    decoded[..., :2] = (decoded[..., :2] + grid_values) * stride_values
    decoded[..., 2:4] = np.exp(np.clip(decoded[..., 2:4], -20, 20)) * stride_values
    return decoded


def _iou(one: np.ndarray, many: np.ndarray) -> np.ndarray:
    left = np.maximum(one[0], many[:, 0])
    top = np.maximum(one[1], many[:, 1])
    right = np.minimum(one[2], many[:, 2])
    bottom = np.minimum(one[3], many[:, 3])
    intersection = np.maximum(0, right - left) * np.maximum(0, bottom - top)
    area_one = max(0.0, one[2] - one[0]) * max(0.0, one[3] - one[1])
    area_many = np.maximum(0, many[:, 2] - many[:, 0]) * np.maximum(0, many[:, 3] - many[:, 1])
    return intersection / np.maximum(area_one + area_many - intersection, 1e-9)


def nms_person_boxes(boxes: np.ndarray, scores: np.ndarray, iou_threshold: float = 0.45):
    if len(boxes) == 0:
        return []
    order = np.argsort(scores)[::-1]
    keep: list[int] = []
    while order.size:
        current = int(order[0])
        keep.append(current)
        if order.size == 1:
            break
        remaining = order[1:]
        order = remaining[_iou(boxes[current], boxes[remaining]) <= iou_threshold]
    return keep


def decode_person_predictions(
    predictions: np.ndarray,
    ratio: float,
    original_shape: tuple[int, int],
    confidence_threshold: float = 0.35,
    iou_threshold: float = 0.45,
) -> list[dict[str, Any]]:
    """Decode already grid/stride-postprocessed predictions; retain COCO person."""
    values = np.asarray(predictions, dtype=np.float32)
    if values.ndim == 3:
        values = values[0]
    if values.ndim != 2 or values.shape[1] < 6:
        raise ValueError("Unexpected YOLOX output shape: " + str(values.shape))
    scores = values[:, 4] * values[:, 5 + PERSON_CLASS_ID]
    selected = np.flatnonzero(scores >= confidence_threshold)
    if selected.size == 0:
        return []

    rows = values[selected]
    cx, cy, width, height = rows[:, 0], rows[:, 1], rows[:, 2], rows[:, 3]
    boxes = np.column_stack(
        (cx - width / 2, cy - height / 2, cx + width / 2, cy + height / 2)
    ).astype(np.float32)
    boxes /= max(ratio, 1e-9)
    original_h, original_w = original_shape
    boxes[:, [0, 2]] = np.clip(boxes[:, [0, 2]], 0, original_w)
    boxes[:, [1, 3]] = np.clip(boxes[:, [1, 3]], 0, original_h)
    selected_scores = scores[selected]
    keep = nms_person_boxes(boxes, selected_scores, iou_threshold)

    detections = []
    for index in keep:
        x1, y1, x2, y2 = boxes[index].tolist()
        if x2 <= x1 or y2 <= y1:
            continue
        detections.append({
            "bbox": [round(x1, 2), round(y1, 2), round(x2, 2), round(y2, 2)],
            "confidence": round(float(selected_scores[index]), 4),
            "class_id": PERSON_CLASS_ID,
            "class_name": "person",
        })
    return detections


class YOLOXDetector:
    def __init__(
        self,
        model_path: str | Path | None = None,
        confidence_threshold: float = 0.35,
        iou_threshold: float = 0.45,
    ):
        import onnxruntime as ort

        path = ensure_model(model_path)
        options = ort.SessionOptions()
        options.intra_op_num_threads = max(1, int(os.getenv("AUVRON_INTRA_OP_THREADS", "1")))
        options.inter_op_num_threads = 1
        options.graph_optimization_level = ort.GraphOptimizationLevel.ORT_ENABLE_ALL
        self.session = ort.InferenceSession(
            str(path), sess_options=options, providers=["CPUExecutionProvider"]
        )
        self.input_name = self.session.get_inputs()[0].name
        self.output_name = self.session.get_outputs()[0].name
        self.confidence_threshold = confidence_threshold
        self.iou_threshold = iou_threshold
        self.model_path = str(path)
        shape = self.session.get_inputs()[0].shape
        if len(shape) == 4 and isinstance(shape[2], int) and isinstance(shape[3], int):
            self.input_size = (shape[2], shape[3])
        else:
            self.input_size = INPUT_SIZE

    def detect(self, image_bgr: np.ndarray) -> list[dict[str, Any]]:
        tensor, ratio = letterbox(image_bgr, self.input_size)
        outputs = self.session.run([self.output_name], {self.input_name: tensor})
        decoded = demo_postprocess(outputs[0], self.input_size)
        return decode_person_predictions(
            decoded, ratio, image_bgr.shape[:2],
            self.confidence_threshold, self.iou_threshold
        )
