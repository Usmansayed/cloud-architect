"""
Comprehensive test suite for the Well-Architected Review Agent.

Run levels:
  pytest tests/test_full_stack.py -v                    # all tests
  pytest tests/test_full_stack.py -v -k "unit"          # fast, no external calls
  pytest tests/test_full_stack.py -v -k "integration"   # needs .env keys
  pytest tests/test_full_stack.py -v -k "e2e"           # full pipeline (slow)

Prerequisites visible via:  GET /api/v1/preflight
"""

from __future__ import annotations

import io
import json
import shutil
import time
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)

# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

SAMPLE_TF = b"""\
provider "aws" {
  region = "us-east-1"
}

resource "aws_s3_bucket" "demo" {
  bucket = "wara-test-bucket-12345"
}

resource "aws_s3_bucket_versioning" "demo" {
  bucket = aws_s3_bucket.demo.id
  versioning_configuration {
    status = "Enabled"
  }
}
"""


def _read_env_key(key: str) -> str | None:
    import os
    from dotenv import dotenv_values

    val = os.getenv(key)
    if val and val.strip():
        return val.strip()
    env_path = Path(__file__).resolve().parents[1] / ".env"
    if env_path.exists():
        vals = dotenv_values(env_path)
        raw = vals.get(key)
        if isinstance(raw, str) and raw.strip():
            return raw.strip()
    return None


def _poll_until_done(analysis_id: str, timeout: int = 120) -> dict:
    """Poll the artifacts endpoint until the job finishes or times out."""
    poll_url = f"/api/v1/artifacts/{analysis_id}"
    deadline = time.time() + timeout
    while time.time() < deadline:
        r = client.get(poll_url)
        assert r.status_code == 200, f"Poll returned {r.status_code}"
        data = r.json()
        if data["status"] in ("completed", "failed"):
            return data
        time.sleep(2)
    pytest.fail(f"Analysis {analysis_id} did not finish within {timeout}s")


# ===================================================================
# UNIT TESTS — fast, no external calls, no .env needed
# ===================================================================


class TestUnitHealth:
    def test_health_ok(self):
        r = client.get("/api/v1/health")
        assert r.status_code == 200
        assert r.json()["status"] == "ok"

    def test_preflight_shape(self):
        r = client.get("/api/v1/preflight")
        assert r.status_code == 200
        d = r.json()
        assert set(d["tools"].keys()) == {"git", "checkov", "infracost", "prowler"}
        assert set(d["keys"].keys()) == {"bedrock", "gemini", "github", "infracost"}


class TestUnitAnalyzeValidation:
    def test_unit_rejects_no_source(self):
        r = client.post("/api/v1/analyze")
        assert r.status_code == 400

    def test_unit_rejects_empty_file(self):
        r = client.post(
            "/api/v1/analyze",
            files=[("files", ("empty.tf", io.BytesIO(b""), "text/plain"))],
        )
        assert r.status_code == 400
        assert "empty" in r.json()["detail"].lower()

    def test_unit_accepts_file_upload(self):
        r = client.post(
            "/api/v1/analyze",
            files=[("files", ("main.tf", io.BytesIO(SAMPLE_TF), "text/plain"))],
        )
        assert r.status_code == 202
        body = r.json()
        assert "analysis_id" in body
        assert body["status"] == "queued"
        assert body["poll_url"].startswith("/api/v1/artifacts/")

    def test_unit_accepts_github_url(self):
        r = client.post(
            "/api/v1/analyze",
            data={"github_url": "https://github.com/example/repo.git"},
        )
        assert r.status_code == 202

    def test_unit_accepts_live_audit_flag(self):
        r = client.post(
            "/api/v1/analyze",
            data={
                "github_url": "https://github.com/example/repo.git",
                "run_live_audit": "true",
                "prowler_check_ids": "iam_user_mfa_enabled",
            },
        )
        assert r.status_code == 202

    def test_unit_artifact_404(self):
        r = client.get("/api/v1/artifacts/00000000-0000-0000-0000-000000000000")
        assert r.status_code == 404


class TestUnitPillarMapping:
    def test_unit_pillar_map_has_entries(self):
        from app.services.bedrock_orchestrator import CHECKOV_PILLAR_MAP
        from app.models.enums import PillarKey

        assert len(CHECKOV_PILLAR_MAP) >= 20
        pillars_covered = set(CHECKOV_PILLAR_MAP.values())
        assert PillarKey.SECURITY in pillars_covered
        assert PillarKey.RELIABILITY in pillars_covered
        assert PillarKey.COST_OPTIMIZATION in pillars_covered
        assert PillarKey.OPERATIONAL_EXCELLENCE in pillars_covered

    def test_unit_pillar_lookup_default(self):
        from app.services.bedrock_orchestrator import _checkov_pillar
        from app.models.enums import PillarKey

        assert _checkov_pillar("CKV_AWS_144") == PillarKey.RELIABILITY
        assert _checkov_pillar("CKV_AWS_68") == PillarKey.COST_OPTIMIZATION
        assert _checkov_pillar("UNKNOWN_CHECK_999") == PillarKey.SECURITY


class TestUnitRAG:
    def test_unit_rag_returns_full_context(self):
        from app.rag.retrieval import retrieve_context

        ctx = retrieve_context("test query")
        assert len(ctx) > 100, "WAF context should be substantial"
        assert "Operational Excellence" in ctx
        assert "Security" in ctx
        assert "Reliability" in ctx
        assert "Cross-Pillar" in ctx


class TestUnitCheckovParser:
    def test_unit_parse_checkov_output(self):
        from app.services.checkov_runner import _parse_failed_check

        sample = {
            "check_id": "CKV_AWS_19",
            "check_name": "Ensure S3 bucket has server-side encryption",
            "file_path": "/main.tf",
            "file_line_range": [3, 5],
            "guideline": "https://docs.bridgecrew.io/...",
        }
        findings = _parse_failed_check(sample)
        assert len(findings) == 1
        f = findings[0]
        assert f.check_id == "CKV_AWS_19"
        assert f.line_start == 3
        assert f.line_end == 5


class TestUnitProwlerParser:
    def test_unit_parse_prowler_output(self):
        from app.services.prowler_runner import _parse_prowler

        sample = [
            {
                "CheckID": "iam_user_mfa_enabled",
                "CheckTitle": "IAM user has MFA enabled",
                "Severity": "HIGH",
                "Status": "FAIL",
                "ResourceId": "arn:aws:iam::123456:user/admin",
                "Region": "us-east-1",
            }
        ]
        findings = _parse_prowler(sample)
        assert len(findings) == 1
        assert findings[0].check_id == "iam_user_mfa_enabled"
        assert findings[0].severity == "HIGH"
        assert findings[0].status == "FAIL"


class TestUnitInfracostParser:
    """Feed mock Infracost JSON to _to_cost_report() and validate parsing."""

    MOCK_INFRACOST_JSON = {
        "currency": "USD",
        "projects": [
            {
                "name": "test-project",
                "summary": {"totalMonthlyCost": "142.56"},
                "breakdown": {
                    "resources": [
                        {
                            "name": "aws_instance.web",
                            "resourceType": "aws_instance",
                            "monthlyCost": "100.00",
                        },
                        {
                            "name": "aws_s3_bucket.logs",
                            "resourceType": "aws_s3_bucket",
                            "monthlyCost": "42.56",
                        },
                        {
                            "name": "aws_cloudwatch_log_group.app",
                            "resourceType": "aws_cloudwatch_log_group",
                            "monthlyCost": None,
                        },
                    ]
                },
            }
        ],
    }

    def test_unit_parse_infracost_output(self):
        from app.services.infracost_runner import _to_cost_report

        report = _to_cost_report(self.MOCK_INFRACOST_JSON)
        assert report.currency == "USD"
        assert report.total_monthly_usd == pytest.approx(142.56, abs=0.01)
        assert len(report.breakdown) == 3

        names = [r.resource for r in report.breakdown]
        assert "aws_instance.web" in names
        assert "aws_s3_bucket.logs" in names

        web = next(r for r in report.breakdown if r.resource == "aws_instance.web")
        assert web.monthly_cost_usd == pytest.approx(100.0)

    def test_unit_parse_empty_projects(self):
        from app.services.infracost_runner import _to_cost_report

        report = _to_cost_report({"projects": []})
        assert report.total_monthly_usd == 0.0
        assert report.breakdown == []

    def test_unit_parse_missing_keys(self):
        from app.services.infracost_runner import _to_cost_report

        report = _to_cost_report({})
        assert report.total_monthly_usd == 0.0


class TestUnitCostEnrichment:
    """Validate the pipeline cost helpers work correctly."""

    def test_unit_build_cost_lookup(self):
        from app.services.analysis_pipeline import _build_cost_lookup
        from app.models.schemas import CostBreakdownRow, CostReport

        report = CostReport(
            total_monthly_usd=150.0,
            breakdown=[
                CostBreakdownRow(resource="aws_instance.web", monthly_cost_usd=100.0),
                CostBreakdownRow(resource="aws_s3_bucket.logs", monthly_cost_usd=50.0),
            ],
        )
        lookup = _build_cost_lookup(report)
        assert lookup["aws_instance.web"] == 100.0
        assert lookup["web"] == 100.0
        assert lookup["aws_s3_bucket.logs"] == 50.0

    def test_unit_build_infracost_summary(self):
        from app.services.analysis_pipeline import _build_infracost_summary
        from app.models.schemas import CostBreakdownRow, CostReport

        report = CostReport(
            total_monthly_usd=150.0,
            breakdown=[
                CostBreakdownRow(resource="aws_instance.web", monthly_cost_usd=100.0),
                CostBreakdownRow(resource="aws_s3_bucket.logs", monthly_cost_usd=50.0),
            ],
        )
        summary = _build_infracost_summary(report)
        assert "$150.00/mo" in summary
        assert "aws_instance.web" in summary
        assert "aws_s3_bucket.logs" in summary

    def test_unit_build_infracost_summary_empty(self):
        from app.services.analysis_pipeline import _build_infracost_summary
        from app.models.schemas import CostReport

        report = CostReport(total_monthly_usd=0.0)
        summary = _build_infracost_summary(report)
        assert "total_monthly_usd=0.0" in summary

    def test_unit_enrich_findings_with_cost(self):
        from app.services.analysis_pipeline import _enrich_findings_with_cost
        from app.models.schemas import Finding, Evidence, CostImpact
        from app.models.enums import Severity

        findings = [
            Finding(
                id="ck-1",
                pillar="security",
                title="Test finding",
                description="desc",
                severity=Severity.HIGH,
                evidence=Evidence(source="checkov", file_path="aws_instance.web"),
            ),
            Finding(
                id="ck-2",
                pillar="security",
                title="No match",
                description="desc",
                severity=Severity.LOW,
                evidence=Evidence(source="checkov", file_path="unknown_resource"),
            ),
        ]
        lookup = {"aws_instance.web": 100.0}
        _enrich_findings_with_cost(findings, lookup)
        assert findings[0].cost_impact.estimated_monthly_delta_usd == 100.0
        assert findings[1].cost_impact.estimated_monthly_delta_usd == 0.0


class TestUnitSchemas:
    def test_unit_artifact_response_has_generated_iac(self):
        from app.models.schemas import ArtifactResponse
        from app.models.enums import AnalysisStatus

        r = ArtifactResponse(analysis_id="test", status=AnalysisStatus.COMPLETED)
        assert r.generated_iac is None
        r2 = ArtifactResponse(
            analysis_id="test",
            status=AnalysisStatus.COMPLETED,
            generated_iac='resource "aws_s3_bucket" "x" {}',
        )
        assert r2.generated_iac is not None


# ===================================================================
# INTEGRATION TESTS — need .env keys / CLIs
# ===================================================================


class TestIntegrationGitHub:
    def test_integration_github_clone(self, tmp_path: Path):
        token = _read_env_key("GITHUB_TOKEN")
        repo_url = _read_env_key("GITHUB_TEST_REPO_URL")
        if not repo_url:
            pytest.skip("GITHUB_TEST_REPO_URL not set")

        from app.services.github_linker import clone_repo_to_workspace

        path, err = clone_repo_to_workspace(repo_url, tmp_path / "repo", github_token=token)
        assert err is None, f"Clone failed: {err}"
        assert path is not None and (path / ".git").exists()


class TestIntegrationBedrock:
    def test_integration_bedrock_ping(self):
        import os
        bearer = _read_env_key("AWS_BEARER_TOKEN_BEDROCK") or _read_env_key("AWS_BEDROCK_API")
        if not bearer:
            pytest.skip("No Bedrock API key in .env")
        os.environ["AWS_BEARER_TOKEN_BEDROCK"] = bearer

        import boto3
        from botocore.exceptions import NoCredentialsError

        region = _read_env_key("AWS_REGION") or "us-east-1"
        model_id = _read_env_key("BEDROCK_MODEL_ID") or "amazon.nova-pro-v1:0"
        client_kw: dict = {"region_name": region}

        ak = _read_env_key("AWS_ACCESS_KEY_ID")
        sk = _read_env_key("AWS_SECRET_ACCESS_KEY")
        if ak and sk:
            client_kw["aws_access_key_id"] = ak
            client_kw["aws_secret_access_key"] = sk

        bedrock = boto3.client("bedrock-runtime", **client_kw)
        mid = model_id.lower()

        if "amazon.nova" in mid:
            body = {
                "inferenceConfig": {"max_new_tokens": 32},
                "messages": [{"role": "user", "content": [{"text": "Reply OK"}]}],
            }
        else:
            body = {
                "anthropic_version": "bedrock-2023-05-31",
                "max_tokens": 32,
                "messages": [{"role": "user", "content": [{"type": "text", "text": "Reply OK"}]}],
            }

        try:
            resp = bedrock.invoke_model(
                modelId=model_id,
                body=json.dumps(body),
                contentType="application/json",
                accept="application/json",
            )
        except NoCredentialsError:
            pytest.skip("boto3 could not resolve credentials")
        payload = json.loads(resp["body"].read())
        assert payload, "Empty Bedrock response"


class TestIntegrationGemini:
    def test_integration_gemini_available(self):
        key = _read_env_key("GEMINI_API_KEY")
        if not key:
            pytest.skip("GEMINI_API_KEY not set")

        import google.generativeai as genai
        from google.api_core.exceptions import ResourceExhausted
        from app.core.config import get_settings

        genai.configure(api_key=key)
        model_name = get_settings().gemini_vision_model or "gemini-2.0-flash"
        model = genai.GenerativeModel(model_name)
        try:
            resp = model.generate_content("Reply with OK")
            assert resp.text and len(resp.text.strip()) > 0
        except ResourceExhausted:
            pytest.skip("Gemini free-tier quota exhausted (key is valid but rate-limited)")


class TestIntegrationCheckov:
    def test_integration_checkov_scans_tf(self, tmp_path: Path):
        if not shutil.which("checkov"):
            pytest.skip("checkov not on PATH")

        tf_file = tmp_path / "main.tf"
        tf_file.write_text(SAMPLE_TF.decode())

        from app.services.checkov_runner import run_checkov

        findings, err = run_checkov(tmp_path)
        assert err is None, f"Checkov error: {err}"
        # An unencrypted S3 bucket should trigger at least one finding
        assert len(findings) >= 1, "Expected Checkov to find issues with a plain S3 bucket"
        check_ids = [f.check_id for f in findings]
        print(f"  Checkov found {len(findings)} issues: {check_ids[:10]}")


class TestIntegrationInfracost:
    PRICED_TF = """\
provider "aws" {
  region = "us-east-1"
}

resource "aws_instance" "web" {
  ami           = "ami-0c55b159cbfafe1f0"
  instance_type = "t3.medium"
}

resource "aws_s3_bucket" "data" {
  bucket = "wara-integration-test-bucket"
}
"""

    def test_integration_infracost_scans_tf(self, tmp_path: Path):
        if not shutil.which("infracost"):
            pytest.skip("infracost not on PATH")

        tf_file = tmp_path / "main.tf"
        tf_file.write_text(self.PRICED_TF)

        from app.services.infracost_runner import run_infracost

        report, err = run_infracost(tmp_path)
        assert err is None, f"Infracost error: {err}"
        assert report.total_monthly_usd > 0, "Expected non-zero cost for ec2+s3"
        assert len(report.breakdown) >= 1, "Expected at least one resource in breakdown"
        print(f"  Infracost total: ${report.total_monthly_usd:,.2f}/mo")
        print(f"  Resources: {[r.resource for r in report.breakdown[:5]]}")

    def test_integration_infracost_empty_dir(self, tmp_path: Path):
        if not shutil.which("infracost"):
            pytest.skip("infracost not on PATH")

        from app.services.infracost_runner import run_infracost

        report, err = run_infracost(tmp_path)
        # Empty dir may error or return zero — either is acceptable
        assert report is not None


# ===================================================================
# END-TO-END TESTS — full pipeline, needs Bedrock key at minimum
# ===================================================================


class TestE2EPipeline:
    def test_e2e_terraform_upload(self):
        """Upload a .tf file → pipeline runs → poll for completed result."""
        bearer = _read_env_key("AWS_BEARER_TOKEN_BEDROCK") or _read_env_key("AWS_BEDROCK_API")
        if not bearer:
            pytest.skip("No Bedrock key; cannot run E2E")

        r = client.post(
            "/api/v1/analyze",
            files=[("files", ("main.tf", io.BytesIO(SAMPLE_TF), "text/plain"))],
        )
        assert r.status_code == 202
        aid = r.json()["analysis_id"]

        result = _poll_until_done(aid, timeout=180)
        assert result["status"] == "completed", (
            f"Pipeline failed: {json.dumps(result.get('errors', []), indent=2)}"
        )

        # Validate response structure
        assert result["pillar_scores"] is not None
        scores = result["pillar_scores"]
        for pillar in [
            "operational_excellence", "security", "reliability",
            "performance_efficiency", "cost_optimization", "sustainability",
        ]:
            assert pillar in scores, f"Missing pillar: {pillar}"
            assert 0 <= scores[pillar] <= 100

        assert result["pillar_radar"] is not None
        assert len(result["pillar_radar"]["labels"]) == 6
        assert len(result["pillar_radar"]["values"]) == 6

        assert len(result["findings"]) >= 1, "Expected at least one finding"

        # Print summary for visual inspection
        print(f"\n  Analysis {aid} completed:")
        print(f"  Scores: {scores}")
        print(f"  Findings: {len(result['findings'])}")
        print(f"  Remediations: {len(result.get('remediations', []))}")
        print(f"  Errors/warnings: {[e['code'] for e in result.get('errors', [])]}")

        if result.get("remediations"):
            r0 = result["remediations"][0]
            print(f"  First remediation — fmt_ok: {r0['validation']['terraform_fmt_ok']}, "
                  f"checkov_passed: {r0['validation']['checkov_passed']}")

        cr = result.get("cost_report")
        if cr and shutil.which("infracost"):
            assert cr["total_monthly_usd"] >= 0, "cost_report.total_monthly_usd should be non-negative"
            assert cr.get("total_monthly_before") is not None, "total_monthly_before should be populated"
            print(f"  Cost report: ${cr['total_monthly_usd']}/mo, "
                  f"before=${cr.get('total_monthly_before')}, "
                  f"after_remediation=${cr.get('total_monthly_after_remediation')}")

    def test_e2e_github_repo(self):
        """Point at a GitHub repo → pipeline clones + analyzes."""
        bearer = _read_env_key("AWS_BEARER_TOKEN_BEDROCK") or _read_env_key("AWS_BEDROCK_API")
        repo_url = _read_env_key("GITHUB_TEST_REPO_URL")
        token = _read_env_key("GITHUB_TOKEN")
        if not bearer:
            pytest.skip("No Bedrock key")
        if not repo_url:
            pytest.skip("No GITHUB_TEST_REPO_URL")

        data = {"github_url": repo_url}
        if token:
            data["github_token"] = token

        r = client.post("/api/v1/analyze", data=data)
        assert r.status_code == 202
        aid = r.json()["analysis_id"]

        result = _poll_until_done(aid, timeout=180)
        print(f"\n  GitHub analysis {aid}: status={result['status']}")
        print(f"  Findings: {len(result.get('findings', []))}")
        print(f"  Errors: {[e['code'] for e in result.get('errors', [])]}")
        # GitHub repo may not have .tf files, so we just check it didn't crash
        assert result["status"] in ("completed", "failed")
