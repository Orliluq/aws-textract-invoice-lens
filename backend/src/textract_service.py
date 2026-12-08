"""Amazon Textract AnalyzeExpense invocation and error translation."""

from typing import Any

from expense_mapper import map_analyze_expense_response
from validators import ValidationError, validate_document_bytes_for_sync_textract


def analyze_document_sync(
    s3_client: Any,
    textract_client: Any,
    bucket_name: str,
    document_id: str,
    source_meta: dict[str, Any],
) -> dict[str, Any]:
    """Validate uploaded bytes and execute synchronous Textract AnalyzeExpense."""
    object_key = source_meta["key"]
    content_type = source_meta["contentType"]
    filename = source_meta.get("filename", "invoice")

    s3_obj = s3_client.get_object(Bucket=bucket_name, Key=object_key)
    raw_bytes = s3_obj["Body"].read()
    validate_document_bytes_for_sync_textract(content_type, raw_bytes)

    try:
        textract_response = textract_client.analyze_expense(
            Document={
                "S3Object": {
                    "Bucket": bucket_name,
                    "Name": object_key,
                }
            }
        )
    except textract_client.exceptions.UnsupportedDocumentException as exc:
        raise ValidationError(
            "TEXTRACT_UNSUPPORTED_DOCUMENT",
            "Document format or PDF structure is unsupported by synchronous AnalyzeExpense.",
            422,
        ) from exc
    except textract_client.exceptions.DocumentTooLargeException as exc:
        raise ValidationError(
            "FILE_TOO_LARGE",
            "Document exceeds Amazon Textract size or dimension limits.",
            413,
        ) from exc
    except textract_client.exceptions.InvalidParameterException as exc:
        raise ValidationError(
            "TEXTRACT_INVALID_PARAMETER",
            "Document could not be processed due to invalid Textract parameters.",
            400,
        ) from exc
    except (
        textract_client.exceptions.ProvisionedThroughputExceededException,
        textract_client.exceptions.ThrottlingException,
    ) as exc:
        raise ValidationError(
            "TEXTRACT_THROTTLED",
            "Textract is temporarily rate-limiting requests. Please retry shortly.",
            429,
        ) from exc

    return map_analyze_expense_response(
        document_id=document_id,
        filename=filename,
        content_type=content_type,
        textract_response=textract_response,
    )
