# Contrato inicial de API — Invoice Lens

Todas las rutas se exponen mediante **Amazon API Gateway HTTP API** protegidas por el autorizador JWT de **Amazon Cognito** (`Authorization: Bearer <id_token>`).

---

## 1. `POST /documents/upload-url`

Genera un `documentId` (UUIDv4) y una URL prefirmada `PUT` de corta duración (300 s) hacia el bucket S3 privado.

### Request Body

```json
{
  "filename": "factura-acme.pdf",
  "contentType": "application/pdf",
  "fileSizeBytes": 245120
}
```

Validaciones:
- `contentType`: `application/pdf`, `image/png` o `image/jpeg`.
- `fileSizeBytes`: entero entre `1` y `10485760` (10 MB).

### Response `201 Created`

```json
{
  "documentId": "550e8400-e29b-41d4-a716-446655440000",
  "uploadUrl": "https://...",
  "expiresInSeconds": 300,
  "requiredHeaders": {
    "Content-Type": "application/pdf"
  },
  "metadata": {
    "filename": "factura-acme.pdf",
    "contentType": "application/pdf",
    "fileSizeBytes": 245120
  }
}
```

---

## 2. `POST /documents/{id}/analyze`

Valida la firma real del archivo en S3 (rechaza PDFs encriptados con `/Encrypt` o multipágina en Etapa 1), ejecuta `textract:AnalyzeExpense` de forma síncrona, guarda el resultado normalizado en sesión y devuelve una `previewUrl` prefirmada `GET` (900 s).

### Response `200 OK`

```json
{
  "documentId": "550e8400-e29b-41d4-a716-446655440000",
  "filename": "invoice.pdf",
  "contentType": "application/pdf",
  "extractedAt": "2026-12-08T12:00:00+00:00",
  "stage": "STAGE_1_SINGLE_PAGE_SYNC",
  "confidenceThreshold": 85.0,
  "currency": "USD",
  "previewUrl": "https://...",
  "summaryFields": [
    {
      "id": "vendorName",
      "key": "vendorName",
      "textractType": "VENDOR_NAME",
      "label": "Proveedor",
      "value": "ACME Solutions",
      "originalValue": "ACME Solutions",
      "confidence": 99.2,
      "status": "EXTRACTED"
    }
  ],
  "lineItems": [
    {
      "id": "line-1",
      "description": {
        "value": "Cloud OCR Workspace - Plan Pro",
        "originalValue": "Cloud OCR Workspace - Plan Pro",
        "confidence": 97.4,
        "status": "EXTRACTED"
      },
      "quantity": {
        "value": "2",
        "originalValue": "2",
        "confidence": 95.1,
        "status": "EXTRACTED"
      },
      "price": {
        "value": "100.00",
        "originalValue": "100.00",
        "confidence": 96.3,
        "status": "EXTRACTED"
      },
      "rawRowText": "",
      "minConfidence": 95.1
    }
  ],
  "warnings": [],
  "humanReview": {
    "status": "PENDING_REVIEW",
    "autoPaymentApproved": false,
    "policyNote": "AI extraction assists human review only. This application never approves payments automatically."
  }
}
```

---

## 3. `GET /documents/{id}`

Recupera el resultado de extracción guardado en la sesión junto con una nueva `previewUrl` prefirmada, o el estado `UPLOADED` si aún no se ejecutó `analyze`.

---

## 4. `DELETE /documents/{id}`

Elimina inmediatamente los objetos temporales (`source.*` y `extraction.json`) bajo el prefijo `users/{sub}/{id}/` del usuario autenticado.

### Response `200 OK`

```json
{
  "documentId": "550e8400-e29b-41d4-a716-446655440000",
  "deleted": true,
  "deletedObjects": 2
}
```

---

## Errores estándar

```json
{
  "error": {
    "code": "ENCRYPTED_PDF_NOT_SUPPORTED",
    "message": "Password-protected or encrypted PDFs are not supported."
  }
}
```
