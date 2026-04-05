"""Vision analysis for architecture diagrams via OpenAI-compatible API (primary) or Gemini SDK (fallback)."""

from __future__ import annotations

import base64
import json
import logging
import mimetypes
import re
from pathlib import Path
from typing import Any

import httpx

from app.core.config import get_settings

logger = logging.getLogger(__name__)

VISION_PROMPT = """Analyze this cloud architecture diagram. Return ONLY valid JSON:
{
  "components": ["list of AWS or cloud components you recognize"],
  "notes": "1-3 sentences on data flows, risks, or gaps relevant to a Well-Architected review"
}
No markdown."""


def analyze_diagram(image_path: Path) -> tuple[dict[str, Any], str | None]:
    """
    Analyze an architecture diagram image. Tries the OpenAI-compatible
    vision API first (VISION_API_KEY), then falls back to the Gemini SDK.
    Returns (structured dict, optional error string).
    """
    settings = get_settings()

    if settings.vision_api_key:
        result, err = _analyze_via_openai_compat(image_path, settings)
        if err is None:
            return result, None
        logger.warning("OpenAI-compat vision failed (%s), trying Gemini SDK fallback", err)

    if settings.gemini_api_key:
        return _analyze_via_gemini_sdk(image_path, settings)

    return _heuristic_fallback(image_path), "No vision API key configured (VISION_API_KEY or GEMINI_API_KEY)"


def _analyze_via_openai_compat(
    image_path: Path, settings: Any,
) -> tuple[dict[str, Any], str | None]:
    """Call the OpenAI-compatible chat/completions endpoint with a base64 image."""
    try:
        img_bytes = image_path.read_bytes()
        mime = mimetypes.guess_type(image_path.name)[0] or "image/png"
        b64 = base64.b64encode(img_bytes).decode("ascii")
        data_uri = f"data:{mime};base64,{b64}"

        payload = {
            "model": settings.vision_model,
            "max_tokens": 2048,
            "messages": [
                {
                    "role": "user",
                    "content": [
                        {"type": "text", "text": VISION_PROMPT},
                        {"type": "image_url", "image_url": {"url": data_uri}},
                    ],
                }
            ],
        }

        with httpx.Client(timeout=60) as client:
            resp = client.post(
                f"{settings.vision_api_base.rstrip('/')}/chat/completions",
                headers={
                    "Authorization": f"Bearer {settings.vision_api_key}",
                    "Content-Type": "application/json",
                },
                json=payload,
            )
            resp.raise_for_status()

        body = resp.json()
        text = body["choices"][0]["message"]["content"].strip()
        data = _extract_json(text)
        if data:
            return data, None
        return {"components": [], "notes": text[:2000]}, None

    except Exception as e:
        logger.exception("OpenAI-compat vision call failed: %s", e)
        return _heuristic_fallback(image_path), str(e)


def _analyze_via_gemini_sdk(
    image_path: Path, settings: Any,
) -> tuple[dict[str, Any], str | None]:
    """Legacy path: use google-generativeai SDK directly."""
    try:
        import google.generativeai as genai  # type: ignore[import-untyped]
        from io import BytesIO
        from PIL import Image

        genai.configure(api_key=settings.gemini_api_key)
        model = genai.GenerativeModel(settings.gemini_vision_model)

        img_data = image_path.read_bytes()
        pil_image = Image.open(BytesIO(img_data))
        resp = model.generate_content([pil_image, VISION_PROMPT])
        text = (resp.text or "").strip()
        data = _extract_json(text)
        if data:
            return data, None
        return {"components": [], "notes": text[:2000]}, None

    except Exception as e:
        logger.exception("Gemini SDK vision failed: %s", e)
        return _heuristic_fallback(image_path), str(e)


def _extract_json(text: str) -> dict[str, Any] | None:
    m = re.search(r"\{[\s\S]*\}", text)
    if not m:
        return None
    try:
        return json.loads(m.group(0))
    except json.JSONDecodeError:
        return None


def _heuristic_fallback(image_path: Path) -> dict[str, Any]:
    """When no vision API is available, return a minimal placeholder."""
    return {
        "components": [],
        "notes": f"Diagram uploaded ({image_path.name}). Configure VISION_API_KEY or GEMINI_API_KEY for analysis.",
    }
