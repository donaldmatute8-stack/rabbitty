# Legal y documentos (rutas para revisión)

> **Revisión completa en un solo archivo:**
> `Docs/OPS/EXPEDIENTE-LEGAL-COMPLETO.md` — texto literal de todos los
> documentos, matriz de revisión, hallazgos y checklist de cierre.

> **Documento rector (decisiones):** `Docs/OPS/MATRIZ-MAESTRA-DECISIONES-LEGALES.md`.
> El expediente transcribe y audita; la matriz decide antes de redactar.


> Versión legal vigente: **2026-12-03.1** (`LEGAL_VERSION` en
> `packages/legal/src/documents.ts`). Si se edita cualquier texto, se sube la
> versión y la huella en ese mismo archivo.

## 1. Documentos canónicos (código)

`packages/legal/src/`

| Archivo | Contenido |
|---|---|
| `documents.ts` | Términos de Plataforma, Anexo de Pagos, Contracargos, DPA, Membresías, Propinas, Aviso de Privacidad, Comodato, Reglamento Bunz, Términos del Rabbitter, Pago de Cuentas de Terceros |
| `contract.ts` | Contrato de afiliado y aceptación |
| `posShiftTerms.ts` | Términos de turnos/terminales POS |
| `index.ts` | Re-exports |

Las versiones y la huella (`LEGAL_VERSION` + `LEGAL_FINGERPRINT`) viven en
`documents.ts`; hay prueba de que la huella corresponde al texto.

## 2. Páginas públicas

| Ruta | Archivo |
|---|---|
| https://www.rabbitty.me/legal | `landing-page/src/app/legal/page.tsx` |
| https://www.rabbitty.me/privacy | `landing-page/src/app/privacy/page.tsx` |
| https://www.rabbitty.me/support | `landing-page/src/app/support/page.tsx` |
| https://www.rabbitty.me/negocios | `landing-page/src/app/negocios/page.tsx` |
| https://admin.rabbitty.me/privacy | `apps/admin/src/app/privacy/page.tsx` |

## 3. Expediente legal interno (Docs)

`Docs/legal/` (índice en `00-INDICE-Y-ESTADO.md`):

- `01-TERMINOS-AFILIADOS.md`
- `02-ANEXO-PAGOS.md`
- `03-COMODATO-EQUIPOS.md` · `03B-OPCION-VENTA.md`
- `04-CHARGEBACKS-Y-REEMBOLSOS.md`
- `05-AVISO-PRIVACIDAD.md` · `05-CLAUSULAS-DPA-Y-SOLICITUD.md`
- `06-TERMINOS-RABBITTER.md` · `06-AUDITORIA-PASSKEYS.md`
- `07-ECONOMIA-BUNZ.md` · `07-EVIDENCIA-ACEPTACION-E2E.md`
- `08-ANEXO-B-CONDICIONES.md` · `08-ANEXOS-OPERATIVOS.md`
- `09-ACEPTACION-Y-CORREOS.md` · `09-MEMORANDUM-FISCAL-BORRADOR.md`
- `10-BRIEF-FINTECH-ART24.md` · `11-PLAN-DEPURACION-SANDBOX.md`
- `12-ANEXO-A-626-PLANTILLA.md` · `13-CHECKLIST-CORPORATIVO-INTERNO.md`
- `14-INFORME-OBSERVACIONES-2026-11-19.md` · `15-EXPEDIENTE-BUNZ.md`
- `16-MATRIZ-TRATAMIENTOS.md`
- `01-RAT-REGISTRO-ACTIVIDADES.md`, `02-MATRIZ-CONSERVACION.md`,
  `03-PROCEDIMIENTO-ARCO.md`, `04-MATRIZ-PROVEEDORES-DPA.md`

Documentos sueltos relevantes:

- `Docs/AVISO-DE-PRIVACIDAD-RABBITTY.md`
- `Docs/AUDITORIA-LEGAL-PRIVACIDAD-HALLAZGOS-Y-CIERRE-2026-11-07.md`
- `Docs/MCCE-CONTRATO-AFILIADO-v1.0.md`, `MCCE-CONTRATO-MARCO-v1.2.md`,
  `MCCE-CONTRATO-ECONOMICO-HIBRIDO-v1.0.md`, `MCCE-EXPEDIENTE-LEGAL-OPERATIVO-v1.2.md`,
  `MCCE-PAQUETE-FISCAL-LEGAL-PRIVACIDAD.md`, `MCCE-LEGAL-PENDIENTES-PARA-LLENAR.md`,
  `MCCE-ONBOARDING-CONTRATO-FIRMA-v1.0.md`, `MCCE-REVISION-LEGAL-v1.0.md`
- `Docs/PAYMENTS/` (estrategia Rabbitty Pay, hardware, PSP, terminal)
- `Docs/ECONOMIA/LA-MADRIGUERA-LEGAL.md`

## 4. Dónde se registra la aceptación

- Alta de afiliado: `ownedBusinesses.verificationData` con `contractVersion`,
  firma, fecha, IP y user agent (`/api/apply`).
- Pedidos y pagos: `order_events` (aceptación de pago de terceros).
- Membresías y turnos: sus propios términos (`posShiftTerms`, membresías).

## 5. Checklist de revisión legal

- [ ] Versión vigente en `documents.ts` coincide con la publicada.
- [ ] `/legal` y `/privacy` muestran esa versión.
- [ ] El alta guarda `contractVersion` correcto.
- [ ] Aviso de privacidad incluye tratamientos nuevos (citas, seña, agregadores).
- [ ] Términos cubren LITE, citas y cobro con tarjeta.
- [ ] DPA y matriz de tratamientos actualizados si se agrega un proveedor.

### Documentos de trabajo de la revisión (2026-12-10)

- `Docs/OPS/MATRIZ-MAESTRA-DECISIONES-LEGALES.md` — documento rector (D1–D19).
- `Docs/OPS/D2-DATOS-BUNZ.md` — medición real, hallazgos de integridad y simulación etiquetada.
- `Docs/OPS/SESION-D3-D4.md` — preguntas para contador y abogado.
- `Docs/OPS/herramientas/export-bunz.ts` — export de solo lectura por negocio y periodo.
- `Docs/OPS/BRIEF-CAMBIOS-D1.1-D2.1.md` — brief de cambios, pendiente de aprobación.
