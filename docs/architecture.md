# Arquitectura — Invoice Lens

## Visión general

Invoice Lens separa estrictamente tres responsabilidades: **carga directa**, **extracción documental** y **revisión humana**.

```mermaid
flowchart LR
    U[Usuario] --> FE[Next.js + TypeScript\nAmplify Hosting]
    FE -->|PKCE / JWT| COG[Amazon Cognito\nUser Pool]
    FE -->|POST /documents/upload-url\nJWT| APIGW[API Gateway\nHTTP API]
    APIGW --> LMB[AWS Lambda\nPython 3.12]
    LMB -->|Presigned PUT URL| FE
    FE -->|PUT directo PDF/PNG/JPEG| S3[(Amazon S3\nBucket privado)]
    FE -->|POST /documents/id/analyze| APIGW
    LMB -->|AnalyzeExpense S3Object| TX[Amazon Textract]
    TX -->|SummaryFields + LineItemGroups| LMB
    LMB -->|JSON normalizado + Presigned GET| FE
    FE --> HITL[Panel Human-in-the-Loop\nCorregir · Validar · Exportar]
    HITL --> OUT[JSON / CSV]
```

## Decisiones técnicas clave

1. **Carga directa a Amazon S3 con URL prefirmada:**
   - Evita pasar binarios de hasta 10 MB a través de API Gateway y Lambda.
   - Lambda genera la clave S3 en el servidor bajo `users/{cognito_sub}/{document_id}/source.{ext}`; el navegador nunca elige rutas arbitrarias.

2. **API Gateway HTTP API + JWT Authorizer nativo:**
   - Menor latencia y menor costo por petición frente a REST API para este patrón proxy con Cognito.
   - La validación del token JWT ocurre antes de invocar Lambda.

3. **Estrategia en dos etapas para Amazon Textract:**
   - **Etapa 1 (implementada):** `AnalyzeExpense` síncrono para facturas de 1 página (`PDF`, `PNG`, `JPEG`, máximo 10 MB, sin contraseña y en la misma región que el bucket S3).
   - **Etapa 2 (planificada):** `StartExpenseAnalysis` -> SNS -> SQS -> Lambda -> `GetExpenseAnalysis` para documentos multipágina. Textract procesa cada página como una factura o recibo independiente sin conservar contexto entre páginas, por lo que la UI de Etapa 2 permitirá vincular o separar páginas bajo criterio humano.

4. **Estado de sesión sin base de datos en el MVP:**
   - El resultado normalizado de `AnalyzeExpense` se guarda temporalmente junto al documento en `users/{sub}/{document_id}/extraction.json` con expiración automática a 1 día en S3, evitando aprovisionar DynamoDB en el MVP.
   - La revisión campo a campo (`CONFIRMED`, `EDITED`) vive en el estado del cliente y se refleja al exportar JSON o CSV.

5. **Guardarraíl de negocio:**
   - No existe ningún flujo ni estado de aprobación automática de pagos (`autoPaymentApproved: false` en backend y exportaciones).
