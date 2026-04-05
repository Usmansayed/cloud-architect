"""Generate architecture diagrams from Terraform code using TerraVision CLI."""

from __future__ import annotations

import base64
import logging
import shutil
import subprocess
from pathlib import Path

from app.core.config import get_settings

logger = logging.getLogger(__name__)

SUPPORTED_OUTPUTS = (".png", ".svg")


def generate_diagram(workspace_path: Path) -> tuple[str | None, str | None]:
    """
    Run `terravision draw` against a Terraform workspace.

    Returns (base64_png | None, error_message | None).
    The base64 string includes the data-URI prefix so it can be embedded directly.
    """
    settings = get_settings()
    workspace_path = workspace_path.resolve()
    if not workspace_path.is_dir():
        return None, f"Not a directory: {workspace_path}"

    tv_bin = shutil.which("terravision")
    if not tv_bin:
        logger.info("terravision not found on PATH — skipping diagram generation")
        return None, "terravision executable not found"

    has_tf = any(workspace_path.rglob("*.tf"))
    if not has_tf:
        return None, "No .tf files found in workspace"

    output_path = workspace_path / "architecture.png"

    cmd = [
        tv_bin,
        "draw",
        "--source", str(workspace_path),
        "--output", str(output_path),
    ]

    try:
        proc = subprocess.run(
            cmd,
            capture_output=True,
            text=True,
            timeout=settings.terravision_timeout_sec,
            cwd=str(workspace_path),
        )
    except FileNotFoundError:
        logger.warning("terravision binary disappeared after which() check")
        return None, "terravision executable not found"
    except subprocess.TimeoutExpired:
        logger.warning("terravision timed out after %ds", settings.terravision_timeout_sec)
        return None, f"terravision timed out after {settings.terravision_timeout_sec}s"

    if proc.returncode != 0:
        stderr = (proc.stderr or proc.stdout or "")[:2000]
        logger.warning("terravision exit %d: %s", proc.returncode, stderr)
        return None, f"terravision failed (exit {proc.returncode}): {stderr[:200]}"

    if not output_path.exists():
        for candidate in workspace_path.iterdir():
            if candidate.suffix.lower() in SUPPORTED_OUTPUTS:
                output_path = candidate
                break
        else:
            logger.warning("terravision completed but no output image found")
            return None, "terravision produced no output image"

    try:
        img_bytes = output_path.read_bytes()
        if len(img_bytes) < 50:
            return None, "terravision output image is too small / corrupt"

        suffix = output_path.suffix.lower()
        mime = "image/svg+xml" if suffix == ".svg" else "image/png"
        b64 = base64.b64encode(img_bytes).decode("ascii")
        data_uri = f"data:{mime};base64,{b64}"

        logger.info(
            "terravision diagram generated: %s (%d KB)",
            output_path.name, len(img_bytes) // 1024,
        )
        return data_uri, None

    except Exception as e:
        logger.exception("Failed to read terravision output: %s", e)
        return None, f"Failed to read diagram: {e}"
