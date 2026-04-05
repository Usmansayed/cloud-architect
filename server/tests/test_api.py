import io

from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_health():
    r = client.get("/api/v1/health")
    assert r.status_code == 200
    data = r.json()
    assert data["status"] == "ok"
    assert "version" in data


def test_preflight_shape():
    r = client.get("/api/v1/preflight")
    assert r.status_code == 200
    data = r.json()
    assert data["status"] == "ok"
    assert "version" in data
    assert "tools" in data and isinstance(data["tools"], dict)
    assert "keys" in data and isinstance(data["keys"], dict)
    for k in ("git", "checkov", "infracost", "prowler"):
        assert k in data["tools"]
    for k in ("bedrock", "gemini", "github", "infracost"):
        assert k in data["keys"]


def test_analyze_rejects_empty_files():
    buf = io.BytesIO(b"")
    r = client.post(
        "/api/v1/analyze",
        files=[("files", ("empty.tf", buf, "text/plain"))],
    )
    assert r.status_code == 400
    assert "empty" in r.json()["detail"].lower()


def test_analyze_returns_202():
    buf = io.BytesIO(b'resource "aws_s3_bucket" "x" { bucket = "demo" }\n')
    r = client.post(
        "/api/v1/analyze",
        files=[("files", ("main.tf", buf, "text/plain"))],
    )
    assert r.status_code == 202
    data = r.json()
    assert "analysis_id" in data
    assert data["status"] == "queued"
    assert "poll_url" in data


def test_analyze_rejects_missing_source():
    r = client.post("/api/v1/analyze")
    assert r.status_code == 400
    assert "github_url" in r.json()["detail"]


def test_analyze_accepts_github_url_without_files():
    r = client.post(
        "/api/v1/analyze",
        data={"github_url": "https://github.com/example/repo.git"},
    )
    assert r.status_code == 202
    data = r.json()
    assert data["status"] == "queued"


def test_analyze_accepts_live_audit_flag():
    r = client.post(
        "/api/v1/analyze",
        data={
            "github_url": "https://github.com/example/repo.git",
            "run_live_audit": "true",
            "prowler_check_ids": "iam_user_mfa_enabled,s3_bucket_public_access_block",
        },
    )
    assert r.status_code == 202
    body = r.json()
    assert "analysis_id" in body


def test_get_artifact_404():
    r = client.get("/api/v1/artifacts/00000000-0000-0000-0000-000000000001")
    assert r.status_code == 404
