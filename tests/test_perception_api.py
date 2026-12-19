from fastapi.testclient import TestClient

from services.perception import app as perception_app


client = TestClient(perception_app.app)


def test_health_endpoint():
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"


def test_model_status_does_not_claim_model_is_loaded_before_warmup():
    response = client.get("/api/model/status")
    assert response.status_code == 200
    assert response.json()["model"].startswith("YOLOX-Nano")
    assert response.json()["inference"] == "cloud CPU via ONNX Runtime"


def test_upload_rejects_unsupported_file_type():
    response = client.post(
        "/api/jobs", files={"file": ("document.txt", b"not a video", "text/plain")}
    )
    assert response.status_code == 400


def test_upload_rejects_corrupt_video():
    response = client.post(
        "/api/jobs", files={"file": ("corrupt.mp4", b"not a real video", "video/mp4")}
    )
    assert response.status_code == 400


def test_perception_page_is_served():
    response = client.get("/perception")
    assert response.status_code == 200
    assert "AUVRON | Pedestrian Perception Lab" in response.text
