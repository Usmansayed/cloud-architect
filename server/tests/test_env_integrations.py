import json
import os
from pathlib import Path

import boto3
import pytest
from botocore.exceptions import NoCredentialsError
from dotenv import dotenv_values

from app.core.config import get_settings
from app.services.github_linker import clone_repo_to_workspace


def _env_or_none(value: str | None) -> str | None:
    if not value:
        return None
    v = value.strip()
    return v if v else None


def _read_env_key(key: str) -> str | None:
    # Prefer process env, then local .env file under server/.
    from_proc = os.getenv(key)
    if from_proc and from_proc.strip():
        return from_proc.strip()
    env_path = Path(__file__).resolve().parents[1] / ".env"
    if env_path.exists():
        vals = dotenv_values(env_path)
        raw = vals.get(key)
        if isinstance(raw, str) and raw.strip():
            return raw.strip()
    return None


def test_github_token_clone_smoke(tmp_path: Path):
    """
    Validates GitHub token by performing a shallow clone.

    Required env values:
    - GITHUB_TOKEN or github token passed as env-compatible variable in .env
    - GITHUB_TEST_REPO_URL (recommended; can be public or private)
    """
    settings = get_settings()
    repo_url = _read_env_key("GITHUB_TEST_REPO_URL") or _read_env_key("GITHUB_REPO_URL")
    token = _read_env_key("GITHUB_TOKEN")

    if not repo_url:
        pytest.skip("Set GITHUB_TEST_REPO_URL in .env to run GitHub clone smoke test")

    repo_path, err = clone_repo_to_workspace(repo_url, tmp_path / "gh-smoke", github_token=token)
    assert err is None, f"GitHub clone failed: {err}"
    assert repo_path is not None and repo_path.exists(), "Repository path not created"
    assert (repo_path / ".git").exists(), "Cloned directory does not look like a git repository"


def test_bedrock_invoke_smoke():
    """
    Validates Bedrock credentials with a minimal invoke_model call.

    Required env values:
    - AWS credentials/profile with bedrock-runtime access
    - BEDROCK_MODEL_ID
    - AWS_REGION
    """
    settings = get_settings()
    model_id = _env_or_none(settings.bedrock_model_id)
    region = _env_or_none(settings.aws_region)

    if not model_id or not region:
        pytest.skip("Set BEDROCK_MODEL_ID and AWS_REGION in .env")

    bearer = _read_env_key("AWS_BEARER_TOKEN_BEDROCK") or _read_env_key("AWS_BEDROCK_API")
    if bearer:
        # Bedrock API key / bearer-token mode for SDK auth chain.
        os.environ["AWS_BEARER_TOKEN_BEDROCK"] = bearer

    client_kwargs: dict[str, str] = {"region_name": region}
    if settings.aws_access_key_id and settings.aws_secret_access_key:
        client_kwargs["aws_access_key_id"] = settings.aws_access_key_id
        client_kwargs["aws_secret_access_key"] = settings.aws_secret_access_key

    client = boto3.client("bedrock-runtime", **client_kwargs)
    body = _build_bedrock_smoke_body(model_id)

    try:
        resp = client.invoke_model(
            modelId=model_id,
            body=json.dumps(body),
            contentType="application/json",
            accept="application/json",
        )
    except NoCredentialsError:
        if bearer:
            pytest.fail(
                "Bedrock bearer token was present but boto3 still reported no credentials; "
                "verify token validity/format and AWS SDK support in this environment."
            )
        pytest.skip("AWS credentials not available to boto3 (env/profile not configured)")
    payload = json.loads(resp["body"].read())
    text = _extract_bedrock_text(model_id, payload)
    assert text.strip(), "Bedrock response was empty"


def _build_bedrock_smoke_body(model_id: str) -> dict:
    mid = model_id.lower()
    if "anthropic.claude" in mid:
        return {
            "anthropic_version": "bedrock-2023-05-31",
            "max_tokens": 64,
            "system": "You are a health-check assistant.",
            "messages": [
                {"role": "user", "content": [{"type": "text", "text": "Reply with OK"}]},
            ],
        }
    if "amazon.nova" in mid:
        return {
            "inferenceConfig": {"max_new_tokens": 64},
            "messages": [
                {
                    "role": "user",
                    "content": [{"text": "Reply with OK"}],
                }
            ],
        }
    # Conservative generic fallback; many chat-style models accept this shape.
    return {
        "messages": [
            {"role": "user", "content": [{"text": "Reply with OK"}]},
        ],
    }


def _extract_bedrock_text(model_id: str, payload: dict) -> str:
    mid = model_id.lower()
    if "anthropic.claude" in mid:
        content = payload.get("content") or []
        return "".join(part.get("text", "") for part in content if isinstance(part, dict))
    if "amazon.nova" in mid:
        output = payload.get("output") or {}
        message = output.get("message") or {}
        content = message.get("content") or []
        return "".join(part.get("text", "") for part in content if isinstance(part, dict))
    # Generic fallback
    content = payload.get("content") or payload.get("output") or []
    if isinstance(content, list):
        return " ".join(str(x.get("text", "")) if isinstance(x, dict) else str(x) for x in content)
    return str(payload)

