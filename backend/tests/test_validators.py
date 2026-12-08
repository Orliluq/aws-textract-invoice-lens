"""Unit tests for input, file signature, and Stage 1 PDF constraint validators."""

import pytest

from validators import (
    MAX_FILE_SIZE_BYTES,
    ValidationError,
    sanitize_filename,
    validate_document_bytes_for_sync_textract,
    validate_document_id,
    validate_upload_request,
)


def test_validate_upload_request_accepts_supported_types() -> None:
    req = validate_upload_request(
        {
            "filename": "acme-invoice.pdf",
            "contentType": "application/pdf",
            "fileSizeBytes": 2048,
        }
    )
    assert req.filename == "acme-invoice.pdf"
    assert req.content_type == "application/pdf"
    assert req.extension == "pdf"
    assert req.file_size_bytes == 2048


def test_validate_upload_request_rejects_unsupported_mime() -> None:
    with pytest.raises(ValidationError) as exc:
        validate_upload_request(
            {
                "filename": "notes.txt",
                "contentType": "text/plain",
                "fileSizeBytes": 120,
            }
        )
    assert exc.value.code == "UNSUPPORTED_MEDIA_TYPE"
    assert exc.value.status_code == 415


def test_validate_upload_request_rejects_oversized_file() -> None:
    with pytest.raises(ValidationError) as exc:
        validate_upload_request(
            {
                "filename": "huge.png",
                "contentType": "image/png",
                "fileSizeBytes": MAX_FILE_SIZE_BYTES + 1,
            }
        )
    assert exc.value.code == "FILE_TOO_LARGE"
    assert exc.value.status_code == 413


def test_sanitize_filename_strips_path_traversal() -> None:
    assert sanitize_filename("../../etc/passwd") == "passwd"
    assert sanitize_filename("   ") == "invoice"


def test_validate_document_id_requires_uuidv4() -> None:
    valid = "550e8400-e29b-41d4-a716-446655440000"
    assert validate_document_id(valid) == valid

    with pytest.raises(ValidationError) as exc:
        validate_document_id("not-a-uuid")
    assert exc.value.code == "INVALID_DOCUMENT_ID"


def test_validate_pdf_rejects_encrypted_pdf() -> None:
    encrypted_pdf = b"%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\n/Encrypt 2 0 R\n%%EOF"
    with pytest.raises(ValidationError) as exc:
        validate_document_bytes_for_sync_textract("application/pdf", encrypted_pdf)
    assert exc.value.code == "ENCRYPTED_PDF_NOT_SUPPORTED"


def test_validate_pdf_rejects_multipage_pdf_in_stage_1() -> None:
    multipage_pdf = (
        b"%PDF-1.4\n"
        b"1 0 obj << /Type /Pages /Count 2 >> endobj\n"
        b"2 0 obj << /Type /Page >> endobj\n"
        b"3 0 obj << /Type /Page >> endobj\n"
        b"%%EOF"
    )
    with pytest.raises(ValidationError) as exc:
        validate_document_bytes_for_sync_textract("application/pdf", multipage_pdf)
    assert exc.value.code == "MULTIPAGE_NOT_SUPPORTED_IN_MVP"


def test_validate_png_and_jpeg_signatures() -> None:
    validate_document_bytes_for_sync_textract("image/png", b"\x89PNG\r\n\x1a\nrest")
    validate_document_bytes_for_sync_textract("image/jpeg", b"\xff\xd8\xff\xe0rest")

    with pytest.raises(ValidationError) as exc:
        validate_document_bytes_for_sync_textract("image/png", b"not-a-png")
    assert exc.value.code == "INVALID_PNG"
