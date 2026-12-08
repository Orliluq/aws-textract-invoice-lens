"""AWS Lambda entrypoint for Invoice Lens HTTP API endpoints."""

import json
import logging
import os
from typing import Any

import boto3
from botocore.config import Config
from botocore.exceptions import ClientError

from response import error_response, json_response
from textract_service import analyze_document_sync
from upload_service import (
    create_presigned_upload,
    create_preview_url,
    delete_document_objects,
    find_source_object,
    load_extraction_result,
    save_extraction_result,
)
from validators import ValidationError, validate_document_id, validate_upload_request

logger = logging.getLogger(__name__)
logger.setLevel(logging.INFO)

_s3_client: Any = None
_textract_client: Any = None


def _get_s3_client() -> Any:
    global _s3_client
    if _s3_client is None:
        region = os.environ.get("AWS_REGION") or os.environ.get("AWS_DEFAULT_REGION") or "us-east-2"
        _s3_client = boto3.client(
            "s3",
            region_name=region,
            endpoint_url=f"https://s3.{region}.amazonaws.com",
            config=Config(s3={"addressing_style": "virtual"}, signature_version="s3v4"),
        )
    return _s3_client


def _get_textract_client() -> Any:
    global _textract_client
    if _textract_client is None:
        _textract_client = boto3.client("textract")
    return _textract_client


def _extract_user_sub(event: dict[str, Any]) -> str:
    """Read authenticated Cognito user sub from API Gateway HTTP API JWT context."""
    claims = (
        event.get("requestContext", {})
        .get("authorizer", {})
        .get("jwt", {})
        .get("claims", {})
    )
    sub = claims.get("sub")
    if not sub or not isinstance(sub, str):
        raise ValidationError("UNAUTHORIZED", "Authenticated user identity is missing.", 401)
    return sub


def _parse_json_body(event: dict[str, Any]) -> dict[str, Any]:
    raw_body = event.get("body")
    if not raw_body:
        return {}
    if event.get("isBase64Encoded"):
        raise ValidationError("INVALID_PAYLOAD", "Base64-encoded JSON body is not supported.")
    try:
        parsed = json.loads(raw_body)
    except json.JSONDecodeError as exc:
        raise ValidationError("INVALID_JSON", "Request body contains malformed JSON.") from exc
    if not isinstance(parsed, dict):
        raise ValidationError("INVALID_PAYLOAD", "Request body must be a JSON object.")
    return parsed


def _extract_origin(event: dict[str, Any]) -> str | None:
    headers = event.get("headers") or {}
    if not isinstance(headers, dict):
        return None
    for key, value in headers.items():
        if isinstance(key, str) and key.lower() == "origin" and isinstance(value, str):
            return value
    return None


def lambda_handler(
    event: dict[str, Any],
    context: Any = None,
    s3_client: Any = None,
    textract_client: Any = None,
) -> dict[str, Any]:
    """Dispatch API Gateway HTTP API v2 routes for Invoice Lens."""
    request_origin = _extract_origin(event)
    bucket_name = os.environ.get("DOCUMENTS_BUCKET", "")
    if not bucket_name:
        logger.error("DOCUMENTS_BUCKET environment variable is not configured.")
        return error_response(
            500,
            "SERVER_MISCONFIGURED",
            "Storage bucket is not configured.",
            request_origin=request_origin,
        )

    s3 = s3_client or _get_s3_client()
    textract = textract_client or _get_textract_client()

    route_key = event.get("routeKey") or ""
    path_params = event.get("pathParameters") or {}

    try:
        user_sub = _extract_user_sub(event)

        if route_key == "POST /documents/upload-url":
            payload = _parse_json_body(event)
            upload_req = validate_upload_request(payload)
            result = create_presigned_upload(
                s3_client=s3,
                bucket_name=bucket_name,
                user_sub=user_sub,
                upload_req=upload_req,
            )
            logger.info("Generated upload URL for documentId=%s", result["documentId"])
            return json_response(201, result, request_origin=request_origin)

        if route_key == "POST /documents/{id}/analyze":
            document_id = validate_document_id(path_params.get("id"))
            source_meta = find_source_object(s3, bucket_name, user_sub, document_id)
            extraction = analyze_document_sync(
                s3_client=s3,
                textract_client=textract,
                bucket_name=bucket_name,
                document_id=document_id,
                source_meta=source_meta,
            )
            save_extraction_result(s3, bucket_name, user_sub, document_id, extraction)
            extraction["previewUrl"] = create_preview_url(s3, bucket_name, source_meta["key"])
            logger.info("Completed AnalyzeExpense for documentId=%s", document_id)
            return json_response(200, extraction, request_origin=request_origin)

        if route_key == "GET /documents/{id}":
            document_id = validate_document_id(path_params.get("id"))
            source_meta = find_source_object(s3, bucket_name, user_sub, document_id)
            preview_url = create_preview_url(s3, bucket_name, source_meta["key"])
            cached = load_extraction_result(s3, bucket_name, user_sub, document_id)
            if cached is not None:
                cached["previewUrl"] = preview_url
                return json_response(200, cached, request_origin=request_origin)
            return json_response(
                200,
                {
                    "documentId": document_id,
                    "status": "UPLOADED",
                    "contentType": source_meta["contentType"],
                    "previewUrl": preview_url,
                },
                request_origin=request_origin,
            )

        if route_key == "DELETE /documents/{id}":
            document_id = validate_document_id(path_params.get("id"))
            deleted_count = delete_document_objects(s3, bucket_name, user_sub, document_id)
            logger.info("Deleted documentId=%s objects=%d", document_id, deleted_count)
            return json_response(
                200,
                {
                    "documentId": document_id,
                    "deleted": True,
                    "deletedObjects": deleted_count,
                },
                request_origin=request_origin,
            )

        return error_response(
            404,
            "ROUTE_NOT_FOUND",
            "Requested route does not exist.",
            request_origin=request_origin,
        )

    except ValidationError as exc:
        logger.warning("Validation error route=%s code=%s", route_key, exc.code)
        return error_response(
            exc.status_code,
            exc.code,
            exc.message,
            request_origin=request_origin,
        )
    except ClientError as exc:
        error_code = exc.response.get("Error", {}).get("Code", "AWS_CLIENT_ERROR")
        logger.error("AWS ClientError route=%s code=%s", route_key, error_code)
        return error_response(
            502,
            "UPSTREAM_AWS_ERROR",
            "Upstream AWS service request failed.",
            request_origin=request_origin,
        )
