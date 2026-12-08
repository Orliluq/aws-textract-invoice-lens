import { resolveSupportedContentType } from "@/lib/validation";
import { InvoiceExtraction, UploadUrlResponse } from "@/types/invoice";

function getApiBaseUrl(): string {
  const raw = process.env.NEXT_PUBLIC_API_BASE_URL?.trim() || "";
  return raw.replace(/\/+$/, "");
}

export function isAwsApiConfigured(): boolean {
  return Boolean(getApiBaseUrl());
}

async function parseErrorMessage(response: Response): Promise<string> {
  try {
    const data = (await response.json()) as { error?: { message?: string; code?: string } };
    if (data?.error?.message) {
      return `${data.error.message} (${data.error.code ?? response.status})`;
    }
  } catch {
    // Fallback to HTTP status text
  }
  return `Error HTTP ${response.status} al comunicarse con el backend.`;
}

export async function uploadAndAnalyzeInvoice(
  file: File,
  jwtToken: string
): Promise<InvoiceExtraction> {
  const apiBase = getApiBaseUrl();
  if (!apiBase) {
    throw new Error("NEXT_PUBLIC_API_BASE_URL no esta configurado.");
  }
  if (!jwtToken.trim()) {
    throw new Error("Se requiere iniciar sesion con Cognito (token JWT) para llamar al backend.");
  }

  const contentType = resolveSupportedContentType(file);
  if (!contentType) {
    throw new Error("Formato no compatible. Sube un documento PDF, PNG o JPEG.");
  }

  const authHeaders = {
    Authorization: `Bearer ${jwtToken.trim()}`,
    "Content-Type": "application/json",
  };

  // 1. Request short-lived presigned PUT URL
  const uploadUrlResp = await fetch(`${apiBase}/documents/upload-url`, {
    method: "POST",
    headers: authHeaders,
    body: JSON.stringify({
      filename: file.name,
      contentType,
      fileSizeBytes: file.size,
    }),
  });

  if (!uploadUrlResp.ok) {
    throw new Error(await parseErrorMessage(uploadUrlResp));
  }

  const uploadMeta = (await uploadUrlResp.json()) as UploadUrlResponse;

  // 2. Upload file directly to private S3 bucket (never through API Gateway)
  const s3PutResp = await fetch(uploadMeta.uploadUrl, {
    method: "PUT",
    headers: {
      "Content-Type": contentType,
    },
    body: file,
  });

  if (!s3PutResp.ok) {
    throw new Error(`Error al subir el documento a S3 (HTTP ${s3PutResp.status}).`);
  }

  // 3. Trigger synchronous Textract AnalyzeExpense
  const analyzeResp = await fetch(
    `${apiBase}/documents/${encodeURIComponent(uploadMeta.documentId)}/analyze`,
    {
      method: "POST",
      headers: authHeaders,
    }
  );

  if (!analyzeResp.ok) {
    throw new Error(await parseErrorMessage(analyzeResp));
  }

  return (await analyzeResp.json()) as InvoiceExtraction;
}

export async function deleteRemoteDocument(
  documentId: string,
  jwtToken: string
): Promise<void> {
  const apiBase = getApiBaseUrl();
  if (!apiBase || !jwtToken.trim()) return;

  const resp = await fetch(`${apiBase}/documents/${encodeURIComponent(documentId)}`, {
    method: "DELETE",
    headers: {
      Authorization: `Bearer ${jwtToken.trim()}`,
    },
  });

  if (!resp.ok && resp.status !== 404) {
    throw new Error(await parseErrorMessage(resp));
  }
}
