"""Unit tests for S3 presigned URL and user-scoped object management."""

import pytest

from .fakes import FakeS3Client
from upload_service import (
    create_presigned_upload,
    delete_document_objects,
    find_source_object,
    load_extraction_result,
    save_extraction_result,
)
from validators import UploadRequest, ValidationError


def test_create_presigned_upload_scopes_key_to_user_sub() -> None:
    s3 = FakeS3Client()
    req = UploadRequest(
        filename="receipt.png",
        content_type="image/png",
        extension="png",
        file_size_bytes=512,
    )
    res = create_presigned_upload(s3, "my-bucket", "user-123", req)

    assert res["expiresInSeconds"] == 300
    assert res["requiredHeaders"]["Content-Type"] == "image/png"
    key = s3.presigned_calls[0]["params"]["Key"]
    assert key == f"users/user-123/{res['documentId']}/source.png"


def test_save_load_and_delete_document_lifecycle() -> None:
    s3 = FakeS3Client()
    doc_id = "550e8400-e29b-41d4-a716-446655440000"
    s3.put_object(
        Bucket="my-bucket",
        Key=f"users/user-1/{doc_id}/source.pdf",
        Body=b"%PDF-1.4\n1 0 obj << /Type /Page >> endobj",
        ContentType="application/pdf",
    )

    meta = find_source_object(s3, "my-bucket", "user-1", doc_id)
    assert meta["contentType"] == "application/pdf"

    save_extraction_result(s3, "my-bucket", "user-1", doc_id, {"documentId": doc_id})
    loaded = load_extraction_result(s3, "my-bucket", "user-1", doc_id)
    assert loaded == {"documentId": doc_id}

    deleted = delete_document_objects(s3, "my-bucket", "user-1", doc_id)
    assert deleted == 2

    with pytest.raises(ValidationError) as exc:
        find_source_object(s3, "my-bucket", "user-1", doc_id)
    assert exc.value.code == "DOCUMENT_NOT_FOUND"
    assert exc.value.status_code == 404
