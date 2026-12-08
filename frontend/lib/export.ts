import { InvoiceExtraction } from "@/types/invoice";

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

function csvEscape(value: string | number | null | undefined): string {
  const str = value === null || value === undefined ? "" : String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildExportJsonPayload(invoice: InvoiceExtraction) {
  const hasPending =
    invoice.summaryFields.some((f) => f.status === "NEEDS_REVIEW") ||
    invoice.lineItems.some(
      (item) =>
        item.description.status === "NEEDS_REVIEW" ||
        item.quantity.status === "NEEDS_REVIEW" ||
        item.price.status === "NEEDS_REVIEW"
    );

  return {
    schemaVersion: "1.0",
    documentId: invoice.documentId,
    filename: invoice.filename,
    exportedAt: new Date().toISOString(),
    currency: invoice.currency || null,
    humanReview: {
      status: hasPending ? "PARTIAL_REVIEW" : "REVIEWED_BY_HUMAN",
      autoPaymentApproved: false,
      policyNote:
        "Exportado tras revision humana. La aplicacion nunca aprueba pagos automaticamente.",
    },
    summary: invoice.summaryFields.map((field) => ({
      key: field.key,
      textractType: field.textractType,
      label: field.label,
      value: field.value,
      originalValue: field.originalValue,
      confidence: field.confidence,
      status: field.status,
    })),
    lineItems: invoice.lineItems.map((item, idx) => ({
      lineNumber: idx + 1,
      description: item.description,
      quantity: item.quantity,
      price: item.price,
    })),
  };
}

export function exportInvoiceAsJson(invoice: InvoiceExtraction): void {
  const payload = buildExportJsonPayload(invoice);
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: "application/json;charset=utf-8",
  });
  const base = invoice.filename.replace(/\.[^.]+$/, "");
  triggerDownload(blob, `${base}-reviewed.json`);
}

export function exportInvoiceAsCsv(invoice: InvoiceExtraction): void {
  const getSummary = (key: string) =>
    invoice.summaryFields.find((f) => f.key === key)?.value ?? "";

  const headers = [
    "document_id",
    "filename",
    "vendor_name",
    "invoice_number",
    "invoice_date",
    "due_date",
    "currency",
    "subtotal",
    "tax",
    "total",
    "auto_payment_approved",
    "line_number",
    "item_description",
    "item_quantity",
    "item_price",
    "item_status",
  ];

  const rows: string[] = [headers.join(",")];

  const items =
    invoice.lineItems.length > 0
      ? invoice.lineItems
      : [
          {
            id: "empty",
            description: { value: "", originalValue: "", confidence: null, status: "EXTRACTED" as const },
            quantity: { value: "", originalValue: "", confidence: null, status: "EXTRACTED" as const },
            price: { value: "", originalValue: "", confidence: null, status: "EXTRACTED" as const },
            minConfidence: null,
          },
        ];

  items.forEach((item, index) => {
    const row = [
      invoice.documentId,
      invoice.filename,
      getSummary("vendorName"),
      getSummary("invoiceNumber"),
      getSummary("invoiceDate"),
      getSummary("dueDate"),
      invoice.currency,
      getSummary("subtotal"),
      getSummary("tax"),
      getSummary("total"),
      "false",
      index + 1,
      item.description.value,
      item.quantity.value,
      item.price.value,
      item.description.status,
    ].map(csvEscape);
    rows.push(row.join(","));
  });

  const blob = new Blob(["\uFEFF" + rows.join("\r\n")], {
    type: "text/csv;charset=utf-8",
  });
  const base = invoice.filename.replace(/\.[^.]+$/, "");
  triggerDownload(blob, `${base}-reviewed.csv`);
}
