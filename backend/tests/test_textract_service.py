"""Unit tests for Textract AnalyzeExpense invocation and error handling."""

import pytest

from .fakes import FakeS3Client, FakeTextractClient, FakeTextractExceptions
from textract_service import analyze_document_sync
from validators import ValidationError


def test_analyze_document_sync_calls_textract_with_s3_object() -> None:
    s3 = FakeS3Client()
    doc_id = "550e8400-e29b-41d4-a716-446655440000"
    key = f"users/u1/{doc_id}/source.png"
    s3.put_object(
        Bucket="docs-bucket",
        Key=key,
        Body=b"\x89PNG\r\n\x1a\npayload",
        ContentType="image/png",
    )
    textract = FakeTextractClient(
        response={
            "ExpenseDocuments": [
                {
                    "SummaryFields": [
                        {
                            "Type": {"Text": "VENDOR_NAME"},
                            "ValueDetection": {"Text": "Northwind", "Confidence": 97.5},
                        }
                    ],
                    "LineItemGroups": [],
                }
            ]
        }
    )

    result = analyze_document_sync(
        s3_client=s3,
        textract_client=textract,
        bucket_name="docs-bucket",
        document_id=doc_id,
        source_meta={
            "key": key,
            "contentType": "image/png",
            "filename": "invoice.png",
        },
    )

    assert textract.calls == [{"S3Object": {"Bucket": "docs-bucket", "Name": key}}]
    assert result["summaryFields"][0]["value"] == "Northwind"
    assert result["humanReview"]["autoPaymentApproved"] is False


def test_analyze_document_sync_translates_unsupported_document_error() -> None:
    s3 = FakeS3Client()
    doc_id = "550e8400-e29b-41d4-a716-446655440000"
    key = f"users/u1/{doc_id}/source.png"
    s3.put_object(
        Bucket="docs-bucket",
        Key=key,
        Body=b"\x89PNG\r\n\x1a\npayload",
        ContentType="image/png",
    )
    textract = FakeTextractClient(
        error=FakeTextractExceptions.UnsupportedDocumentException("bad doc")
    )

    with pytest.raises(ValidationError) as exc:
        analyze_document_sync(
            s3_client=s3,
            textract_client=textract,
            bucket_name="docs-bucket",
            document_id=doc_id,
            source_meta={
                "key": key,
                "contentType": "image/png",
                "filename": "invoice.png",
            },
        )
    assert exc.value.code == "TEXTRACT_UNSUPPORTED_DOCUMENT"
    assert exc.value.status_code == 422
