# Matriz maestra de decisiones legales — Rabbitty

> Documento rector de trabajo. **No es texto legal publicado** y no sustituye el
> dictamen de un abogado mexicano. Su función es decidir antes de redactar.
>
> Base: `Docs/OPS/EXPEDIENTE-LEGAL-COMPLETO.md` (versión legal 2026-12-03.1,
> huella 70fd9468d159a7bd). Revisión estratégica del 10 de diciembre de 2026.
>
> Regla de oro: **ninguna cláusula se modifica hasta que su decisión esté
> APROBADA aquí.** Un solo corte de versión, no correcciones sueltas.

---

## 0. Cómo se usa

Cada decisión tiene un identificador (D1…D19), un estado y un aprobador. El
estado solo avanza en este orden:

| Estado | Significado | Quién lo mueve |
|---|---|---|
| `ABIERTA` | Planteada, sin propuesta cerrada | Fundador |
| `PROPUESTA` | Hay regla recomendada y análisis de impacto | Fundador |
| `APROBADA` | Regla elegida, con evidencia de la aprobación | Fundador (+ abogado/contador si aplica) |
| `EN REDACCIÓN` | Se está escribiendo el texto canónico | Técnico |
| `BLOQUEADA` | Espera dictamen externo; no se redacta | Abogado |
| `CERRADA` | Texto publicado, versión y aceptación verificadas | Técnico |

Reglas:

1. Una decisión por fila. Si una fila mezcla dos reglas, se parte.
2. El aprobador se registra con fecha y medio (correo o commit). Sin eso, no es `APROBADA`.
3. Ninguna decisión se aprueba "porque es lo que dice el producto hoy": el texto manda sobre la operación o se cambia la operación.
4. Las decisiones `BLOQUEADA` no se redactan ni se despliegan.
5. Este documento se versiona en git; el texto legal, solo en el corte de la Fase 4.

### Qué no hace este documento

- No corrige contradicciones: las resuelve primero.
- No afirma que un contrato deba registrarse ante PROFECO: lo clasifica.
- No sustituye el dictamen sobre LFITF, privacidad, PROFECO ni estructura societaria.
- No modifica `packages/legal/**` ni `LEGAL_VERSION`.

---

## 1. Decisiones que definen el modelo (Fase 1)

### D1 — Saldo Bunz al cerrar la cuenta

| Campo | Valor |
|---|---|
| Estado | `PROPUESTA` |
| Prioridad | Crítica |
| Aprueba | Fundador + abogado |
| Documentos afectados | `rabbitter` §8; `bunz` §4 y §9; `terminos` §10; `privacidad` §6 |
| Bloquea a | D15, D16, D17 (corte de versión) |

**Problema.** `bunz` §4 dice que los Bunz de una cuenta registrada no vencen ni
se cancelan por inactividad. `rabbitter` §8 conserva el saldo 30 días al cerrar
la cuenta y después lo cancela. Son reglas incompatibles.

**Regla recomendada.**

1. Cerrar la cuenta **detiene el acceso y las operaciones**, no extingue el saldo.
2. El saldo pasa a **estado de cuenta cerrada**: consultable con verificación,
   sin posibilidad de ganar ni canjear, con opción de transferir antes del cierre.
3. Plazo propuesto: **24 meses** con avisos a los 6 y a los 23 meses.
4. Al vencer, **no se cancela en automático**: se mantiene bloqueado y se revisa
   por lote con decisión documentada. La cancelación silenciosa queda prohibida.
5. La inactividad **no** es cierre: nunca dispara la misma regla.

**Alternativas descartadas.** Cancelar a los 30 días (contradice la promesa y
genera pérdida de un beneficio ya ganado); conservar sin plazo (coste de datos y
privacidad sin finalidad).

**Impacto en producto.** Estado de cuenta cerrada, reactivación verificada,
avisos programados, transferencia previa al cierre y reporte de saldos cerrados.
No requiere cambio de esquema hasta que se apruebe el plazo.

**Criterio de cierre.** Una sola regla redactada igual en `bunz` y `rabbitter`,
con flujo probado de cierre → aviso → reactivación → vencimiento.

---

### D2 — Compensación entre afiliados

| Campo | Valor |
|---|---|
| Estado | `PROPUESTA` |
| Prioridad | Crítica |
| Aprueba | Fundador + abogado + contador |
| Documentos afectados | `bunz` §3 y §9; `payments`; `contract.ts` (obligaciones) |
| Bloquea a | D3 (si hay dinero entre afiliados), D16 |

**Problema.** `bunz` §9 afirma que la redención "se compensa en la red conforme al
libro", sin fórmula, periodicidad ni resolución de diferencias. El libro prueba
qué ocurrió; no crea obligaciones por sí solo.

**Opciones.**

| Opción | Mecánica | Ventaja | Riesgo |
|---|---|---|---|
| **A. Neteo en unidades** (recomendada) | Cada emisión registra unidades respaldadas por el negocio. Cada redención consume unidades del fondo. Mensualmente se netea emisión contra redención por negocio; el saldo se expresa **en Bunz**, no en dinero | Conserva la naturaleza promocional; no hay "precio por Bunz"; simple de auditar | Un negocio que redime mucho acumula crédito que no puede usar si no emite |
| **B. Fondo en dinero** | El negocio aporta efectivo al emitir y el que redime recibe efectivo | Compensa al que atiende la redención | Se parece a un sistema de pagos y a un precio por unidad: riesgo regulatorio y fiscal |

**Regla recomendada.** Opción A, con límites por ciclo, estado de cuenta mensual
por negocio y procedimiento de disputa. La opción B **solo** con dictamen expreso.

**Qué debe definir la regla.** Evento que genera la obligación; cálculo del
respaldo; acreditación de la redención; periodicidad; diferencias y reversiones;
salida de un afiliado; límites ante concentración de redenciones.

**Impacto en producto.** Estado de cuenta de red por ciclo, neteo, alertas de
concentración y flujo de disputa. El libro de emisión/redención ya existe; falta
la liquidación entre negocios y su reporte.

**Criterio de cierre.** Fórmula escrita, ejemplo numérico con datos reales de un
ciclo, y reporte disponible en el panel del negocio.

---

### D3 — Comisiones por modalidad de cobro

| Campo | Valor |
|---|---|
| Estado | `PROPUESTA` |
| Prioridad | Crítica |
| Aprueba | Fundador (+ contador para IVA) |
| Documentos afectados | `payments` §1–3 y §7; `terminos` §5; `contract.ts` (capacidad) |
| Bloquea a | D10, D13, D16 |

**Problema.** `payments` fija 3.8 % sobre pedidos de la app. No define LITE de
monto libre, seña de cita, pedidos de marketplace ni cargos por servicio. Son
flujos ya en producción.

**Regla recomendada por modalidad** (propuesta, no aprobada):

| Modalidad | Comisión de plataforma | Base | Nota |
|---|---|---|---|
| Pedido de la app | 3.8 % | Total menos la parte pagada con Bunz | Regla vigente, sin cambio |
| LITE, cobro de monto libre | **Por decidir** (recomendado 0 %) | — | Si se cobra, definir base y quién la paga |
| Seña de cita | **Por decidir** (recomendado 0 % sobre la seña) | Servicio cobrado por la app, si aplica | Evitar cobrar dos veces |
| Marketplace (Uber Eats/Rappi/Didi) | **Por decidir** (recomendado 0 % adicional) | — | El marketplace ya cobra; definir quién reembolsa |
| Cargo por servicio | No es comisión | — | Debe mostrarse aparte |

**Prohibición explícita.** Una misma operación no puede generar dos comisiones de
plataforma. Si un pedido de marketplace se cobra en caja, no se vuelve a cobrar.

**Impacto en producto.** `liteCharge`, seña de cita y bandeja de agregadores ya
existen; falta que la comisión calculada, la factura y el reporte usen la misma
regla por modalidad.

**Criterio de cierre.** Tabla publicada en `payments`, aplicada en servidor, con
prueba por modalidad y factura de ejemplo.

---

### D4 — Entidad que contrata y titularidad de la propiedad intelectual

| Campo | Valor |
|---|---|
| Estado | `ABIERTA` |
| Prioridad | Crítica |
| Aprueba | Fundador + abogado + contador |
| Documentos afectados | `terminos` §1; `contract.ts` (partes); `payments` §7; D10 y D12 |
| Bloquea a | D6, D9, D10, D12, D17 |

**Problema.** Todo se celebra con MXHUB ECOSISTEMA BLOCKCHAIN, S.A. DE C.V. Si
una LLC será titular del software o de la marca, hoy no hay documento que lo
declare ni que ligue la licencia, la facturación ni el tratamiento de datos.

**Decisiones que hay que tomar juntas.**

1. Quién contrata con el afiliado y con el Rabbitter.
2. Quién es dueño del código, la marca RABBITTY/AGOD, los diseños y la base de datos.
3. Quién factura la comisión y quién es comercio de registro en Stripe Connect.
4. Cómo se licencia la PI a la operadora y cómo se refleja en los contratos.
5. Qué entidad trata datos y con qué rol (responsable o encargado).

**Regla recomendada.** MXHUB contrata, factura y opera en México; la LLC (si
existe) es titular de PI y licencia a MXHUB; el tratamiento intragrupo se cubre
con D12. Confirmar con el abogado y el contador antes de redactar.

**Impacto en producto.** Entidad que aparece en páginas legales, factura de
comisión, cuentas de Stripe y avisos de privacidad.

**Criterio de cierre.** Una sola entidad identificada por relación, cadena de
licencia firmada y facturación coherente con el contrato.

---

## 2. Cumplimiento (Fase 2)

### D5 — Conservación por categorías

| Campo | Valor |
|---|---|
| Estado | `PROPUESTA` |
| Prioridad | Alta |
| Aprueba | Abogado + técnico |
| Documentos afectados | `privacidad` §6; `pago-terceros` §5; `dpa` §8 |

**Precisión.** No está probado que exista contradicción: `pago-terceros` exige 5
años para la evidencia de aceptación y `privacidad` da 12 meses a bitácoras. Solo
hay conflicto **si la aceptación vive únicamente dentro de la bitácora**.

**Regla recomendada.** Separar cuatro categorías, cada una con finalidad, plazo,
acceso, bloqueo y eliminación:

| Categoría | Plazo propuesto | Dónde debe vivir |
|---|---|---|
| Evidencia contractual y aceptaciones | 5 años o más según obligación | Expediente de contratación, no bitácora |
| Evidencia de pagos y conciliación | 5 años | Libro de pagos |
| Bitácoras de seguridad y accesos | 12 meses | Bitácora técnica |
| Registros operativos (tickets, turnos) | 5 años | Operación |

**Criterio de cierre.** Cada tipo de registro con su tabla o almacenamiento
declarado, su job de retención y una prueba de que la aceptación sobrevive al
borrado de bitácoras.

---

### D6 — Privacidad conforme a la ley vigente

| Campo | Valor |
|---|---|
| Estado | `BLOQUEADA` (requiere dictamen) |
| Prioridad | Alta |
| Aprueba | Abogado + responsable de privacidad |
| Documentos afectados | `privacidad` §1, §4, §7, §9; `dpa` |

**Puntos a verificar** (según la revisión del 10 de diciembre de 2026):

- Designación expresa de persona o departamento para derechos ARCO.
- Aviso simplificado cuando los datos se obtienen electrónicamente.
- Clasificación de transferencias a terceros y a entidades del grupo.
- Procedimientos de bloqueo y supresión alineados a los plazos legales.
- Referencias institucionales actualizadas a la autoridad vigente.
- Plazos de respuesta 20/15 días hábiles y ampliación, ya contemplados en el aviso.

**Nota.** La revisión debe confirmar el texto vigente y sus transitorios. No se
redacta hasta tener esa confirmación por escrito.

---

### D7 — Clasificación frente a PROFECO

| Campo | Valor |
|---|---|
| Estado | `BLOQUEADA` (requiere dictamen) |
| Prioridad | Alta |
| Aprueba | Abogado |
| Documentos afectados | `terminos`; `contract.ts`; `membresias` |

**Precisión.** No se afirma que Rabbitty incumpla por no registrar. PROFECO
distingue registro obligatorio (cuando una ley o NOM lo exige) de registro
voluntario. Hay que clasificar por relación:

1. MXHUB ↔ afiliado comercial.
2. Rabbitty ↔ Rabbitter.
3. Membresía vendida por el negocio afiliado.
4. Servicios de pago y proveedores externos.

**Criterio de cierre.** Tabla de clasificación firmada por el abogado, con la
decisión de registrar o no cada modelo y su fundamento.

---

### D8 — Menores y representantes

| Campo | Valor |
|---|---|
| Estado | `PROPUESTA` |
| Prioridad | Media-alta |
| Aprueba | Fundador + abogado |
| Documentos afectados | `rabbitter` (nuevo apartado); `pago-terceros` §11; `contract.ts` |

**Regla recomendada.** Edad mínima 18 años para cuenta y para pagar cuentas de
terceros; detección y suspensión de la función, no del saldo; ruta de
autorización de quien ejerza la patria potestad; representante legal con
facultades declaradas y evidencia razonable.

**Impacto en producto.** Verificación de edad en el alta, reporte de cuenta de
menor y bloqueo selectivo de la función de pago.

---

### D9 — DPA: incidentes, subencargados e intragrupo

| Campo | Valor |
|---|---|
| Estado | `PROPUESTA` |
| Prioridad | Alta |
| Aprueba | Abogado + privacidad |
| Documentos afectados | `dpa` §4, §6, §8; `privacidad` §4 |

**Regla recomendada.** Plazo de notificación al afiliado (propuesta: 48 horas
desde la confirmación) y a la autoridad conforme a la ley; lista nominal de
subencargados con función y país; auditoría con alcance y coste; cláusula
intragrupo cuando existan dos entidades.

**Criterio de cierre.** DPA con anexo de subencargados y acuerdo intragrupo
firmado o plantilla aprobada.

---

## 3. Documentos complementarios (Fase 3)

### D10 — Licencia de propiedad intelectual y software

| Campo | Valor |
|---|---|
| Estado | `ABIERTA` (depende de D4) |
| Prioridad | Alta |
| Aprueba | Fundador + abogado |

Contenido mínimo: titularidad, licencia (exclusiva o no, territorio), sublicencia
a la operadora y a los afiliados, mejoras y obras derivadas, datos, terminación y
ley aplicable. Debe coordinar con D4 y D12.

---

### D11 — Política de uso aceptable y seguridad

| Campo | Valor |
|---|---|
| Estado | `PROPUESTA` |
| Prioridad | Media-alta |
| Aprueba | Fundador + abogado |

Contenido mínimo: conductas prohibidas; accesos y credenciales; suspensión
cautelar, plazo de subsanación y apelación; reporte de vulnerabilidades; respuesta
a incidentes. Se coordina con `terminos` §4 y §9 y con `dpa` §6. Puede absorber el
contenido hoy disperso, sin duplicarlo.

---

### D12 — Acuerdo intragrupo de tratamiento y transferencia

| Campo | Valor |
|---|---|
| Estado | `ABIERTA` (depende de D4 y D6) |
| Prioridad | Alta |
| Aprueba | Abogado + privacidad |

Contenido mínimo: entidades y roles por tratamiento y país; transferencias,
finalidades y bases legales; seguridad, incidentes, auditoría, conservación y
devolución. Coordina con `privacidad` §4 y `dpa` §8.

---

### D13 — Anexo fiscal y operativo

| Campo | Valor |
|---|---|
| Estado | `ABIERTA` |
| Prioridad | Alta |
| Aprueba | Contador + fundador |

Quién factura, cuándo, por qué concepto y bajo qué régimen; CFDI de comisión;
tratamiento de propinas; retenciones; constancia de situación fiscal; qué se
factura en LITE, citas y agregadores. Hoy solo existe `payments` §7.

---

### D14 — Comodato: acta y condiciones

| Campo | Valor |
|---|---|
| Estado | `CONDICIONAL` |
| Prioridad | Baja mientras no haya hardware |
| Aprueba | Fundador + abogado |

El documento existe como borrador no publicado. Falta acta modelo, tabla de
valores de reposición y seguro. Se activa el día que se entregue el primer equipo.

---

## 4. Cierre técnico (Fase 4)

| ID | Tarea | Estado | Depende de |
|---|---|---|---|
| D15 | Redactar los cambios aprobados en `packages/legal/**` | `ABIERTA` | D1–D14 aprobadas |
| D16 | Subir `LEGAL_VERSION` y recalcular `LEGAL_CONTENT_HASH` | `ABIERTA` | D15 |
| D17 | Versionar aceptaciones y migrar las vigentes | `ABIERTA` | D16 |
| D18 | Probar el flujo de aceptación y conservar evidencia | `ABIERTA` | D17 |
| D19 | Revisar staging y páginas públicas antes de desplegar | `ABIERTA` | D18 |

Regla del corte: **una sola subida de versión** para todo el paquete aprobado. Si
una decisión queda `BLOQUEADA`, no se incluye y no se sube versión por ella.

---

## 5. Matriz resumen

| ID | Decisión | Fase | Prioridad | Estado | Aprueba | Bloquea |
|---|---|---|---|---|---|---|
| D1 | Saldo Bunz al cerrar cuenta | 1 | Crítica | `PROPUESTA` | Fundador + abogado | D15–D17 |
| D2 | Compensación entre afiliados | 1 | Crítica | `PROPUESTA` | Fundador + abogado + contador | D3, D16 |
| D3 | Comisiones por modalidad | 1 | Crítica | `PROPUESTA` | Fundador + contador | D10, D13, D16 |
| D4 | Entidad y titularidad de PI | 1 | Crítica | `ABIERTA` | Fundador + abogado + contador | D6, D9, D10, D12, D17 |
| D5 | Conservación por categorías | 2 | Alta | `PROPUESTA` | Abogado + técnico | D15 |
| D6 | Privacidad ley vigente | 2 | Alta | `BLOQUEADA` | Abogado + privacidad | D12, D15 |
| D7 | Clasificación PROFECO | 2 | Alta | `BLOQUEADA` | Abogado | D15 |
| D8 | Menores y representantes | 2 | Media-alta | `PROPUESTA` | Fundador + abogado | D15 |
| D9 | DPA: incidentes, subencargados, intragrupo | 2 | Alta | `PROPUESTA` | Abogado + privacidad | D12, D15 |
| D10 | Licencia de PI y software | 3 | Alta | `ABIERTA` | Fundador + abogado | D15 |
| D11 | Uso aceptable y seguridad | 3 | Media-alta | `PROPUESTA` | Fundador + abogado | D15 |
| D12 | Acuerdo intragrupo | 3 | Alta | `ABIERTA` | Abogado + privacidad | D15 |
| D13 | Anexo fiscal | 3 | Alta | `ABIERTA` | Contador + fundador | D15 |
| D14 | Comodato: acta y condiciones | 3 | Baja | `CONDICIONAL` | Fundador + abogado | D15 |
| D15 | Redacción en archivos canónicos | 4 | — | `ABIERTA` | Técnico | D16 |
| D16 | Versión y huella | 4 | — | `ABIERTA` | Técnico | D17 |
| D17 | Versionar aceptaciones | 4 | — | `ABIERTA` | Técnico | D18 |
| D18 | Prueba de aceptación y evidencia | 4 | — | `ABIERTA` | Técnico | D19 |
| D19 | Staging y revisión pública | 4 | — | `ABIERTA` | Técnico + fundador | Despliegue |

---

## 6. Mapa documento ↔ decisión

| Documento | Decisiones que lo tocan |
|---|---|
| `terminos` | D1 (retención), D3 (comisiones), D4 (entidad), D7 (PROFECO), D11 (uso aceptable), D15 |
| `payments` | D2 (si hay dinero entre afiliados), D3 (modalidades), D13 (fiscal) |
| `chargebacks` | D3 (marketplace), D5 (evidencia), D13 |
| `dpa` | D5, D6, D9, D12 |
| `membresias` | D3 (seña/servicio), D7, D13 |
| `propinas` | D13 |
| `privacidad` | D1 (saldo cerrado), D5, D6, D9, D12 |
| `equipos` | D14 |
| `bunz` | D1, D2, D3, D4 |
| `rabbitter` | D1, D4, D8, D11 |
| `pago-terceros` | D5, D8, D11 |
| `contract.ts` | D2, D3, D4, D8, D11 |
| `posShiftTerms.ts` | D8, D11 |

---

## 7. Registro de decisiones

Formato para cada aprobación. La primera fila queda vacía hasta que exista.

| Fecha | ID | Regla aprobada | Aprobó | Medio | Nota |
|---|---|---|---|---|---|
| — | — | — | — | — | — |

---

## 8. Riesgos de no decidir

| Si no se decide | Efecto |
|---|---|
| D1 | Contradicción visible en dos documentos que el usuario acepta; reclamación por saldo cancelado |
| D2 | Red que crece sin saber quién paga la redención; el libro no exonera |
| D3 | Cobro sin base contractual en LITE, citas o marketplace; riesgo de doble cobro |
| D4 | Contratos, facturación y datos firmados por una entidad que no será la titular |
| D5 | Evidencia que se borra antes del plazo que el propio contrato promete |
| D6 | Aviso de privacidad desalineado de la ley vigente |
| D7 | Registro innecesario o falta de registro obligatorio, sin clasificación previa |

---

## 9. Siguiente paso

Abrir **D1** y **D2** en ese orden: son las dos que cambian producto y redacción a
la vez. D3 y D4 se resuelven con el contador y el abogado en la misma sesión.

Ninguna se redacta hasta que esta matriz tenga la fila `APROBADA` con fecha y
aprobador.
