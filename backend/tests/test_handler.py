"""End-to-end Lambda handler tests for all API Gateway HTTP API routes."""

import json
import os

from handler import lambda_handler
from .fakes import FakeS3Client, FakeTextractClient


def _auth_event(
    route_key: str,
    body: dict | None = None,
    path_params: dict | None = None,
    sub: str = "cognito-sub-001",
) -> dict:
    return {
        "routeKey": route_key,
        "pathParameters": path_params or {},
        "body": json.dumps(body) if body is not None else None,
        "requestContext": {
            "authorizer": {
                "jwt": {
                    "claims": {"sub": sub},
                }
            }
        },
    }


def test_full_document_session_lifecycle(monkeypatch) -> None:
    monkeypatch.setenv("DOCUMENTS_BUCKET", "invoice-lens-test")
    monkeypatch.setenv("ALLOWED_ORIGIN", "http://localhost:3000")

    s3 = FakeS3Client()
    textract = FakeTextractClient(
        response={
            "ExpenseDocuments": [
                {
                    "SummaryFields": [
                        {
                            "Type": {"Text": "VENDOR_NAME"},
                            "ValueDetection": {"Text": "ACME Solutions", "Confidence": 99.2},
                        },
                        {
                            "Type": {"Text": "TOTAL"},
                            "ValueDetection": {"Text": "290.00", "Confidence": 99.0},
                            "Currency": {"Code": "USD"},
                        },
                    ],
                    "LineItemGroups": [],
                }
            ]
        }
    )

    # 1. Request presigned upload URL
    upload_resp = lambda_handler(
        _auth_event(
            "POST /documents/upload-url",
            body={
                "filename": "acme.png",
                "contentType": "image/png",
                "fileSizeBytes": 1024,
            },
        ),
        s3_client=s3,
        textract_client=textract,
    )
    assert upload_resp["statusCode"] == 201
    upload_body = json.loads(upload_resp["body"])
    doc_id = upload_body["documentId"]

    # Simulate direct browser PUT to S3
    s3.put_object(
        Bucket="invoice-lens-test",
        Key=f"users/cognito-sub-001/{doc_id}/source.png",
        Body=b"\x89PNG\r\n\x1a\nmock-image",
        ContentType="image/png",
    )

    # 2. Analyze uploaded single-page invoice
    analyze_resp = lambda_handler(
        _auth_event("POST /documents/{id}/analyze", path_params={"id": doc_id}),
        s3_client=s3,
        textract_client=textract,
    )
    assert analyze_resp["statusCode"] == 200
    analyze_body = json.loads(analyze_resp["body"])
    assert analyze_body["documentId"] == doc_id
    assert analyze_body["previewUrl"].startswith("https://example-s3.local/")
    assert analyze_body["humanReview"]["autoPaymentApproved"] is False

    # 3. Retrieve cached extraction during session
    get_resp = lambda_handler(
        _auth_event("GET /documents/{id}", path_params={"id": doc_id}),
        s3_client=s3,
        textract_client=textract,
    )
    assert get_resp["statusCode"] == 200
    assert json.loads(get_resp["body"])["currency"] == "USD"

    # 4. Cross-user access must be rejected with 404
    other_user_resp = lambda_handler(
        _auth_event(
            "GET /documents/{id}",
            path_params={"id": doc_id},
            sub="other-user-999",
        ),
        s3_client=s3,
        textract_client=textract,
    )
    assert other_user_resp["statusCode"] == 404

    # 5. Delete temporary document
    del_resp = lambda_handler(
        _auth_event("DELETE /documents/{id}", path_params={"id": doc_id}),
        s3_client=s3,
        textract_client=textract,
    )
    assert del_resp["statusCode"] == 200
    assert json.loads(del_resp["body"])["deleted"] is True


def test_missing_jwt_claims_returns_401(monkeypatch) -> None:
    monkeypatch.setenv("DOCUMENTS_BUCKET", "invoice-lens-test")
    resp = lambda_handler(
        {"routeKey": "POST /documents/upload-url", "body": "{}"},
        s3_client=FakeS3Client(),
        textract_client=FakeTextractClient(),
    )
    assert resp["statusCode"] == 401
    assert json.loads(resp["body"])["error"]["code"] == "UNAUTHORIZED"


def test_multi_origin_cors_matches_amplify_and_localhost(monkeypatch) -> None:
    monkeypatch.setenv("DOCUMENTS_BUCKET", "invoice-lens-test")
    monkeypatch.setenv(
        "ALLOWED_ORIGINS",
        "http://localhost:3000,https://main.d3kjc8uc9tf921.amplifyapp.com",
    )
    event = _auth_event(
        "POST /documents/upload-url",
        body={
            "filename": "acme.png",
            "contentType": "image/png",
            "fileSizeBytes": 1024,
        },
    )
    event["headers"] = {"Origin": "https://main.d3kjc8uc9tf921.amplifyapp.com"}

    resp = lambda_handler(
        event,
        s3_client=FakeS3Client(),
        textract_client=FakeTextractClient(),
    )
    assert resp["statusCode"] == 201
    assert (
        resp["headers"]["Access-Control-Allow-Origin"]
        == "https://main.d3kjc8uc9tf921.amplifyapp.com"
    )
