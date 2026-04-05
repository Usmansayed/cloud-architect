"""Tests for TerraVision diagram-generation integration."""

from __future__ import annotations

import base64
import subprocess
import textwrap
from pathlib import Path
from unittest.mock import MagicMock, patch

import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.services.terravision_runner import generate_diagram

client = TestClient(app)

SAMPLE_TF = textwrap.dedent("""\
    provider "aws" { region = "us-east-1" }
    resource "aws_s3_bucket" "test" { bucket = "tv-test-bucket" }
""")

TINY_PNG = (
    b"\x89PNG\r\n\x1a\n"
    b"\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01"
    b"\x08\x02\x00\x00\x00\x90wS\xde\x00\x00\x00\x0cIDATx"
    b"\x9cc\xf8\x0f\x00\x00\x01\x01\x00\x05\x18\xd8N\x00"
    b"\x00\x00\x00IEND\xaeB`\x82"
)


# ── Unit tests: terravision_runner.py ──────────────────────────


class TestGenerateDiagramUnit:
    """Direct tests on generate_diagram()."""

    def test_returns_error_when_dir_missing(self, tmp_path: Path):
        missing = tmp_path / "nope"
        result, err = generate_diagram(missing)
        assert result is None
        assert "Not a directory" in err

    def test_returns_error_when_binary_missing(self, tmp_path: Path):
        (tmp_path / "main.tf").write_text(SAMPLE_TF)
        with patch("app.services.terravision_runner.shutil.which", return_value=None):
            result, err = generate_diagram(tmp_path)
        assert result is None
        assert "not found" in err

    def test_returns_error_when_no_tf_files(self, tmp_path: Path):
        (tmp_path / "readme.md").write_text("# hello")
        with patch("app.services.terravision_runner.shutil.which", return_value="/usr/bin/terravision"):
            result, err = generate_diagram(tmp_path)
        assert result is None
        assert "No .tf files" in err

    def test_returns_error_on_timeout(self, tmp_path: Path):
        (tmp_path / "main.tf").write_text(SAMPLE_TF)
        with (
            patch("app.services.terravision_runner.shutil.which", return_value="/usr/bin/terravision"),
            patch(
                "app.services.terravision_runner.subprocess.run",
                side_effect=subprocess.TimeoutExpired(cmd="terravision", timeout=90),
            ),
        ):
            result, err = generate_diagram(tmp_path)
        assert result is None
        assert "timed out" in err

    def test_returns_error_on_nonzero_exit(self, tmp_path: Path):
        (tmp_path / "main.tf").write_text(SAMPLE_TF)
        proc = MagicMock(returncode=1, stderr="some error", stdout="")
        with (
            patch("app.services.terravision_runner.shutil.which", return_value="/usr/bin/terravision"),
            patch("app.services.terravision_runner.subprocess.run", return_value=proc),
        ):
            result, err = generate_diagram(tmp_path)
        assert result is None
        assert "failed" in err.lower()

    def test_returns_error_when_no_output_image(self, tmp_path: Path):
        (tmp_path / "main.tf").write_text(SAMPLE_TF)
        proc = MagicMock(returncode=0, stderr="", stdout="")
        with (
            patch("app.services.terravision_runner.shutil.which", return_value="/usr/bin/terravision"),
            patch("app.services.terravision_runner.subprocess.run", return_value=proc),
        ):
            result, err = generate_diagram(tmp_path)
        assert result is None
        assert "no output image" in err.lower()

    def test_success_returns_base64_data_uri(self, tmp_path: Path):
        (tmp_path / "main.tf").write_text(SAMPLE_TF)
        output_png = tmp_path / "architecture.png"
        output_png.write_bytes(TINY_PNG)

        proc = MagicMock(returncode=0, stderr="", stdout="")
        with (
            patch("app.services.terravision_runner.shutil.which", return_value="/usr/bin/terravision"),
            patch("app.services.terravision_runner.subprocess.run", return_value=proc),
        ):
            result, err = generate_diagram(tmp_path)

        assert err is None
        assert result is not None
        assert result.startswith("data:image/png;base64,")
        raw_b64 = result.split(",", 1)[1]
        decoded = base64.b64decode(raw_b64)
        assert decoded == TINY_PNG

    def test_success_picks_up_alternative_filename(self, tmp_path: Path):
        """If terravision writes an unexpected filename, we still find it."""
        (tmp_path / "main.tf").write_text(SAMPLE_TF)
        (tmp_path / "diagram_output.png").write_bytes(TINY_PNG)

        proc = MagicMock(returncode=0, stderr="", stdout="")
        with (
            patch("app.services.terravision_runner.shutil.which", return_value="/usr/bin/terravision"),
            patch("app.services.terravision_runner.subprocess.run", return_value=proc),
        ):
            result, err = generate_diagram(tmp_path)

        assert err is None
        assert result is not None
        assert result.startswith("data:image/png;base64,")


# ── Schema tests ───────────────────────────────────────────────


class TestSchemaFields:
    """Verify the new fields exist on response models."""

    def test_artifact_has_generated_diagram(self):
        from app.models.schemas import ArtifactResponse
        fields = ArtifactResponse.model_fields
        assert "generated_diagram" in fields
        assert fields["generated_diagram"].default is None

    def test_tool_availability_has_terravision(self):
        from app.models.schemas import ToolAvailability
        t = ToolAvailability()
        assert hasattr(t, "terravision")
        assert t.terravision is False


# ── API / preflight tests ─────────────────────────────────────


class TestPreflightTerravision:
    """Verify preflight reports terravision status."""

    def test_preflight_includes_terravision(self):
        r = client.get("/api/v1/preflight")
        assert r.status_code == 200
        data = r.json()
        assert "terravision" in data["tools"]
        assert isinstance(data["tools"]["terravision"], bool)


# ── Pipeline integration (mocked) ─────────────────────────────


class TestPipelineIntegration:
    """Verify the pipeline calls terravision and flows the result to ArtifactResponse."""

    def test_pipeline_graceful_when_tv_missing(self, tmp_path: Path):
        """When terravision is absent the pipeline should still complete."""
        from app.models.schemas import ArtifactResponse
        from app.services.analysis_pipeline import _sync_run

        tf_content = SAMPLE_TF.encode()
        uploaded = [("main.tf", tf_content)]

        with (
            patch("app.services.analysis_pipeline.run_terravision") as mock_tv,
            patch("app.services.analysis_pipeline.run_checkov", return_value=([], None)),
            patch("app.services.analysis_pipeline.run_infracost") as mock_ic,
            patch("app.services.analysis_pipeline.synthesize_review") as mock_synth,
            patch("app.services.analysis_pipeline.generate_remediations", return_value=[]),
            patch("app.services.analysis_pipeline._estimate_post_remediation_cost", return_value=None),
        ):
            mock_tv.return_value = (None, "terravision executable not found")

            from app.models.schemas import CostReport, PillarScores, PillarRadar
            mock_ic.return_value = (CostReport(), None)
            mock_synth.return_value = (
                PillarScores(
                    operational_excellence=80, security=70, reliability=60,
                    performance_efficiency=75, cost_optimization=65, sustainability=55,
                ),
                PillarRadar(
                    labels=["OE", "SEC", "REL", "PE", "CO", "SUS"],
                    values=[80, 70, 60, 75, 65, 55],
                ),
                [],
                [],
            )

            result = _sync_run(
                work=tmp_path,
                uploaded=uploaded,
                metadata={},
                progress=lambda stage, pct: None,
            )

        assert isinstance(result, ArtifactResponse)
        assert result.generated_diagram is None
        tv_warnings = [e for e in result.errors if e.code == "TERRAVISION_WARNING"]
        assert len(tv_warnings) == 0, "Missing-binary is suppressed, not a warning"

    def test_pipeline_includes_diagram_when_tv_succeeds(self, tmp_path: Path):
        """When terravision succeeds the base64 flows into the response."""
        from app.models.schemas import ArtifactResponse
        from app.services.analysis_pipeline import _sync_run

        tf_content = SAMPLE_TF.encode()
        uploaded = [("main.tf", tf_content)]
        fake_data_uri = "data:image/png;base64,iVBORw0KGgo="

        with (
            patch("app.services.analysis_pipeline.run_terravision") as mock_tv,
            patch("app.services.analysis_pipeline.run_checkov", return_value=([], None)),
            patch("app.services.analysis_pipeline.run_infracost") as mock_ic,
            patch("app.services.analysis_pipeline.synthesize_review") as mock_synth,
            patch("app.services.analysis_pipeline.generate_remediations", return_value=[]),
            patch("app.services.analysis_pipeline._estimate_post_remediation_cost", return_value=None),
        ):
            mock_tv.return_value = (fake_data_uri, None)

            from app.models.schemas import CostReport, PillarScores, PillarRadar
            mock_ic.return_value = (CostReport(), None)
            mock_synth.return_value = (
                PillarScores(
                    operational_excellence=80, security=70, reliability=60,
                    performance_efficiency=75, cost_optimization=65, sustainability=55,
                ),
                PillarRadar(
                    labels=["OE", "SEC", "REL", "PE", "CO", "SUS"],
                    values=[80, 70, 60, 75, 65, 55],
                ),
                [],
                [],
            )

            result = _sync_run(
                work=tmp_path,
                uploaded=uploaded,
                metadata={},
                progress=lambda stage, pct: None,
            )

        assert isinstance(result, ArtifactResponse)
        assert result.generated_diagram == fake_data_uri
