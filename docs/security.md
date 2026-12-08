# Seguridad y privacidad — Invoice Lens

Las facturas contienen datos sensibles (razones sociales, direcciones, identificadores fiscales e importes financieros). Estas medidas están incorporadas desde el diseño base (`backend/template.yaml` y `backend/src/`):

1. **Amazon S3 privado y cifrado:**
   - `PublicAccessBlockConfiguration` con los cuatro bloqueos activados (`true`).
   - Cifrado en reposo (`SSEAlgorithm: AES256`).
   - Política de bucket que rechaza cualquier tráfico sin TLS (`aws:SecureTransport: false` -> `Deny`).

2. **Aislamiento estricto por usuario y claves generadas en servidor:**
   - El navegador nunca envía una ruta o clave S3.
   - Lambda obtiene `sub` exclusivamente desde los claims validados del autorizador JWT de Cognito (`event.requestContext.authorizer.jwt.claims.sub`) y construye claves bajo `users/{sub}/{documentId}/`.

3. **URLs prefirmadas de corta duración:**
   - `PUT` de carga: expira en **300 segundos**.
   - `GET` de vista previa: expira en **900 segundos**.

4. **Autenticación SPA sin secretos en navegador:**
   - Cliente público de Cognito (`GenerateSecret: false`) con flujo **Authorization Code + PKCE** y revocación de tokens habilitada.

5. **Permisos IAM mínimos:**
   - La función Lambda únicamente tiene `s3:ListBucket` condicionado al prefijo `users/*`, `s3:GetObject`/`s3:PutObject`/`s3:DeleteObject` sobre `${Bucket.Arn}/users/*` y `textract:AnalyzeExpense` (`AnalyzeExpense` no soporta restricción por ARN de recurso en IAM, por lo que usa `Resource: "*"`).

6. **Validación en frontend y backend:**
   - Verificación de MIME (`application/pdf`, `image/png`, `image/jpeg`), tamaño máximo (`10 MB`), firmas binarias (`%PDF-`, cabecera PNG/JPEG), bloqueo de PDFs cifrados (`/Encrypt`) y verificación de UUIDv4 para `documentId`.

7. **Retención mínima y eliminación bajo solicitud:**
   - Regla de ciclo de vida en S3 (`ExpirationInDays: 1`) para expirar documentos temporales.
   - Endpoint `DELETE /documents/{id}` para borrado inmediato por parte del usuario.

8. **Logs limpios:**
   - Los logs de Lambda registran únicamente identificadores operativos (`documentId`, ruta, código de error), nunca el contenido de facturas, campos extraídos ni tokens JWT.

9. **Regla Human-in-the-Loop:**
   - Ningún endpoint, política o exportación aprueba pagos automáticamente.
