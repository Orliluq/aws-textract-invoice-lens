# Invoice Lens — Amazon Textract (Human-in-the-Loop)

Extractor inteligente de facturas con validación humana (**Human-in-the-Loop**), construido con **Next.js + TypeScript**, **Python 3.12 (AWS Lambda)**, **Amazon S3**, **Amazon Cognito**, **API Gateway HTTP API** y **Amazon Textract (`AnalyzeExpense`)**.

> **Regla no negociable:** La IA extrae y prioriza; la persona revisa, corrige y decide. Esta aplicación **nunca aprueba pagos automáticamente**.

---

## Capacidades del MVP (Etapa 1)

| Capacidad | Detalle |
|---|---|
| **Subir documento** | PDF de 1 página, PNG o JPEG (máximo 10 MB) mediante URL prefirmada hacia S3 privado. |
| **Extraer datos** | `AnalyzeExpense` mapeando `SummaryFields` (`VENDOR_NAME`, `INVOICE_RECEIPT_ID`, `INVOICE_RECEIPT_DATE`, `DUE_DATE`, `SUBTOTAL`, `TAX`, `TOTAL`, moneda) y `LineItemGroups` (`ITEM`, `QUANTITY`, `PRICE`). |
| **Mostrar confianza** | Puntuación de confianza por campo con resaltado configurable (`< 85%` por defecto) como señal de priorización para revisión humana. |
| **Revisión humana** | Vista dividida (documento con zoom/rotación a la izquierda, formulario editable a la derecha) con estados `EXTRACTED`, `NEEDS_REVIEW`, `CONFIRMED` y `EDITED`. |
| **Exportar** | Descarga en **JSON** (con trazabilidad de valores originales vs. corregidos y `autoPaymentApproved: false`) o **CSV**. |
| **Modo Demo Local** | Permite probar el flujo completo sin desplegar infraestructura AWS usando facturas de ejemplo o archivos locales simulados. |

---

## Estructura del repositorio

```text
aws-textract-invoice-lens/
├── amplify.yml
├── README.md
├── frontend/
│   ├── app/
│   ├── components/
│   │   ├── upload/
│   │   ├── document-viewer/
│   │   ├── invoice-review/
│   │   └── export/
│   ├── lib/
│   ├── types/
│   └── public/samples/
├── backend/
│   ├── src/
│   │   ├── handler.py
│   │   ├── upload_service.py
│   │   ├── textract_service.py
│   │   ├── expense_mapper.py
│   │   ├── validators.py
│   │   └── response.py
│   ├── tests/
│   ├── requirements.txt
│   └── template.yaml
└── docs/
    ├── architecture.md
    ├── api-contract.md
    ├── security.md
    └── cost-analysis.md
```

---

## Ejecución local

### 1. Frontend (Modo Demo Local o conectado a AWS)

```bash
cd frontend
npm install
cp .env.example .env.local
npm run dev
```

Abre `http://localhost:3000`. En **Demo Local** puedes inspeccionar las facturas de ejemplo o subir un PDF/PNG/JPEG local para probar el panel de revisión humana y las exportaciones JSON/CSV.

### 2. Pruebas unitarias del Backend (Python)

```bash
cd backend
python -m venv .venv
# En Windows PowerShell: .venv\Scripts\Activate.ps1
# En Linux/macOS: source .venv/bin/activate
pip install -r requirements-dev.txt
pytest
```

---

## Despliegue en AWS (Etapa 1)

1. Despliega la infraestructura backend con AWS SAM:

```bash
cd backend
sam build
sam deploy --guided
```

2. Anota los outputs de CloudFormation (`ApiEndpoint`, `CognitoUserPoolId`, `CognitoUserPoolClientId`) y configura `frontend/.env.local` (o las variables de entorno de AWS Amplify Hosting usando `amplify.yml`).
3. Asegúrate de que el bucket S3 y Amazon Textract operen en la **misma región de AWS**.

---

## Limitaciones y hoja de ruta (Etapa 2: Multipágina)

- **Etapa 1 (actual):** Procesamiento síncrono con `AnalyzeExpense` limitado a **1 página** por documento y **10 MB** máximo. Se rechazan PDFs protegidos por contraseña (`/Encrypt`) o multipágina.
- **Confianza de Textract:** El puntaje de confianza indica la certeza del OCR/modelo sobre la lectura, **no** garantiza exactitud contable ni autenticidad de la factura.
- **Etapa 2 (Multipágina):** Incorporará `StartExpenseAnalysis` y `GetExpenseAnalysis` con notificación SNS/SQS. Como **Textract analiza cada página de un PDF multipágina como una factura o recibo independiente sin conservar contexto entre páginas**, la Etapa 2 añadirá una capa de agrupación y continuidad revisada por la persona.

---

## Documentación adicional

- [Arquitectura](docs/architecture.md)
- [Contrato de API](docs/api-contract.md)
- [Seguridad y privacidad](docs/security.md)
- [Análisis de costos](docs/cost-analysis.md)
