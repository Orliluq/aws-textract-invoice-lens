"""Input and document validation rules for Invoice Lens."""

import re
import uuid
from dataclasses import dataclass

MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024  # 10 MB synchronous AnalyzeExpense limit

ALLOWED_CONTENT_TYPES: dict[str, str] = {
    "application/pdf": "pdf",
    "image/png": "png",
    "image/jpeg": "jpg",
}

EXTENSION_TO_CONTENT_TYPE: dict[str, str] = {
    "pdf": "application/pdf",
    "png": "image/png",
    "jpg": "image/jpeg",
    "jpeg": "image/jpeg",
}

_SAFE_FILENAME_RE = re.compile(r"[^A-Za-z0-9._-]+")
_PDF_ENCRYPT_RE = re.compile(rb"/Encrypt\b")
_PDF_PAGE_TYPE_RE = re.compile(rb"/Type\s*/Page\b(?!s)")


class ValidationError(ValueError):
    """Raised when client input or document constraints fail validation."""

    def __init__(self, code: str, message: str, status_code: int = 400) -> None:
        super().__init__(message)
        self.code = code
        self.message = message
        self.status_code = status_code


@dataclass(frozen=True)
class UploadRequest:
    """Validated upload initialization request."""

    filename: str
    content_type: str
    extension: str
    file_size_bytes: int


def sanitize_filename(raw_name: str) -> str:
    """Normalize a filename for safe display metadata (never used directly as an S3 key)."""
    trimmed = raw_name.strip().replace("\\", "/").split("/")[-1]
    cleaned = _SAFE_FILENAME_RE.sub("_", trimmed).strip("._")
    if not cleaned:
        return "invoice"
    return cleaned[:120]


def validate_document_id(document_id: str | None) -> str:
    """Validate that document_id is a canonical UUIDv4 string."""
    if not document_id or not isinstance(document_id, str):
        raise ValidationError("INVALID_DOCUMENT_ID", "Document ID is required.")
    try:
        parsed = uuid.UUID(document_id, version=4)
    except ValueError as exc:
        raise ValidationError("INVALID_DOCUMENT_ID", "Document ID must be a valid UUIDv4.") from exc
    if str(parsed) != document_id.lower():
        raise ValidationError("INVALID_DOCUMENT_ID", "Document ID format is invalid.")
    return str(parsed)


def validate_upload_request(payload: dict) -> UploadRequest:
    """Validate upload-url request body against supported MIME types and 10 MB limit."""
    if not isinstance(payload, dict):
        raise ValidationError("INVALID_PAYLOAD", "Request body must be a JSON object.")

    raw_filename = payload.get("filename")
    content_type = payload.get("contentType")
    file_size = payload.get("fileSizeBytes")

    if not isinstance(raw_filename, str) or not raw_filename.strip():
        raise ValidationError("INVALID_FILENAME", "A non-empty filename is required.")

    if not isinstance(content_type, str):
        raise ValidationError("UNSUPPORTED_MEDIA_TYPE", "contentType must be a string.", 415)

    normalized_ct = content_type.strip().lower()
    if normalized_ct not in ALLOWED_CONTENT_TYPES:
        raise ValidationError(
            "UNSUPPORTED_MEDIA_TYPE",
            "Only PDF, PNG, and JPEG documents are supported.",
            415,
        )

    if not isinstance(file_size, int) or isinstance(file_size, bool):
        raise ValidationError("INVALID_FILE_SIZE", "fileSizeBytes must be an integer.")

    if file_size <= 0:
        raise ValidationError("INVALID_FILE_SIZE", "File cannot be empty.")

    if file_size > MAX_FILE_SIZE_BYTES:
        raise ValidationError(
            "FILE_TOO_LARGE",
            f"File exceeds the {MAX_FILE_SIZE_BYTES // (1024 * 1024)} MB synchronous limit.",
            413,
        )

    return UploadRequest(
        filename=sanitize_filename(raw_filename),
        content_type=normalized_ct,
        extension=ALLOWED_CONTENT_TYPES[normalized_ct],
        file_size_bytes=file_size,
    )


def validate_document_bytes_for_sync_textract(content_type: str, data: bytes) -> None:
    """Verify file signatures and reject encrypted or multi-page PDFs in Stage 1."""
    if not data:
        raise ValidationError("EMPTY_DOCUMENT", "Uploaded document is empty.")

    if len(data) > MAX_FILE_SIZE_BYTES:
        raise ValidationError(
            "FILE_TOO_LARGE",
            "Uploaded document exceeds the 10 MB synchronous AnalyzeExpense limit.",
            413,
        )

    if content_type == "application/pdf":
        if not data.lstrip().startswith(b"%PDF-"):
            raise ValidationError("INVALID_PDF", "File content does not match a valid PDF header.")
        if _PDF_ENCRYPT_RE.search(data):
            raise ValidationError(
                "ENCRYPTED_PDF_NOT_SUPPORTED",
                "Password-protected or encrypted PDFs are not supported.",
                422,
            )
        page_matches = _PDF_PAGE_TYPE_RE.findall(data)
        if len(page_matches) > 1:
            raise ValidationError(
                "MULTIPAGE_NOT_SUPPORTED_IN_MVP",
                "Stage 1 synchronous AnalyzeExpense supports single-page PDFs only. "
                "Multi-page support (StartExpenseAnalysis) is planned for Stage 2.",
                422,
            )
    elif content_type == "image/png":
        if not data.startswith(b"\x89PNG\r\n\x1a\n"):
            raise ValidationError("INVALID_PNG", "File content does not match a valid PNG image.")
    elif content_type == "image/jpeg":
        if not data.startswith(b"\xff\xd8\xff"):
            raise ValidationError("INVALID_JPEG", "File content does not match a valid JPEG image.")
    else:
        raise ValidationError("UNSUPPORTED_MEDIA_TYPE", "Unsupported document content type.", 415)
