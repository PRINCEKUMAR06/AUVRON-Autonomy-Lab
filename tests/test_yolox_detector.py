import numpy as np
import pytest

from services.perception.yolox_detector import (
    decode_person_predictions,
    demo_postprocess,
    letterbox,
    nms_person_boxes,
)


def test_letterbox_produces_nchw_float_tensor_and_preserves_bgr():
    image = np.zeros((360, 640, 3), dtype=np.uint8)
    image[:, :, 0] = 20
    image[:, :, 2] = 220
    tensor, ratio = letterbox(image)
    assert tensor.shape == (1, 3, 640, 640)
    assert tensor.dtype == np.float32
    assert ratio == 1.0
    assert tensor[0, 0, 0, 0] == 20
    assert tensor[0, 2, 0, 0] == 220


def test_yolox_grid_stride_postprocess_decodes_raw_prediction():
    raw = np.zeros((1, 21, 85), dtype=np.float32)  # 32x32 input, strides 8/16/32
    raw[0, 0, :4] = [0.5, 0.5, 0.0, 0.0]
    decoded = demo_postprocess(raw, (32, 32))
    assert decoded.shape == raw.shape
    assert decoded[0, 0, :4].tolist() == [4.0, 4.0, 8.0, 8.0]


def test_postprocess_rejects_mismatched_anchor_count():
    with pytest.raises(ValueError, match="anchor count"):
        demo_postprocess(np.zeros((1, 5, 85), dtype=np.float32), (32, 32))


def test_decoder_returns_person_only_and_scales_boxes():
    predictions = np.zeros((2, 85), dtype=np.float32)
    predictions[0, :6] = [320, 320, 100, 160, 0.9, 0.9]
    predictions[1, :6] = [100, 100, 30, 50, 0.9, 0.01]
    predictions[1, 6] = 0.99
    detections = decode_person_predictions(predictions, 1.0, (640, 640), 0.35)
    assert len(detections) == 1
    assert detections[0]["class_name"] == "person"
    assert detections[0]["bbox"] == [270.0, 240.0, 370.0, 400.0]


def test_nms_keeps_highest_scoring_overlapping_box():
    boxes = np.array([[0, 0, 100, 100], [5, 5, 95, 95], [200, 200, 250, 250]], dtype=np.float32)
    scores = np.array([0.9, 0.8, 0.7], dtype=np.float32)
    assert nms_person_boxes(boxes, scores, 0.45) == [0, 2]


def test_decoder_handles_no_detections():
    predictions = np.zeros((10, 85), dtype=np.float32)
    assert decode_person_predictions(predictions, 1.0, (640, 640)) == []
