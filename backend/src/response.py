"""HTTP response helpers for API Gateway HTTP API v2 Lambda proxy integration."""

import json
import os
from typing import Any


def _resolve_allowed_origin(request_origin: str | None) -> str:
    raw_list = os.environ.get("ALLOWED_ORIGINS", "")
    origins = [item.strip().rstrip("/") for item in raw_list.split(",") if item.strip()]
    fallback = os.environ.get("ALLOWED_ORIGIN", "*").strip().rstrip("/") or "*"

    if not origins and fallback != "*":
        origins = [fallback]

    if request_origin:
        normalized = request_origin.strip().rstrip("/")
        if normalized in origins:
            return normalized

    return origins[0] if origins else fallback


def _cors_headers(request_origin: str | None = None) -> dict[str, str]:
    allowed_origin = _resolve_allowed_origin(request_origin)
    return {
        "Content-Type": "application/json",
        "Access-Control-Allow-Origin": allowed_origin,
        "Access-Control-Allow-Headers": "Authorization,Content-Type",
        "Access-Control-Allow-Methods": "GET,POST,DELETE,OPTIONS",
        "Vary": "Origin",
        "Cache-Control": "no-store",
    }


def json_response(
    status_code: int,
    payload: dict[str, Any],
    request_origin: str | None = None,
) -> dict[str, Any]:
    """Build a valid API Gateway HTTP API v2 JSON response."""
    return {
        "statusCode": status_code,
        "headers": _cors_headers(request_origin),
        "body": json.dumps(payload, ensure_ascii=False),
    }


def error_response(
    status_code: int,
    code: str,
    message: str,
    details: dict[str, Any] | None = None,
    request_origin: str | None = None,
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
    return json_response(status_code, error_body, request_origin=request_origin)
