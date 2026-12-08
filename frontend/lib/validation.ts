import { InvoiceExtraction, LineItem, SummaryField } from "@/types/invoice";

export const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

export const ALLOWED_MIME_TYPES = new Set([
  "application/pdf",
  "image/png",
  "image/jpeg",
]);

const MIME_ALIASES: Record<string, "application/pdf" | "image/png" | "image/jpeg"> = {
  "application/pdf": "application/pdf",
  "application/x-pdf": "application/pdf",
  "image/png": "image/png",
  "image/x-png": "image/png",
  "image/jpeg": "image/jpeg",
  "image/jpg": "image/jpeg",
  "image/pjpeg": "image/jpeg",
};

const EXTENSION_MIME_MAP: Record<string, "application/pdf" | "image/png" | "image/jpeg"> = {
  pdf: "application/pdf",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
};

export function resolveSupportedContentType(
  file: File
): "application/pdf" | "image/png" | "image/jpeg" | null {
  const normalizedMime = file.type.trim().toLowerCase();
  if (normalizedMime && MIME_ALIASES[normalizedMime]) {
    return MIME_ALIASES[normalizedMime];
  }

  // Fallback by extension when OS/browser leaves file.type empty or generic
  if (!normalizedMime || normalizedMime === "application/octet-stream") {
    const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
    if (EXTENSION_MIME_MAP[ext]) {
      return EXTENSION_MIME_MAP[ext];
    }
  }

  return null;
}

export function validateSelectedFile(file: File): string | null {
  const resolvedType = resolveSupportedContentType(file);
  if (!resolvedType) {
    const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
    if (ext === "svg" || file.type === "image/svg+xml") {
      return "Los archivos SVG no son compatibles con Amazon Textract. Usa el icono de descarga junto a los ejemplos para obtener un PNG, o sube un PDF, PNG o JPEG.";
    }
    return "Formato no compatible. Sube un documento PDF, PNG o JPEG.";
  }
  if (file.size <= 0) {
    return "El archivo esta vacio.";
  }
  if (file.size > MAX_FILE_SIZE_BYTES) {
    return "El archivo supera el limite de 10 MB para el analisis sincrono (Etapa 1).";
  }
  return null;
}

export function parseNumericAmount(raw: string): number | null {
  const cleaned = raw.replace(/[^0-9.,-]/g, "").trim();
  if (!cleaned) return null;

  // Handle comma decimals if no dot is present and last comma has 2 digits
  const hasDot = cleaned.includes(".");
  const hasComma = cleaned.includes(",");
  let normalized = cleaned;
  if (hasComma && !hasDot) {
    const parts = cleaned.split(",");
    if (parts.length === 2 && parts[1].length <= 2) {
      normalized = `${parts[0]}.${parts[1]}`;
    } else {
      normalized = cleaned.replace(/,/g, "");
    }
  } else {
    normalized = cleaned.replace(/,/g, "");
  }

  const parsed = Number.parseFloat(normalized);
  return Number.isFinite(parsed) ? parsed : null;
}

export interface ReviewInsights {
  totalFields: number;
  reviewedCount: number;
  needsReviewCount: number;
  editedCount: number;
  lowConfidenceCount: number;
  mathWarnings: string[];
}

export function computeReviewInsights(invoice: InvoiceExtraction): ReviewInsights {
  const threshold = invoice.confidenceThreshold;
  const allCells: Array<{ status: SummaryField["status"]; confidence: number | null }> = [
    ...invoice.summaryFields.map((f) => ({ status: f.status, confidence: f.confidence })),
    ...invoice.lineItems.flatMap((item: LineItem) => [
      { status: item.description.status, confidence: item.description.confidence },
      { status: item.quantity.status, confidence: item.quantity.confidence },
      { status: item.price.status, confidence: item.price.confidence },
    ]),
  ];

  const totalFields = allCells.length;
  const reviewedCount = allCells.filter(
    (c) => c.status === "CONFIRMED" || c.status === "EDITED"
  ).length;
  const needsReviewCount = allCells.filter((c) => c.status === "NEEDS_REVIEW").length;
  const editedCount = allCells.filter((c) => c.status === "EDITED").length;
  const lowConfidenceCount = allCells.filter(
    (c) => c.confidence !== null && c.confidence < threshold
  ).length;

  const mathWarnings: string[] = [];
  const getVal = (key: string) =>
    parseNumericAmount(invoice.summaryFields.find((f) => f.key === key)?.value ?? "");

  const subtotal = getVal("subtotal");
  const tax = getVal("tax");
  const total = getVal("total");

  if (subtotal !== null && tax !== null && total !== null) {
    const expected = subtotal + tax;
    if (Math.abs(expected - total) > 0.02) {
      mathWarnings.push(
        `Subtotal (${subtotal.toFixed(2)}) + Impuestos (${tax.toFixed(2)}) = ${expected.toFixed(2)}, pero el Total indica ${total.toFixed(2)}.`
      );
    }
  }

  if (invoice.lineItems.length > 0 && subtotal !== null) {
    let linesSum = 0;
    let allValid = true;
    for (const item of invoice.lineItems) {
      const qty = parseNumericAmount(item.quantity.value) ?? 1;
      const price = parseNumericAmount(item.price.value);
      if (price === null) {
        allValid = false;
        break;
      }
      linesSum += qty * price;
    }
    if (allValid && Math.abs(linesSum - subtotal) > 0.05) {
      mathWarnings.push(
        `La suma estimada de los articulos (${linesSum.toFixed(2)}) difiere del Subtotal (${subtotal.toFixed(2)}). Verifica si los precios son unitarios o totales por linea.`
      );
    }
  }

  return {
    totalFields,
    reviewedCount,
    needsReviewCount,
    editedCount,
    lowConfidenceCount,
    mathWarnings,
  };
}
