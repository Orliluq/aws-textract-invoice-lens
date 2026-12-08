<div align="center">

# 🧾 Invoice Lens — Amazon Textract
### ☁️ Cloud · 🤖 Document AI · 🧑‍💻 Human-in-the-Loop

**De una factura en PDF o imagen a datos estructurados, auditables y validados por una persona antes de exportar.**

[![Live Demo](https://img.shields.io/badge/🚀_Live_Demo-AWS_Amplify-FF9900?style=for-the-badge&logo=awsamplify&logoColor=white)](https://main.d3kjc8uc9tf921.amplifyapp.com/)
[![GitHub Repo](https://img.shields.io/badge/GitHub-aws--textract--invoice--lens-181717?style=for-the-badge&logo=github)](https://github.com/Orliluq/aws-textract-invoice-lens)
[![License](https://img.shields.io/badge/License-MIT-10B981?style=for-the-badge)](LICENSE)

---

### 🛠️ Stack Tecnológico Implementado

![Next.js](https://img.shields.io/badge/Next.js_15-000000?style=flat-square&logo=nextdotjs&logoColor=white)
![React](https://img.shields.io/badge/React_19-61DAFB?style=flat-square&logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript_5-3178C6?style=flat-square&logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS_3-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white)
![Python](https://img.shields.io/badge/Python_3.12-3776AB?style=flat-square&logo=python&logoColor=white)
![AWS Lambda](https://img.shields.io/badge/AWS_Lambda-FF9900?style=flat-square&logo=awslambda&logoColor=white)
![Amazon Textract](https://img.shields.io/badge/Amazon_Textract-AnalyzeExpense-232F3E?style=flat-square&logo=amazonaws&logoColor=white)
![Amazon S3](https://img.shields.io/badge/Amazon_S3-Private_Bucket-569A31?style=flat-square&logo=amazons3&logoColor=white)
![API Gateway](https://img.shields.io/badge/API_Gateway-HTTP_API-FF4F8B?style=flat-square&logo=amazonapigateway&logoColor=white)
![Amazon Cognito](https://img.shields.io/badge/Amazon_Cognito-SRP_&_PKCE-DD344C?style=flat-square&logo=amazonaws&logoColor=white)
![AWS SAM](https://img.shields.io/badge/AWS_SAM-IaC-232F3E?style=flat-square&logo=amazonaws&logoColor=white)
![Pytest](https://img.shields.io/badge/Pytest-17_Tests_Passing-0A9EDC?style=flat-square&logo=pytest&logoColor=white)

</div>

---

## 🌐 Acceso en Vivo

- **Aplicación desplegada en AWS Amplify (`us-east-2`):** 👉 **[https://main.d3kjc8uc9tf921.amplifyapp.com/](https://main.d3kjc8uc9tf921.amplifyapp.com/)**
- **Dos modos de uso integrados:**
  - 🧪 **Demo Local:** funciona sin credenciales AWS con 3 facturas de ejemplo interactivas (limpia, baja confianza y error OCR con descuadre matemático) + descarga en `.png` real + simulación local.
  - ☁️ **AWS Live:** autenticación segura con **Amazon Cognito (SRP)**, subida directa por **URL prefirmada** a **Amazon S3 privado** y extracción real con **Amazon Textract `AnalyzeExpense`**.

> 🛡️ **Regla no negociable (Human-in-the-Loop):**
> **La IA extrae y prioriza; la persona revisa, corrige y decide.**
> Invoice Lens **nunca aprueba pagos automáticamente** (`autoPaymentApproved: false` en backend y en todas las exportaciones JSON/CSV).

---

## 🏗️ Arquitectura Serverless End-to-End

```mermaid
flowchart LR
    U["👤 Revisor Humano"] --> FE["🖥️ Next.js 15 + TypeScript<br/>AWS Amplify Hosting"]

    subgraph AUTH["🔐 Autenticación & Control"]
        COG["🪪 Amazon Cognito<br/>User Pool SRP + PKCE"]
        APIGW["🌐 API Gateway HTTP API<br/>JWT Authorizer"]
    end

    subgraph CORE["⚙️ Procesamiento Serverless · us-east-2"]
        LMB["🐍 AWS Lambda<br/>Python 3.12"]
        S3["🪣 Amazon S3 Privado<br/>AES-256 · TLS · Expira 24h"]
        TX["🔍 Amazon Textract<br/>AnalyzeExpense"]
    end

    subgraph HITL["🧑‍💻 Revisión & Salida"]
        UI["📋 Vista Dividida<br/>Visor + Formulario"]
        EXP["📤 Exportación Auditada<br/>JSON · CSV"]
    end

    FE -->|"1. Login SRP / Token JWT"| COG
    FE -->|"2. POST /documents/upload-url"| APIGW
    APIGW --> LMB
    LMB -->|"3. Presigned PUT URL · 300s"| FE
    FE -->|"4. PUT directo PDF / PNG / JPEG"| S3
    FE -->|"5. POST /documents/{id}/analyze"| APIGW
    LMB -->|"6. Analiza S3Object"| TX
    TX -->|"7. SummaryFields + LineItemGroups"| LMB
    LMB -->|"8. JSON normalizado + Presigned GET"| UI
    UI -->|"9. Corregir · Confirmar · Validar"| EXP
```

### ¿Por qué subida directa a Amazon S3?
El navegador **no** envía el archivo binario a través de API Gateway ni Lambda. Lambda genera una URL prefirmada `PUT` de corta duración (`300s`) bajo el prefijo aislado del usuario (`users/{cognito_sub}/{documentId}/`), separando limpiamente **carga**, **extracción** y **revisión**.

---

## 🔄 Flujo Human-in-the-Loop (Estados y Validación)

```mermaid
sequenceDiagram
    autonumber
    actor P as 👤 Persona Revisora
    participant UI as 🖥️ Split-Screen UI
    participant API as ⚙️ Lambda + Textract
    participant S3 as 🪣 S3 Privado

    P->>UI: Sube factura (PDF 1 pág / PNG / JPEG ≤ 10 MB)
    UI->>API: POST /documents/upload-url (JWT)
    API-->>UI: documentId + Presigned PUT URL
    UI->>S3: PUT directo al bucket cifrado
    UI->>API: POST /documents/{id}/analyze
    API->>S3: Valida firma binaria y /Encrypt
    API->>TX: AnalyzeExpense (síncrono)
    API-->>UI: SummaryFields + LineItems + Confianza

    Note over UI: Umbral inicial < 85% -> NEEDS_REVIEW<br/>⚠️ Confianza es señal de prioridad, no garantía

    P->>UI: Compara contra visor (zoom / rotación)
    P->>UI: Corrige campos (EDITED) o valida (CONFIRMED)
    UI->>UI: Alerta si Subtotal + Impuestos ≠ Total
    P->>UI: Exporta JSON / CSV (autoPaymentApproved = false)
```

### Estados de cada campo extraído

| Estado | Significado | Color en UI |
|---|---|---|
| `EXTRACTED` | Detectado por Textract con confianza $\ge 85\%$ | 🟦 Azul cielo |
| `NEEDS_REVIEW` | Confianza $< 85\%$ o campo no detectado (`N/D`) | 🟨 Ámbar |
| `CONFIRMED` | Validado explícitamente por una persona sin cambios | 🟩 Esmeralda |
| `EDITED` | Corregido manualmente (conserva `originalValue` para auditoría) | 🟪 Índigo |

---

## ✨ Funcionalidades del MVP (Etapa 1)

| Funcionalidad | Implementación |
|---|---|
| 📄 **Subir documento** | `PDF` (1 página, sin contraseña), `PNG` y `JPEG` hasta `10 MB`, con validación binaria en backend y fallback de MIME en navegador. |
| 🧾 **Extraer datos generales** | `SummaryFields`: `VENDOR_NAME`, `INVOICE_RECEIPT_ID`, `INVOICE_RECEIPT_DATE`, `DUE_DATE`, `SUBTOTAL`, `TAX`, `TOTAL` y moneda. |
| 📦 **Leer artículos** | `LineItemGroups`: descripción (`ITEM`), cantidad (`QUANTITY`), precio (`PRICE`/`UNIT_PRICE`), más alta/baja manual de filas. |
| 🎯 **Mostrar confianza** | Indicador porcentual por campo + alerta de descuadre matemático (`Subtotal + Impuestos vs Total` y suma de líneas). |
| 🧑‍💻 **Vista dividida responsive** | Visor con zoom (`50%`–`200%`), rotación `90°`, PDF embebido y panel sticky en escritorio; adaptable a móvil y tablet. |
| 🔐 **Autenticación nativa** | Módulo integrado en Next.js con **Amazon Cognito SRP** (`Iniciar sesión`, `Crear cuenta`, `Verificar código`, `Recuperar clave`). |
| 📤 **Exportar** | Descarga en **JSON** (trazabilidad original vs. editado) y **CSV** RFC-4180 listo para Excel/ERP, siempre con `autoPaymentApproved: false`. |

---

## 🧭 Decisión Técnica: Etapa 1 vs. Etapa 2 (Multipágina)

```mermaid
flowchart TB
    E1["✅ Etapa 1 · Implementada<br/>Facturas de 1 página"] --> OP1["⚡ AnalyzeExpense (Síncrono)<br/>PDF · PNG · JPEG · ≤ 10 MB"]
    E2["🗺️ Etapa 2 · Hoja de Ruta<br/>Facturas Multipágina"] --> OP2["⏳ StartExpenseAnalysis + SNS/SQS + GetExpenseAnalysis"]
    OP2 --> WARN["⚠️ Detalle clave de Textract:<br/>Analiza cada página como factura individual<br/>sin conservar contexto entre páginas"]
    WARN --> UX2["🧑‍💻 La persona revisora agrupa<br/>y confirma continuidad entre páginas"]
```

---

## 🔌 Contrato de API (`HTTP API + Cognito JWT`)

| Método | Endpoint | Responsabilidad |
|---|---|---|
| `POST` | `/documents/upload-url` | Valida metadatos y genera URL prefirmada `PUT` (300s) bajo `users/{sub}/{id}/`. |
| `POST` | `/documents/{id}/analyze` | Verifica firma real, rechaza PDFs cifrados/multipágina y ejecuta `AnalyzeExpense`. |
| `GET` | `/documents/{id}` | Recupera el resultado normalizado de sesión con `previewUrl` prefirmada `GET` (900s). |
| `DELETE` | `/documents/{id}` | Elimina de inmediato el documento temporal y su JSON de sesión en S3. |

Documentación completa en [docs/api-contract.md](docs/api-contract.md).

---

## 📁 Estructura del Repositorio

```text
aws-textract-invoice-lens/
├── amplify.yml                        # BuildSpec de AWS Amplify (monorepo frontend/)
├── README.md                          # Documentación principal del proyecto
├── frontend/                          # Next.js 15 + TypeScript + Tailwind CSS
│   ├── app/                           # Layout, estilos globales y workspace principal
│   ├── components/
│   │   ├── auth/                      # CognitoAuthCard (SRP Sign-In / Sign-Up / Verify / Reset)
│   │   ├── upload/                    # UploadDropzone + descarga PNG de muestras
│   │   ├── document-viewer/           # DocumentViewer (zoom, rotación, PDF, borrado)
│   │   ├── invoice-review/            # InvoiceReviewPanel, LineItemsTable, Badges y StatusPills
│   │   └── export/                    # ExportBar (JSON & CSV con sello HITL)
│   ├── lib/                           # api-client, cognito (SRP + PKCE), export, validation, mocks
│   ├── types/                         # Contratos TypeScript de extracción y revisión
│   └── public/samples/                # Facturas ficticias de demostración (SVG y PNG)
├── backend/                           # AWS SAM + Python 3.12
│   ├── template.yaml                  # S3 privado, Cognito, HTTP API JWT y Lambda
│   ├── src/
│   │   ├── handler.py                 # Router HTTP API + S3 regional + CORS multi-origen
│   │   ├── upload_service.py          # Presigned URLs y gestión de objetos en S3
│   │   ├── textract_service.py        # Invocación a AnalyzeExpense y manejo de errores tipados
│   │   ├── expense_mapper.py          # Normalización SummaryFields y LineItemGroups
│   │   ├── validators.py              # MIME, tamaño ≤ 10 MB, UUIDv4, /Encrypt y 1 página
│   │   └── response.py                # Respuestas JSON + cabeceras CORS dinámicas
│   └── tests/                         # Suite unitaria Pytest con dobles en memoria
└── docs/
    ├── architecture.md                # Decisiones técnicas y flujo detallado
    ├── api-contract.md                # Esquemas request/response y errores
    ├── security.md                    # Controles de seguridad y privacidad desde el primer commit
    └── cost-analysis.md               # Modelo de costos y palancas de optimización
```

---

## 💻 Ejecución Local

### 1. Frontend (Modo Demo Local o conectado a AWS)

```powershell
cd frontend
npm install
copy .env.example .env.local
npm run dev
```

Abre `http://localhost:3000`.

### 2. Pruebas Unitarias del Backend (`pytest`)

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements-dev.txt
pytest -v
```

### 3. Verificación de Tipos y Build del Frontend

```powershell
cd frontend
npm run typecheck
npm run build
```

---

## ☁️ Despliegue en AWS (SAM + Amplify)

1. Despliega la infraestructura backend en la misma región donde operen S3 y Textract (`us-east-2`):

```powershell
cd backend
sam build
sam deploy --stack-name invoice-lens-dev --region us-east-2 --resolve-s3 --capabilities CAPABILITY_IAM --tags Project=invoice-lens
```

2. Configura las variables en AWS Amplify (`frontend` como raíz del monorepo):
   - `NEXT_PUBLIC_API_BASE_URL`
   - `NEXT_PUBLIC_COGNITO_USER_POOL_ID`
   - `NEXT_PUBLIC_COGNITO_CLIENT_ID`
   - `NEXT_PUBLIC_COGNITO_DOMAIN`
   - `NEXT_PUBLIC_CONFIDENCE_THRESHOLD=85`

---

## 🔒 Seguridad y Costos

- **Seguridad desde el diseño** ([docs/security.md](docs/security.md)): bucket S3 privado con cifrado `AES256`, bloqueo de tráfico sin TLS, claves aisladas por `sub` de Cognito generadas en servidor, expiración automática en `24h`, eliminación bajo demanda y cero PII/tokens en logs.
- **Control de costos** ([docs/cost-analysis.md](docs/cost-analysis.md)): arquitectura serverless sin costos fijos en reposo, rechazo temprano de archivos inválidos antes de llamar a Textract y monitoreo con **AWS Budgets** (`$1.00 USD/mes` con alerta al `80%`).
- **Limitaciones conocidas:** la Etapa 1 procesa únicamente documentos de **1 página** ($\le 10\text{ MB}$, sin contraseña); el puntaje de confianza de Textract ayuda a priorizar la revisión humana pero **no** sustituye la validación contable ni verifica la autenticidad fiscal del documento.

---

<div align="center">

### ✨ Desarrollado por **Orli Dun**

</div>
