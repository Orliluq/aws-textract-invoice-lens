# Análisis de costos — Invoice Lens

El costo operativo real depende de la región de AWS, el volumen mensual de facturas y la retención en S3. Este modelo resume los componentes que intervienen en la **Etapa 1 (MVP síncrono)**.

## Servicios que generan costo

| Servicio | Unidad de cobro | Rol en Invoice Lens |
|---|---|---|
| **Amazon Textract (`AnalyzeExpense`)** | Por página procesada | Componente principal del costo por documento (1 página = 1 unidad en Etapa 1). |
| **Amazon S3** | Almacenamiento GB/mes + solicitudes `PUT`/`GET`/`LIST` | Almacena temporalmente el documento y el JSON de sesión (expiración automática a 1 día). |
| **AWS Lambda** | Solicitudes + GB-segundo de cómputo | Orquesta URLs prefirmadas, validación y llamada a `AnalyzeExpense` (512 MB configurados). |
| **API Gateway (HTTP API)** | Por millón de solicitudes | Más económico (~70% menos por petición) que REST API para proxy HTTP con JWT nativo. |
| **Amazon Cognito** | Usuarios activos mensuales (MAU) | Autenticación JWT; incluye nivel gratuito amplio en planes estándar. |
| **AWS Amplify Hosting** | Minutos de build + GB servidos | Alojamiento del frontend Next.js. |

## Palancas de optimización aplicadas en el diseño

1. **Expiración a 1 día en S3 + `DELETE /documents/{id}`:** evita acumulación indefinida de PDFs e imágenes.
2. **Carga directa a S3 con URL prefirmada:** evita transferir archivos por API Gateway y evita consumir memoria/tiempo de ejecución Lambda durante la subida.
3. **HTTP API en lugar de REST API:** reduce el costo por petición y aprovecha el autorizador JWT nativo sin Lambda Authorizer adicional.
4. **Validación previa de formato, tamaño, encriptación y páginas:** rechaza documentos inválidos o multipágina antes de invocar `AnalyzeExpense` para no pagar páginas que fallarían en Textract.

> Para estimar presupuestos exactos, consulta la página oficial de precios de Amazon Textract para tu región objetivo (donde deben residir tanto el bucket S3 como Textract para evitar cargos de transferencia interregional y cumplir requisitos de servicio).
