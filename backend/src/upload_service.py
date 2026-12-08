"""S3 document storage, presigned URL generation, and session state helpers."""

import json
import uuid
from typing import Any

from validators import EXTENSION_TO_CONTENT_TYPE, UploadRequest, ValidationError

PRESIGNED_PUT_EXPIRES_SECONDS = 300
PRESIGNED_GET_EXPIRES_SECONDS = 900


def build_user_prefix(user_sub: str, document_id: str) -> str:
    """Build an isolated S3 prefix owned exclusively by the authenticated Cognito user."""
    return f"users/{user_sub}/{document_id}/"


def create_presigned_upload(
    s3_client: Any,
    bucket_name: str,
    user_sub: str,
    upload_req: UploadRequest,
    expires_in: int = PRESIGNED_PUT_EXPIRES_SECONDS,
) -> dict[str, Any]:
    """Create a document ID and short-lived presigned PUT URL scoped to the user prefix."""
    document_id = str(uuid.uuid4())
    prefix = build_user_prefix(user_sub, document_id)
    object_key = f"{prefix}source.{upload_req.extension}"

    upload_url = s3_client.generate_presigned_url(
        ClientMethod="put_object",
        Params={
            "Bucket": bucket_name,
            "Key": object_key,
            "ContentType": upload_req.content_type,
        },
        ExpiresIn=expires_in,
    )

    return {
        "documentId": document_id,
        "uploadUrl": upload_url,
        "expiresInSeconds": expires_in,
        "requiredHeaders": {
            "Content-Type": upload_req.content_type,
        },
        "metadata": {
            "filename": upload_req.filename,
            "contentType": upload_req.content_type,
            "fileSizeBytes": upload_req.file_size_bytes,
        },
    }


def find_source_object(
    s3_client: Any,
    bucket_name: str,
    user_sub: str,
    document_id: str,
) -> dict[str, Any]:
    """Locate the uploaded source document under the user's prefix in S3."""
    prefix = f"{build_user_prefix(user_sub, document_id)}source."
    listed = s3_client.list_objects_v2(
        Bucket=bucket_name,
        Prefix=prefix,
        MaxKeys=2,
    )
    contents = listed.get("Contents") or []
    if not contents:
        raise ValidationError(
            "DOCUMENT_NOT_FOUND",
            "Document was not found for the current user.",
            404,
        )

    source_key = contents[0]["Key"]
    head = s3_client.head_object(Bucket=bucket_name, Key=source_key)
    ext = source_key.rsplit(".", 1)[-1].lower() if "." in source_key else ""
    content_type = head.get("ContentType") or EXTENSION_TO_CONTENT_TYPE.get(ext, "")

    return {
        "key": source_key,
        "contentType": content_type,
        "contentLength": int(head.get("ContentLength", 0)),
        "filename": f"invoice.{ext}" if ext else "invoice",
    }


def create_preview_url(
    s3_client: Any,
    bucket_name: str,
    object_key: str,
    expires_in: int = PRESIGNED_GET_EXPIRES_SECONDS,
) -> str:
    """Generate a short-lived presigned GET URL so the UI can preview the document."""
    return s3_client.generate_presigned_url(
        ClientMethod="get_object",
        Params={
            "Bucket": bucket_name,
            "Key": object_key,
        },
        ExpiresIn=expires_in,
    )


def save_extraction_result(
    s3_client: Any,
    bucket_name: str,
    user_sub: str,
    document_id: str,
    payload: dict[str, Any],
) -> None:
    """Persist normalized extraction JSON for session retrieval via GET /documents/{id}."""
    key = f"{build_user_prefix(user_sub, document_id)}extraction.json"
    s3_client.put_object(
        Bucket=bucket_name,
        Key=key,
        Body=json.dumps(payload, ensure_ascii=False).encode("utf-8"),
        ContentType="application/json",
    )


def load_extraction_result(
    s3_client: Any,
    bucket_name: str,
    user_sub: str,
    document_id: str,
) -> dict[str, Any] | None:
    """Load cached session extraction JSON if it exists."""
    key = f"{build_user_prefix(user_sub, document_id)}extraction.json"
    try:
        response = s3_client.get_object(Bucket=bucket_name, Key=key)
    except s3_client.exceptions.NoSuchKey:
        return None
    raw = response["Body"].read().decode("utf-8")
    return json.loads(raw)


def delete_document_objects(
    s3_client: Any,
    bucket_name: str,
    user_sub: str,
    document_id: str,
) -> int:
    """Delete all temporary S3 objects associated with a user's document."""
    prefix = build_user_prefix(user_sub, document_id)
    listed = s3_client.list_objects_v2(Bucket=bucket_name, Prefix=prefix)
    contents = listed.get("Contents") or []
    if not contents:
        raise ValidationError(
            "DOCUMENT_NOT_FOUND",
            "Document was not found for deletion.",
            404,
        )

    objects_to_delete = [{"Key": item["Key"]} for item in contents]
    s3_client.delete_objects(
        Bucket=bucket_name,
        Delete={"Objects": objects_to_delete, "Quiet": True},
    )
    return len(objects_to_delete)
