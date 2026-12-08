"""HTTP response helpers for API Gateway HTTP API v2 Lambda proxy integration."""

import json
import os
from typing import Any


def _cors_headers() -> dict[str, str]:
    allowed_origin = os.environ.get("ALLOWED_ORIGIN", "*")
    return {
        "Content-Type": "application/json",
        "Access-Control-Allow-Origin": allowed_origin,
        "Access-Control-Allow-Headers": "Authorization,Content-Type",
        "Access-Control-Allow-Methods": "GET,POST,DELETE,OPTIONS",
        "Cache-Control": "no-store",
    }


def json_response(status_code: int, payload: dict[str, Any]) -> dict[str, Any]:
    """Build a valid API Gateway HTTP API v2 JSON response."""
    return {
        "statusCode": status_code,
        "headers": _cors_headers(),
        "body": json.dumps(payload, ensure_ascii=False),
    }


def error_response(
    status_code: int,
    code: str,
    message: str,
    details: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Build a structured JSON error payload without exposing internal stack traces."""
    error_body: dict[str, Any] = {
        "error": {
            "code": code,
            "message": message,
        }
    }
    if details:
        error_body["error"]["details"] = details
    return json_response(status_code, error_body)
