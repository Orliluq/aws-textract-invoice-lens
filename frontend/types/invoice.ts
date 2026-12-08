export type FieldStatus = "EXTRACTED" | "NEEDS_REVIEW" | "CONFIRMED" | "EDITED";

export type AppMode = "demo" | "aws";

export interface SummaryField {
  id: string;
  key: string;
  textractType: string;
  label: string;
  value: string;
  originalValue: string;
  confidence: number | null;
  status: FieldStatus;
}

export interface LineItemCell {
  value: string;
  originalValue: string;
  confidence: number | null;
  status: FieldStatus;
}

export interface LineItem {
  id: string;
  description: LineItemCell;
  quantity: LineItemCell;
  price: LineItemCell;
  rawRowText?: string;
  minConfidence: number | null;
}

export interface HumanReviewMetadata {
  status: "PENDING_REVIEW" | "REVIEWED_BY_HUMAN";
  autoPaymentApproved: false;
  policyNote: string;
  reviewedAt?: string;
}

export interface InvoiceExtraction {
  documentId: string;
  filename: string;
  contentType: string;
  extractedAt: string;
  stage: "STAGE_1_SINGLE_PAGE_SYNC" | "LOCAL_DEMO_SIMULATION";
  confidenceThreshold: number;
  currency: string;
  previewUrl?: string;
  summaryFields: SummaryField[];
  lineItems: LineItem[];
  warnings: string[];
  humanReview: HumanReviewMetadata;
}

export interface UploadUrlResponse {
  documentId: string;
  uploadUrl: string;
  expiresInSeconds: number;
  requiredHeaders: Record<string, string>;
  metadata: {
    filename: string;
    contentType: string;
    fileSizeBytes: number;
  };
}
