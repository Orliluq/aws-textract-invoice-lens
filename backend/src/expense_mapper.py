"""Map Amazon Textract AnalyzeExpense responses into Invoice Lens review models."""

from datetime import datetime, timezone
from typing import Any

DEFAULT_CONFIDENCE_THRESHOLD = 85.0

SUMMARY_FIELD_SPECS: list[tuple[str, str, str]] = [
    ("VENDOR_NAME", "vendorName", "Proveedor"),
    ("INVOICE_RECEIPT_ID", "invoiceNumber", "Numero de factura"),
    ("INVOICE_RECEIPT_DATE", "invoiceDate", "Fecha de emision"),
    ("DUE_DATE", "dueDate", "Fecha de vencimiento"),
    ("SUBTOTAL", "subtotal", "Subtotal"),
    ("TAX", "tax", "Impuestos"),
    ("TOTAL", "total", "Total"),
]


def _compute_status(value: str, confidence: float | None, threshold: float) -> str:
    """Assign initial human-in-the-loop review status from Textract confidence."""
    if not value.strip() or confidence is None:
        return "NEEDS_REVIEW"
    if confidence < threshold:
        return "NEEDS_REVIEW"
    return "EXTRACTED"


def _extract_value_and_confidence(field: dict[str, Any]) -> tuple[str, float | None, str | None]:
    """Extract detected value, confidence score, and optional currency code from a field."""
    value_det = field.get("ValueDetection") or {}
    text = str(value_det.get("Text") or "").strip()
    raw_conf = value_det.get("Confidence")
    confidence = round(float(raw_conf), 2) if raw_conf is not None else None
    currency_obj = field.get("Currency") or {}
    currency_code = currency_obj.get("Code")
    return text, confidence, str(currency_code) if currency_code else None


def _pick_best_summary_field(
    summary_fields: list[dict[str, Any]],
    target_type: str,
) -> dict[str, Any] | None:
    """Select the highest-confidence SummaryField matching target_type."""
    candidates = [
        item
        for item in summary_fields
        if (item.get("Type") or {}).get("Text") == target_type
    ]
    if not candidates:
        return None
    return max(
        candidates,
        key=lambda item: float((item.get("ValueDetection") or {}).get("Confidence") or 0.0),
    )


def _detect_currency(summary_fields: list[dict[str, Any]]) -> str | None:
    """Find currency code attached to TOTAL or any SummaryField."""
    preferred_order = ("TOTAL", "SUBTOTAL", "TAX")
    for field_type in preferred_order:
        best = _pick_best_summary_field(summary_fields, field_type)
        if best:
            currency_code = (best.get("Currency") or {}).get("Code")
            if currency_code:
                return str(currency_code)

    for item in summary_fields:
        currency_code = (item.get("Currency") or {}).get("Code")
        if currency_code:
            return str(currency_code)
    return None


def _map_line_items(
    line_item_groups: list[dict[str, Any]],
    threshold: float,
) -> list[dict[str, Any]]:
    """Map Textract LineItemGroups into normalized editable line items."""
    mapped_items: list[dict[str, Any]] = []
    item_counter = 1

    for group in line_item_groups:
        for line_item in group.get("LineItems") or []:
            fields = line_item.get("LineItemExpenseFields") or []
            by_type: dict[str, dict[str, Any]] = {}
            for f in fields:
                f_type = (f.get("Type") or {}).get("Text")
                if f_type and f_type not in by_type:
                    by_type[f_type] = f

            desc_field = by_type.get("ITEM")
            qty_field = by_type.get("QUANTITY")
            price_field = by_type.get("PRICE") or by_type.get("UNIT_PRICE")
            row_field = by_type.get("EXPENSE_ROW")

            desc_val, desc_conf, _ = _extract_value_and_confidence(desc_field or {})
            qty_val, qty_conf, _ = _extract_value_and_confidence(qty_field or {})
            price_val, price_conf, _ = _extract_value_and_confidence(price_field or {})
            raw_row, _, _ = _extract_value_and_confidence(row_field or {})

            if not desc_val and raw_row:
                desc_val = raw_row

            confidences = [c for c in (desc_conf, qty_conf, price_conf) if c is not None]
            min_conf = min(confidences) if confidences else None

            mapped_items.append(
                {
                    "id": f"line-{item_counter}",
                    "description": {
                        "value": desc_val,
                        "originalValue": desc_val,
                        "confidence": desc_conf,
                        "status": _compute_status(desc_val, desc_conf, threshold),
                    },
                    "quantity": {
                        "value": qty_val,
                        "originalValue": qty_val,
                        "confidence": qty_conf,
                        "status": _compute_status(qty_val, qty_conf, threshold),
                    },
                    "price": {
                        "value": price_val,
                        "originalValue": price_val,
                        "confidence": price_conf,
                        "status": _compute_status(price_val, price_conf, threshold),
                    },
                    "rawRowText": raw_row,
                    "minConfidence": min_conf,
                }
            )
            item_counter += 1

    return mapped_items


def map_analyze_expense_response(
    document_id: str,
    filename: str,
    content_type: str,
    textract_response: dict[str, Any],
    confidence_threshold: float = DEFAULT_CONFIDENCE_THRESHOLD,
) -> dict[str, Any]:
    """Normalize an Amazon Textract AnalyzeExpense response for human-in-the-loop review."""
    expense_docs = textract_response.get("ExpenseDocuments") or []
    warnings: list[str] = []

    if not expense_docs:
        warnings.append("Textract did not detect any expense fields in the uploaded document.")
        primary_doc: dict[str, Any] = {}
    else:
        if len(expense_docs) > 1:
            warnings.append(
                f"Textract returned {len(expense_docs)} expense documents; "
                "Stage 1 displays the primary document only."
            )
        primary_doc = expense_docs[0]

    raw_summary_fields = primary_doc.get("SummaryFields") or []
    raw_line_item_groups = primary_doc.get("LineItemGroups") or []

    summary_fields: list[dict[str, Any]] = []
    for textract_type, key, label in SUMMARY_FIELD_SPECS:
        matched = _pick_best_summary_field(raw_summary_fields, textract_type)
        if matched:
            val, conf, _ = _extract_value_and_confidence(matched)
        else:
            val, conf = "", None

        summary_fields.append(
            {
                "id": key,
                "key": key,
                "textractType": textract_type,
                "label": label,
                "value": val,
                "originalValue": val,
                "confidence": conf,
                "status": _compute_status(val, conf, confidence_threshold),
            }
        )

    detected_currency = _detect_currency(raw_summary_fields)
    line_items = _map_line_items(raw_line_item_groups, confidence_threshold)

    return {
        "documentId": document_id,
        "filename": filename,
        "contentType": content_type,
        "extractedAt": datetime.now(timezone.utc).isoformat(),
        "stage": "STAGE_1_SINGLE_PAGE_SYNC",
        "confidenceThreshold": confidence_threshold,
        "currency": detected_currency or "",
        "summaryFields": summary_fields,
        "lineItems": line_items,
        "warnings": warnings,
        "humanReview": {
            "status": "PENDING_REVIEW",
            "autoPaymentApproved": False,
            "policyNote": (
                "AI extraction assists human review only. "
                "This application never approves payments automatically."
            ),
        },
    }
