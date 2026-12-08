"""Unit tests for Amazon Textract AnalyzeExpense response mapping."""

from expense_mapper import map_analyze_expense_response


SAMPLE_TEXTRACT_RESPONSE = {
    "ExpenseDocuments": [
        {
            "ExpenseIndex": 1,
            "SummaryFields": [
                {
                    "Type": {"Text": "VENDOR_NAME", "Confidence": 99.1},
                    "ValueDetection": {"Text": "ACME Solutions", "Confidence": 99.2},
                },
                {
                    "Type": {"Text": "INVOICE_RECEIPT_ID", "Confidence": 95.0},
                    "ValueDetection": {"Text": "INV-2026-0018", "Confidence": 96.8},
                },
                {
                    "Type": {"Text": "INVOICE_RECEIPT_DATE", "Confidence": 91.0},
                    "ValueDetection": {"Text": "2026-12-01", "Confidence": 91.4},
                },
                {
                    "Type": {"Text": "SUBTOTAL", "Confidence": 97.0},
                    "ValueDetection": {"Text": "250.00", "Confidence": 98.1},
                },
                {
                    "Type": {"Text": "TAX", "Confidence": 81.0},
                    "ValueDetection": {"Text": "40.00", "Confidence": 82.3},
                },
                {
                    "Type": {"Text": "TOTAL", "Confidence": 99.0},
                    "ValueDetection": {"Text": "290.00", "Confidence": 99.0},
                    "Currency": {"Code": "USD", "Confidence": 98.5},
                },
            ],
            "LineItemGroups": [
                {
                    "LineItemGroupIndex": 1,
                    "LineItems": [
                        {
                            "LineItemExpenseFields": [
                                {
                                    "Type": {"Text": "ITEM"},
                                    "ValueDetection": {
                                        "Text": "Cloud Hosting Plan",
                                        "Confidence": 96.5,
                                    },
                                },
                                {
                                    "Type": {"Text": "QUANTITY"},
                                    "ValueDetection": {"Text": "2", "Confidence": 94.0},
                                },
                                {
                                    "Type": {"Text": "PRICE"},
                                    "ValueDetection": {"Text": "125.00", "Confidence": 80.5},
                                },
                            ]
                        }
                    ],
                }
            ],
        }
    ]
}


def test_map_analyze_expense_extracts_summary_and_line_items() -> None:
    mapped = map_analyze_expense_response(
        document_id="550e8400-e29b-41d4-a716-446655440000",
        filename="acme.pdf",
        content_type="application/pdf",
        textract_response=SAMPLE_TEXTRACT_RESPONSE,
    )

    assert mapped["currency"] == "USD"
    assert mapped["humanReview"]["autoPaymentApproved"] is False
    assert mapped["humanReview"]["status"] == "PENDING_REVIEW"

    by_key = {f["key"]: f for f in mapped["summaryFields"]}
    assert by_key["vendorName"]["value"] == "ACME Solutions"
    assert by_key["vendorName"]["status"] == "EXTRACTED"

    # Confidence 82.3 < 85.0 threshold must flag NEEDS_REVIEW
    assert by_key["tax"]["value"] == "40.00"
    assert by_key["tax"]["status"] == "NEEDS_REVIEW"

    # Missing DUE_DATE must default to empty NEEDS_REVIEW
    assert by_key["dueDate"]["value"] == ""
    assert by_key["dueDate"]["status"] == "NEEDS_REVIEW"

    assert len(mapped["lineItems"]) == 1
    line = mapped["lineItems"][0]
    assert line["description"]["value"] == "Cloud Hosting Plan"
    assert line["description"]["status"] == "EXTRACTED"
    assert line["price"]["value"] == "125.00"
    assert line["price"]["status"] == "NEEDS_REVIEW"


def test_map_analyze_expense_handles_empty_documents() -> None:
    mapped = map_analyze_expense_response(
        document_id="550e8400-e29b-41d4-a716-446655440000",
        filename="blank.png",
        content_type="image/png",
        textract_response={"ExpenseDocuments": []},
    )
    assert mapped["warnings"]
    assert all(f["status"] == "NEEDS_REVIEW" for f in mapped["summaryFields"])
    assert mapped["lineItems"] == []
