# Expediente legal completo — Rabbitty

> Documento generado desde el código. No se edita a mano.
>
> **Documento rector de trabajo:** `Docs/OPS/MATRIZ-MAESTRA-DECISIONES-LEGALES.md`.
> Este expediente es la transcripción literal y la auditoría; la matriz decide antes
> de redactar y prevalece si hay discrepancia.
>
> Fuente única: **packages/legal/src/documents.ts**, **contract.ts** y **posShiftTerms.ts**.

| Dato | Valor |
|---|---|
| Versión legal | 2026-12-03.1 |
| Huella del texto | 70fd9468d159a7bd |
| Contrato de Participación | 2026.11-v1.2 (approved, aprobado 2026-11-08) |
| Términos de turno POS | 2026-11-29 |
| Generado | 2026-12-10 |

Regenerar: el texto de este documento es copia literal de los archivos fuente; si cambian, se vuelve a extraer y se sube la versión.

---

## 0. Cómo leer este documento

1. **Sección 1**: índice con slug, audiencia y si está publicado.
2. **Sección 2**: texto LITERAL de los documentos publicados y del borrador de comodato.
3. **Sección 3**: Contrato de Participación, literal.
4. **Sección 4**: Autorización de Renovación de Turno POS, literal.
5. **Sección 5**: matriz de revisión, documento por documento.
6. **Sección 6**: hallazgos concretos sobre el texto actual, con cita de sección.
7. **Sección 7**: checklist de cierre y responsables.
8. **Sección 8**: documentos de trabajo que no son texto publicado.

Todo lo marcado **[REVISAR-ABOGADO]** ya viene así en el código y no debe considerarse definitivo.

---

## 1. Índice de documentos

| # | Documento | Slug | Audiencia | Publicado |
|---|---|---|---|---|
| 1 | Términos y Condiciones de la Plataforma | terminos | Afiliados (negocios) | Sí |
| 2 | Anexo de Pagos — comisiones, liquidaciones y contracargos | payments | Afiliados (negocios) | Sí |
| 3 | Anexo de Contracargos y Reembolsos | chargebacks | Afiliados (negocios) | Sí |
| 4 | Acuerdo de Tratamiento de Datos Personales (DPA) | dpa | Afiliados (negocios) | Sí |
| 5 | Política de Membresías y Suscripciones | membresias | Comensales y afiliados | Sí |
| 6 | Política de Propinas y Distribución | propinas | Comensales y afiliados | Sí |
| 7 | Aviso de Privacidad | privacidad | Comensales, personal y afiliados | Sí |
| 8 | Contrato de Comodato de Equipos | equipos | Afiliados con lector o impresora de Rabbitty | NO (borrador) |
| 9 | Reglamento de la Economía Bunz | bunz | Comensales y afiliados | Sí |
| 10 | Términos de Uso del Rabbitter | rabbitter | Comensales | Sí |
| 11 | Términos del Pago de Cuentas de Terceros | pago-terceros | Comensales (quien paga y quien recibe el pago) | Sí |
| 12 | Contrato de Participación | contrato | Afiliados | Sí (aceptación al alta) |
| 13 | Autorización de Renovación de Turno POS | turnos-pos | Afiliados | Sí (aceptación en panel) |

---

## 2. Documentos publicados (texto literal)

### 2.1. Términos y Condiciones de la Plataforma

| Campo | Valor |
|---|---|
| Slug | terminos |
| Audiencia | Afiliados (negocios) |
| Versión | 2026-12-03.1 |
| Actualizado | 19 de noviembre de 2026 (rev. 1) |
| Publicado | Sí |

**Resumen:** Reglas del servicio para el comercio: quién presta el servicio, qué hace Rabbitty y qué no, qué se espera de ti, cómo se suspende y cómo se limita la responsabilidad.

#### 1. Partes, entidad y documentos que rigen

Quien presta el servicio es MXHUB ECOSISTEMA BLOCKCHAIN, S.A. DE C.V. (en adelante «Rabbitty»), RFC MEB2402087Z3, con domicilio en Lázaro Cárdenas 74, Col. Dorada, C.P. 63732, Bucerías, Nayarit, México. Contacto contractual: hola@rabbitty.me.

Al aceptar estos Términos celebras un contrato de prestación de servicios tecnológicos con Rabbitty, por tiempo indefinido y sin exclusividad. No hay relación laboral, sociedad ni representación entre las partes.

Documentos que rigen la relación, en este orden: (1) estos Términos; (2) el Anexo de Pagos; (3) el Anexo de Contracargos y Reembolsos; (4) el Acuerdo de Tratamiento de Datos (DPA) cuando Rabbitty trate datos por tu cuenta; (5) el Reglamento de la Economía Bunz; (6) el Contrato de Comodato y su acta, si hay equipos. En caso de conflicto prevalece el documento específico sobre el general, y los Términos sobre cualquier comunicación comercial.

La aceptación es electrónica y queda registrada con fecha, usuario, correo, versión e identificadores técnicos de la conexión. Puedes pedir copia escribiendo a hola@rabbitty.me.

Rabbitty puede actualizar los documentos con 30 días naturales de aviso por correo al contacto registrado y aviso en el panel, indicando la fecha efectiva. La aceptación de una versión nueva es requisito para seguir operando.

#### 2. Qué es y qué no es Rabbitty

Rabbitty presta servicios de punto de venta, comandas, cocina, lealtad, membresías y herramientas de cobro. El Afiliado es el comercio que se da de alta y opera el sistema.

Rabbitty no es institución financiera, no capta recursos del público y no es adquiriente de tarjetas. Los cobros con tarjeta se procesan con proveedores autorizados bajo sus propias reglas; su disponibilidad y sus tiempos de abono dependen de esos proveedores.

Rabbitty no emite el CFDI del cobro presencial: la facturación del consumo es responsabilidad del Afiliado con su PAC. La comisión de plataforma se factura por separado conforme al Anexo de Pagos.

Los Bunz son un programa de lealtad, no dinero, y se rigen por el Reglamento de la Economía Bunz.

El Afiliado es el único responsable del producto o servicio que vende, de sus precios, de su higiene, de sus permisos y de sus obligaciones laborales y fiscales.

#### 3. Cuenta, accesos y responsabilidad

El Afiliado responde por la veracidad de sus datos, por el uso de sus usuarios y terminales, y por custodiar sus credenciales y PIN. Cada persona debe tener su propio usuario: las credenciales compartidas son responsabilidad del Afiliado.

Las operaciones registradas con una credencial o dispositivo del Afiliado se presumen realizadas por personal autorizado. Es una presunción que admite prueba en contrario: la bitácora, los controles de acceso y el análisis del sistema pueden desvirtuarla.

Si el Afiliado detecta un acceso no autorizado debe reportarlo a hola@rabbitty.me. Rabbitty revisa la bitácora y las sesiones involucradas y responde por escrito con su determinación. El reporte oportuno es requisito para reclamar por operaciones no reconocidas.

El Afiliado mantiene la titularidad de su información operativa (menú, precios, ventas). Rabbitty la usa para prestar el servicio y para analítica agregada, conforme al Aviso de Privacidad.

#### 4. Uso aceptable

No se permite registrar productos o precios falsos, simular ventas, inflar recompensas, alterar totales para evadir comisiones, emitir Bunz sin operación real, revender el servicio ni usar datos de comensales para fines distintos.

El incumplimiento faculta a suspender el servicio y a retener liquidaciones conforme al punto 9, con la evidencia correspondiente.

#### 5. Comisiones y pagos

Las comisiones vigentes son las que muestra el panel y las del Anexo de Pagos aceptado al alta.

Rabbitty puede modificar comisiones con 30 días naturales de aviso por correo y en el panel, indicando la fecha efectiva. Si no estás de acuerdo, puedes dar de baja sin penalidad antes de esa fecha.

Las operaciones realizadas antes de la fecha efectiva conservan la tarifa con la que fueron calculadas.

#### 6. Disponibilidad y soporte

Rabbitty procura disponibilidad continua pero no garantiza un porcentaje mientras dependa de terceros (hosting, base de datos, proveedores de pago y la red del local).

El objetivo de disponibilidad, el horario de soporte y los canales de atención se acuerdan en la propuesta comercial de cada Afiliado. Las interrupciones por mantenimiento programado, fuerza mayor, red del local o terceros no cuentan como incumplimiento.

El cobro con tarjeta requiere conexión. En contingencia se puede cobrar en efectivo y reconciliar después.

#### 7. Datos y tarjetas

El tratamiento de datos personales se rige por el Aviso de Privacidad y, cuando Rabbitty trate datos por cuenta del Afiliado, por el DPA.

Rabbitty nunca recibe ni almacena el número completo de tarjeta, el CVV ni la banda. El cobro presencial ocurre en terminales certificadas que cifran la información. Solo se guardan metadatos (últimos cuatro dígitos, marca, referencia y folio).

#### 8. Equipos

Si Rabbitty entrega equipos, aplica el Contrato de Comodato junto con su acta de entrega-recepción firmada.

El Afiliado responde por el equipo desde su recepción hasta su devolución, salvo desgaste normal. La pérdida, robo o daño por líquidos o mal uso se cobra conforme al acta.

#### 9. Suspensión, retención y limitación de responsabilidad

Rabbitty puede suspender el servicio o retener liquidaciones por: contracargos o disputas en proceso, comisiones devengadas impagas, uso fraudulento comprobado o incumplimiento grave de estos documentos.

Procedimiento: se notifica al Afiliado por correo y en el panel con la causa y la evidencia disponible; se da un plazo razonable para subsanar cuando el incumplimiento sea subsanable; la retención se limita al monto estimado del adeudo o la disputa y se libera el remanente al resolverse. El Afiliado puede pedir revisión por escrito y recibir respuesta motivada.

La responsabilidad total de Rabbitty se limita al monto de comisiones efectivamente cobradas al Afiliado en los tres meses anteriores al hecho que la origine.

No responde por lucro cesante, pérdida de clientela ni daños indirectos. Esta limitación no aplica a dolo o negligencia grave, confidencialidad, tratamiento de datos personales, fondos de terceros ni derechos irrenunciables del consumidor.

#### 10. Terminación

Cualquiera de las partes puede terminar el contrato con 30 días naturales de aviso por escrito. Rabbitty puede terminar de inmediato por uso fraudulento o incumplimiento grave, notificando la causa.

Al terminar: se liquidan las comisiones y saldos pendientes conforme al Anexo de Pagos, se desactivan los accesos, se devuelven los equipos en el plazo del comodato y se conservan los datos con los plazos del Aviso de Privacidad.

Las obligaciones de confidencialidad, datos personales y pago de adeudos sobreviven a la terminación.

#### 11. Ley aplicable y controversias

Estos Términos se rigen por las leyes de los Estados Unidos Mexicanos. Antes de demandar, las partes intentarán resolver la controversia de buena fe por escrito en 30 días.

Si no hay acuerdo, las partes se someten a los tribunales competentes del domicilio de Rabbitty, salvo que la ley disponga otra cosa para relaciones de consumo.

---

### 2.2. Anexo de Pagos — comisiones, liquidaciones y contracargos

| Campo | Valor |
|---|---|
| Slug | payments |
| Audiencia | Afiliados (negocios) |
| Versión | 2026-12-03.1 |
| Actualizado | 19 de noviembre de 2026 (rev. 1) |
| Publicado | Sí |

**Resumen:** Cuánto cuesta cobrar con un método de pago, cuánto cobra Rabbitty por traerte clientes, quién recibe el dinero y cómo se liquida. Los Bunz nunca pagan comisión.

#### 1. Dos conceptos distintos

Costo por uso del riel de cobro: lo que cuesta procesar un pago (terminal, adquirente o pasarela). Se cobra por operación y no es ingreso de Rabbitty.

Comisión de plataforma: lo que Rabbitty cobra por traerte clientes. Se describe en el punto 3 y es independiente del riel.

#### 2. Riel de cobro

El cobro con tarjeta se procesa con terminales certificadas o con la pasarela habilitada. El costo del riel se informa en el panel y en la conciliación de cada liquidación.

Efectivo: se registra en caja y no genera costo de riel. La terminal y su costo se detallan en el acta o en la cotización vigente.

#### 3. Comisión de plataforma

La comisión vigente es de 3.8 % sobre el monto pagado en dinero del pedido.

Base de cálculo: total del pedido menos la parte pagada con Bunz. Los Bunz nunca pagan comisión.

Alcance: pedidos que llegan por la aplicación de Rabbitty. La venta de mostrador cobrada directamente en caja no genera comisión, salvo que se acuerde por escrito un alcance distinto en tu anexo.

La comisión se calcula y se congela al momento de la venta. Un cambio posterior de tarifa no modifica operaciones ya realizadas.

#### 4. Ejemplo

Pedido de $280 pagado en efectivo, hecho por la app: comisión de $10.64 (3.8 %).

El mismo pedido con 40 % pagado en Bunz: la base son $168 y la comisión $6.38.

Pedido pagado 100 % con Bunz: comisión de $0.

#### 5. Flujo del dinero y obligación de liquidar

El dinero del comensal lo recibe el proveedor de pagos (pasarela o adquirente) y se abona a la cuenta del Afiliado o a la cuenta de concentración que se indique por escrito. Rabbitty no custodia fondos del comensal ni del Afiliado; su función es registrar la operación, calcular comisiones y conciliar.

Un pedido se considera pagado cuando el proveedor confirma la autorización y el importe queda liquidado, no cuando el comensal recibe confirmación en pantalla.

La obligación de liquidar al Afiliado nace cuando el proveedor abona el importe. Los tiempos de abono son los del proveedor y se muestran en la conciliación.

El acreedor de la comisión de plataforma es Rabbitty. El acreedor del consumo es el Afiliado. La propina no es ingreso de Rabbitty y se entrega al Afiliado para su reparto al personal.

#### 6. Liquidación, retención y saldos

La comisión se descuenta del importe que se te liquida o se acumula como saldo por cobrar, según el riel utilizado. El detalle por operación está en tu panel (historial de ventas y conciliación).

Retención preventiva: sólo procede por contracargos o disputas en proceso, comisiones devengadas impagas o uso fraudulento comprobado. Se limita al monto estimado del adeudo o la disputa, se notifica por correo y panel con la causa y la evidencia, dura lo que dure la investigación y se libera el remanente al resolverse.

El Afiliado puede pedir revisión por escrito; Rabbitty responde con su determinación y libera el remanente en un plazo máximo de 10 días hábiles desde la resolución, salvo resolución judicial o del proveedor de pagos.

#### 7. IVA y comprobantes

Los importes de comisión se expresan sin IVA. El IVA se suma y se factura conforme a la ley aplicable.

La comisión de plataforma la factura MXHUB ECOSISTEMA BLOCKCHAIN, S.A. DE C.V. (RFC MEB2402087Z3). El consumo lo factura el Afiliado con su propio PAC.

Si el Afiliado requiere una forma distinta de comprobación, se acuerda por escrito antes de la primera liquidación del ciclo; no se aplica retroactivamente.

#### 8. Cambios

Rabbitty puede ajustar la comisión de plataforma con 30 días naturales de aviso por correo al contacto registrado y aviso en el panel, indicando la fecha efectiva.

Si no estás de acuerdo, puedes dar de baja sin penalidad antes de la fecha efectiva. Las operaciones anteriores conservan su tarifa.

La aceptación de este anexo queda registrada con la fecha, la versión y el usuario que la otorgó.

#### 9. Contracargos y reembolsos

Los contracargos se rigen por el Anexo de Contracargos y Reembolsos, publicado y disponible para consulta y aceptación.

Un pedido cancelado o anulado antes de cobrarse no genera comisión; si ya se cobró, la comisión se reversa cuando el reembolso se confirma.

#### 10. Pagos fallidos y devoluciones parciales

Si el proveedor rechaza o revierte una operación, el pedido no se considera pagado y no se genera comisión. Si el Afiliado ya entregó el producto, la pérdida es del Afiliado, salvo que Rabbitty haya causado el error.

En devoluciones parciales, la comisión se recalcula sobre el importe que efectivamente se conserva; el excedente se acredita en la siguiente liquidación.

---

### 2.3. Anexo de Contracargos y Reembolsos

| Campo | Valor |
|---|---|
| Slug | chargebacks |
| Audiencia | Afiliados (negocios) |
| Versión | 2026-12-03.1 |
| Actualizado | 19 de noviembre de 2026 (rev. 1) |
| Publicado | Sí |

**Resumen:** Qué es un contracargo, quién lo asume, qué evidencia se necesita y cómo se reembolsa una venta sin perder el rastro.

#### 1. Definiciones

Contracargo (chargeback): el comensal o su banco impugna un cargo ya autorizado y el emisor lo revierte.

Reembolso: devolución total o parcial que el Afiliado autoriza sobre una venta ya cobrada.

Disputa: etapa previa a la resolución del emisor, en la que se presentan pruebas.

#### 2. Quién asume el contracargo

El contracargo se descuenta al Afiliado porque es quien recibió el importe del consumo y quien puede demostrar la entrega del producto o servicio.

Rabbitty colabora con la evidencia que tiene: ticket, hora, sucursal, método y bitácora de la operación. Si el contracargo es consecuencia de un error atribuible a Rabbitty, este asume el importe.

#### 3. Plazos y evidencia

El Afiliado recibe aviso por correo y en el panel al detectarse la disputa, con el plazo que fije el proveedor de pagos para responder.

Evidencia útil: ticket firmado o comprobante, detalle del pedido, registro de entrega, comunicación con el comensal y bitácora interna. La falta de evidencia en plazo se resuelve a favor del comensal por regla del emisor.

#### 4. Retención preventiva

Mientras la disputa está abierta, Rabbitty puede retener el importe del contracargo de la liquidación correspondiente, sin retener más de ese monto y liberando el remanente al resolverse.

La retención se informa con la causa y se identifica por operación en la conciliación.

#### 5. Reembolsos

El reembolso lo autoriza el Afiliado. Rabbitty ejecuta la devolución por el mismo riel, salvo imposibilidad técnica, y ajusta la comisión de plataforma sobre el importe devuelto.

En reembolsos parciales se recalcula la comisión sobre el importe conservado y el excedente se acredita en la siguiente liquidación.

#### 6. Cancelaciones del pedido

Un pedido cancelado antes de cobrarse no genera comisión ni cargos. Si ya se cobró, se aplica el punto 5.

Cuando el cobro ocurrió en efectivo, el reembolso se realiza en el local y queda registrado en la bitácora para que la conciliación lo refleje.

#### 7. Reclamos y soporte

Cualquier reclamación se envía a hola@rabbitty.me con el folio del pedido. Rabbitty responde por escrito y conserva la evidencia del caso mientras la ley lo exija.

---

### 2.4. Acuerdo de Tratamiento de Datos Personales (DPA)

| Campo | Valor |
|---|---|
| Slug | dpa |
| Audiencia | Afiliados (negocios) |
| Versión | 2026-12-03.1 |
| Actualizado | 19 de noviembre de 2026 (rev. 1) |
| Publicado | Sí |

**Resumen:** Cuándo Rabbitty trata datos por cuenta de tu negocio, con qué instrucciones, qué subencargados usa y cómo se devuelven o suprimen al terminar.

#### 1. Roles

Afiliado (responsable): decide las finalidades y los medios del tratamiento de los datos de sus comensales.

Rabbitty (encargado): trata esos datos únicamente para operar el POS, pedidos, mesas, tickets, reservas y las funciones que el Afiliado tenga activas.

Para datos de cuenta del Afiliado, de su personal y del programa de lealtad, Rabbitty actúa como responsable conforme al Aviso de Privacidad.

#### 2. Objeto y alcance

Datos tratados por cuenta del Afiliado: identificadores del comensal, consumos, tickets, propinas, mesa o sucursal, y registros técnicos de la operación.

Duración: mientras el Afiliado tenga el servicio activo y los plazos de conservación legales.

#### 3. Instrucciones del Afiliado

Rabbitty trata los datos sólo conforme a estas instrucciones y a la configuración que el Afiliado aplique en el producto. Si una instrucción contradice la ley, Rabbitty lo informa y no la ejecuta.

El Afiliado garantiza que cuenta con base legal para tratar los datos que sube al sistema (aviso de privacidad propio, consentimiento u obligación legal).

#### 4. Subencargados

Rabbitty usa proveedores de infraestructura, base de datos, mensajería y pagos. Se listan por categoría y función en el Aviso de Privacidad; los cambios relevantes se avisan con anticipación.

Los subencargados asumen obligaciones equivalentes de confidencialidad y seguridad.

#### 5. Seguridad

Cifrado en tránsito, credenciales de proveedores cifradas en reposo con llave fuera del código, acceso por roles, PIN por empleado, bitácora de operaciones sensibles y rotación periódica de credenciales.

El Afiliado mantiene sus propios controles: usuarios nominales, contraseñas robustas y baja inmediata de personal que deja de laborar.

#### 6. Incidentes

Ante una vulneración que afecte significativamente derechos del titular, Rabbitty informa sin dilación al Afiliado con la información disponible y colabora en la evaluación, el registro y la notificación a titulares y autoridad.

Si el incidente se origina en el entorno del Afiliado, es el Afiliado quien notifica a sus titulares y a la autoridad, con la colaboración técnica de Rabbitty.

#### 7. Derechos de los titulares

Las solicitudes ARCO de comensales se atienden por el Afiliado cuando él es responsable. Rabbitty habilita las herramientas y responde en el plazo legal cuando actúa como responsable.

Rabbitty no responde solicitudes de titulares de un Afiliado sin su instrucción, salvo obligación legal.

#### 8. Devolución, supresión y auditoría

Al terminar el servicio, Rabbitty devuelve o suprime los datos por cuenta del Afiliado conforme al plazo acordado, salvo los que deba conservar por obligación legal.

El Afiliado puede solicitar información razonable sobre medidas de seguridad, con aviso previo y sin comprometer la seguridad de otros clientes.

---

### 2.5. Política de Membresías y Suscripciones

| Campo | Valor |
|---|---|
| Slug | membresias |
| Audiencia | Comensales y afiliados |
| Versión | 2026-12-03.1 |
| Actualizado | 19 de noviembre de 2026 (rev. 1) |
| Publicado | Sí |

**Resumen:** Quién vende la membresía, qué incluye, cómo se renueva, cómo se cancela y qué pasa si el negocio deja de operar.

#### 1. Quién vende y quién opera

La membresía la vende y la presta el negocio afiliado que la publica. Rabbitty administra la tecnología, el cobro y el registro del beneficio; no sustituye al negocio en la prestación.

Antes de contratar se muestra: precio total con impuestos, vigencia, renovación, beneficios incluidos y limitaciones, sucursales participantes y tope por ticket o por ciclo.

#### 2. Vigencia y renovación

La vigencia y el ciclo (semanal, mensual u otro) son los que publique el negocio. Si hay renovación automática, se informa antes de contratar y se puede desactivar antes del siguiente corte.

El cambio de precio se avisa con 30 días naturales. Si no estás de acuerdo, puedes cancelar antes de que entre en vigor y conservas el ciclo ya pagado.

#### 3. Uso del beneficio

Los beneficios aplican en las sucursales y horarios que el negocio indique, con los topes publicados. El uso es personal y requiere tu cuenta activa.

Los beneficios no son acumulables entre ciclos ni canjeables por efectivo, salvo que el negocio lo indique expresamente.

#### 4. Cancelación

Puedes cancelar desde la app o con el negocio. La cancelación detiene las renovaciones siguientes; el ciclo en curso se conserva hasta su vencimiento salvo que el negocio aplique una política más favorable.

Si el cobro se hizo con tarjeta, la cancelación no genera cargos adicionales.

#### 5. Reembolsos

Si el beneficio no se disfrutó, procede el reembolso de la parte no usada del ciclo conforme a la política del negocio, que debe estar visible antes de pagar.

Si el cargo fue indebido o duplicado, se devuelve íntegro por el mismo medio de pago.

#### 6. Indisponibilidad y cierre del negocio

Si el negocio no puede prestar el beneficio por un periodo relevante (cierre temporal, cambio de giro, pérdida de sucursal), el comensal puede pedir el reembolso proporcional del ciclo en curso.

Si el negocio deja de operar definitivamente, se reembolsa la parte no disfrutada del ciclo en curso. Rabbitty colabora con el afiliado para resolverlo y, si el afiliado no responde, acompaña al comensal en el reclamo.

#### 7. Obligaciones del afiliado

Publicar precio total, vigencia, beneficios, limitaciones y política de cancelación antes del cobro; honrar el beneficio mientras esté vigente; y atender reclamaciones en un plazo razonable.

El afiliado es responsable de la relación de consumo con su cliente y de sus obligaciones fiscales por la venta de la membresía.

---

### 2.6. Política de Propinas y Distribución

| Campo | Valor |
|---|---|
| Slug | propinas |
| Audiencia | Comensales y afiliados |
| Versión | 2026-12-03.1 |
| Actualizado | 19 de noviembre de 2026 (rev. 1) |
| Publicado | Sí |

**Resumen:** La propina es voluntaria. Aquí está cómo se sugiere, cómo se modifica, quién la recibe y de quién es la responsabilidad de repartirla.

#### 1. Voluntariedad

La propina es voluntaria y no es requisito para recibir el servicio. Puedes dejarla en cero, elegir un porcentaje sugerido o capturar un monto.

En México no se puede exigir propina: el sistema solo la sugiere y permite modificarla antes de pagar.

#### 2. Cómo se registra

La propina se registra como un concepto separado de la venta y se identifica en el comprobante, para que no se confunda con el consumo ni con la comisión de plataforma.

Si se paga con tarjeta, se cobra junto con la cuenta en un solo movimiento y se reporta por separado en la conciliación del negocio.

#### 3. Quién la recibe

La propina la recibe el **negocio afiliado**, que la entrega al personal conforme a su política interna y a sus obligaciones laborales.

Rabbitty **no es beneficiario de la propina**, no cobra comisión sobre ella y no decide su reparto.

#### 4. Modificación y devolución

Puedes modificar o retirar la propina antes de confirmar el pago. Una vez pagada, cualquier ajuste se solicita al negocio y queda registrado en la bitácora para que la conciliación lo refleje.

Si el consumo se reembolsa, la propina se devuelve junto con el importe correspondiente.

#### 5. Responsabilidad del afiliado

El afiliado es responsable de la distribución, los registros y el tratamiento fiscal y laboral de las propinas, incluida su declaración cuando corresponda.

Debe informar a su personal y a sus clientes cómo se reparte, sin que Rabbitty intervenga en esa decisión.

#### 6. Qué no es una propina

No es la comisión de plataforma, ni un cargo por servicio obligatorio, ni un ingreso de Rabbitty. Si el negocio cobra un cargo por servicio, debe informarlo aparte y con claridad antes de pagar.

---

### 2.7. Aviso de Privacidad

| Campo | Valor |
|---|---|
| Slug | privacidad |
| Audiencia | Comensales, personal y afiliados |
| Versión | 2026-12-03.1 |
| Actualizado | 19 de noviembre de 2026 (rev. 1) |
| Publicado | Sí |

**Resumen:** Quién es el responsable, qué datos tratamos, para qué, con quién los compartimos, cuánto los conservamos y cómo ejercer tus derechos.

#### 1. Responsable del tratamiento

El responsable es MXHUB ECOSISTEMA BLOCKCHAIN, S.A. DE C.V. (en adelante «Rabbitty»), RFC MEB2402087Z3, con domicilio en Lázaro Cárdenas 74, Col. Dorada, C.P. 63732, Bucerías, Nayarit, México y contacto de privacidad privacidad@rabbitty.me.

Este aviso es integral y aplica a la app, al sitio web, al panel de negocios y a los canales de atención. Para tratamientos específicos existen avisos simplificados en el momento de la recolección.

#### 2. Datos que tratamos

Identificación y contacto: nombre, teléfono, correo, usuario, foto de perfil y, cuando aplique, datos del negocio (razón social, RFC, domicilio).

Operación y consumo: pedidos, tickets, propinas, sucursal, mesa, historial de visitas y preferencias declaradas.

Lealtad: Bunz ganados y usados, nivel, misiones, membresías y beneficios utilizados.

Pagos: método, últimos cuatro dígitos, marca, folio y referencia del proveedor. Nunca el número completo, el CVV ni la banda.

Datos de personal del Afiliado: nombre, correo, rol, PIN y registro de turnos, para control de accesos y auditoría.

Técnicos y de seguridad: dispositivo, sistema operativo, IP, ubicación aproximada cuando la autorizas, y registros de acceso y errores.

#### 3. Finalidades

Primarias: crear y administrar la cuenta; procesar consumos, cobros, propinas y reembolsos; operar Bunz, membresías y misiones; prevenir fraude y abuso; cumplir obligaciones legales, fiscales y de facturación; atender aclaraciones y soporte.

Secundarias (requieren consentimiento y son revocables): promociones, recomendaciones personalizadas, analítica de preferencias y campañas de los negocios. Se desactivan en Ajustes sin afectar el servicio.

No usamos tus datos para decisiones que produzcan efectos jurídicos sin intervención humana, ni para perfilamiento con fines financieros.

#### 4. Encargados y transferencias

Encargados (tratan datos por cuenta de Rabbitty, con contrato y confidencialidad): infraestructura y hospedaje, base de datos administrada, mensajería transaccional, envío de correo y conciliación de pagos.

Transferencias necesarias: al negocio donde consumes (nombre, consumo y membresía) para prestarte el servicio y aplicar beneficios; al proveedor de pagos para autorizar, liquidar y atender contracargos; a la autoridad cuando exista obligación legal.

Transferencias internacionales: algunos proveedores de infraestructura, correo y pagos están fuera de México (principalmente Estados Unidos). Se realizan bajo contratos que imponen obligaciones de protección equivalentes. Puedes solicitar el detalle por correo.

No vendemos ni rentamos datos personales.

#### 5. Cuándo actúas con un negocio

Cuando consumes en un negocio afiliado, el negocio es responsable de los datos que recaba para su propia operación (por ejemplo, su programa de lealtad o su facturación). Rabbitty puede actuar como encargado y trata esos datos sólo para operar el sistema, conforme al DPA.

El aviso de privacidad del negocio debe estar disponible en el local o en sus canales.

#### 6. Conservación

Cuenta y operación: mientras exista la cuenta y hasta 5 años después, por obligaciones fiscales y defensa legal.

Registros de seguridad y bitácoras: hasta 12 meses, salvo investigación en curso.

Bóveda temporal de Bunz (teléfono sin cuenta): 3 meses.

Datos de facturación: el plazo fiscal aplicable (mínimo 5 años).

Al vencer el plazo se suprimen o se bloquean para su posterior eliminación, dejando constancia.

#### 7. Tus derechos (ARCO)

Puedes acceder, rectificar, cancelar u oponerte al tratamiento, y revocar el consentimiento, desde Ajustes → Privacidad o escribiendo a privacidad@rabbitty.me.

La solicitud debe incluir nombre, medio de contacto, documento que acredite identidad y descripción clara del derecho que ejerces. Si falta algún requisito, se te pide completarla en 5 días hábiles.

Respondemos en 20 días hábiles y hacemos efectiva la determinación en 15 días hábiles. En ampliación de datos podemos extender el plazo conforme a la ley, informándote el motivo.

El ejercicio es gratuito. Puedes acudir a la autoridad de protección de datos si no estás conforme con la respuesta.

#### 8. Seguridad e incidentes

Cifrado en tránsito, credenciales de proveedores cifradas en reposo, acceso por roles, PIN por empleado, bitácora de operaciones sensibles y rotación de credenciales.

Ante una vulneración que afecte significativamente tus derechos, se informa sin dilación con la información disponible: qué ocurrió, qué datos, qué medidas tomamos y qué puedes hacer. Se lleva registro interno del incidente y de la respuesta.

#### 9. Cambios y contacto

Los cambios sustanciales se avisan con 15 días de anticipación en la app y por correo. La versión vigente y su fecha se muestran en este documento y el sistema registra la versión aceptada.

Contacto de privacidad: privacidad@rabbitty.me.

---

### 2.8. Contrato de Comodato de Equipos

| Campo | Valor |
|---|---|
| Slug | equipos |
| Audiencia | Afiliados con lector o impresora de Rabbitty |
| Versión | 2026-12-03.1 |
| Actualizado | 19 de noviembre de 2026 (rev. 1) |
| Publicado | NO — borrador, no se sirve ni por URL |

**Resumen:** El lector y la impresora son de Rabbitty y se entregan para usarse en tu local. Aquí está qué cuidar, quién paga qué y cómo se devuelven.

#### 1. Objeto

Rabbitty entrega en comodato, para uso exclusivo en el local del Afiliado: lector de tarjetas, impresora térmica (58 u 80 mm; BLE, SPP, USB o red) y accesorios.

La entrega se formaliza con el acta de entrega-recepción, que identifica cada equipo, su serie y su estado.

#### 2. Plazo y contraprestación

Dura mientras la cuenta esté activa y al corriente. Termina por baja, falta de pago, uso indebido o decisión de Rabbitty con 15 días de aviso (salvo incumplimiento grave, que es inmediato).

La cuota de equipo cubre administración, actualización de software y reposición por desgaste normal. No transfiere la propiedad.

#### 3. Obligaciones del Afiliado

Usar el equipo conforme a su manual, mantenerlo seco y lejos de calor y líquidos, y cargarlo solo con el cargador incluido.

No prestarlo, rentarlo, venderlo, modificarlo ni abrirlo. Reportar en 24 horas cualquier pérdida, robo, daño o falla; en caso de robo, presentar denuncia.

Devolverlo en 10 días naturales al terminar, en el estado recibido salvo desgaste normal. Permitir actualizaciones automáticas del software.

#### 4. Obligaciones de Rabbitty

Entregar el equipo funcionando y configurado, dar soporte de primer nivel, reemplazar por falla de fábrica sin costo y reponer por desgaste normal cubierto por la cuota.

No responde por el servicio del Afiliado, por caídas de su red eléctrica o de internet, ni por uso indebido.

#### 5. Daño, pérdida o robo

Falla de fábrica y desgaste normal: los cubre Rabbitty.

Caída, golpe, líquidos, pérdida o robo sin denuncia: los cubre el Afiliado, al costo de reparación o reposición vigente más envío.

Modificación o apertura del equipo: reposición íntegra y posible baja del servicio.

#### 6. Terminación

Al terminar, el Afiliado deja de usar el equipo, lo devuelve y Rabbitty desregistra el lector de la cuenta de cobro y borra los datos del dispositivo.

Si no se devuelve en plazo, se presume pérdida y se cobra la reposición más gastos de cobranza.

---

### 2.9. Reglamento de la Economía Bunz

| Campo | Valor |
|---|---|
| Slug | bunz |
| Audiencia | Comensales y afiliados |
| Versión | 2026-12-03.1 |
| Actualizado | 19 de noviembre de 2026 (rev. 1) |
| Publicado | Sí |

**Resumen:** Los Bunz son puntos de lealtad: no son dinero, no se compran ni se cambian por efectivo. Aquí están las reglas de emisión, uso, transferencia, respaldo y abuso.

#### 1. Naturaleza de los Bunz

Son puntos de recompensa del ecosistema Rabbitty. Se obtienen por consumir en negocios afiliados y por misiones y promociones.

No son dinero de curso legal, ni moneda electrónica, ni saldo prepagado, ni criptoactivo, ni inversión. No se compran con dinero ni se convierten a efectivo en ningún caso.

No otorgan derecho a retiro en efectivo ni a rendimiento. Su valor es promocional y se agota al canjearse en la red de afiliados.

[REVISAR-ABOGADO] La calificación regulatoria de la red (emisión, administración, transferencia y redención) requiere dictamen expreso sobre los artículos 22 y 23 de la Ley para Regular las Instituciones de Tecnología Financiera y, en particular, sobre la exclusión del artículo 24, fracción I (programas de lealtad o recompensa), que exige que los derechos sean aceptados por la persona moral que los ofrece o por sociedades afiliadas, no sean convertibles a moneda de curso legal y que las sociedades afiliadas no excedan el 20 % del total de establecimientos habilitados para recibir pagos con tarjeta. Ese cálculo debe hacerse con datos reales de la red.

#### 2. Cómo se obtienen

Cashback por consumo: el porcentaje que publica cada negocio sobre el monto fiat pagado.

Bono de membresía: se paga de un pozo mensual respaldado por el neto de la membresía, con tope por ticket.

Misiones y campañas según sus reglas, y transferencias de otro usuario.

El cashback se acredita cuando el pago queda liquidado, no cuando se autoriza.

#### 3. Respaldo y topes

No se emite un Bunz sin respaldo: cada emisión queda en el libro con el negocio que la respalda, la orden y el motivo.

Ese respaldo significa que el afiliado que emite asume la obligación de aceptar esos Bunz en su local y de participar en la compensación de la red; no representa una reserva de dinero a favor del usuario ni un derecho de conversión.

Topes vigentes: hasta 40 % de un ticket pagable con Bunz; 15 Bunz de bono de membresía por ticket; pozo mensual del 10 % del neto de la membresía; emisión diaria según la capacidad declarada del negocio.

Los topes pueden cambiar para proteger la economía; no aplican retroactivamente a Bunz ya acreditados.

#### 4. Vigencia y saldos

Los Bunz acreditados en una cuenta registrada **no vencen y no se cancelan por inactividad**. Si una cuenta pasa mucho tiempo sin actividad, Rabbitty puede limitar temporalmente funciones (transferencias, canje) por seguridad, avisando en la app y por correo; el saldo se conserva y se reactiva al iniciar sesión.

Bóveda Temporal: si los Bunz se emiten a un teléfono que todavía no tiene cuenta, hay 3 meses para registrarse y reclamarlos. El plazo se informa al momento de generar el beneficio, se envía recordatorio antes del vencimiento y el titular puede acreditar que el número es suyo. Si hay un error técnico o una imposibilidad imputable a Rabbitty, el plazo se suspende y el beneficio se repone.

[REVISAR-ABOGADO] La caducidad de la Bóveda Temporal se mantiene de forma provisional y sujeta a validación jurídica (naturaleza del derecho promocional, proporcionalidad y procedimiento).

#### 5. Uso y aceptación en la red

Se canjean en negocios afiliados en las condiciones que cada negocio publique (porcentaje máximo, productos excluidos, horarios).

Los Bunz son fungibles: los ganados en un negocio se usan en cualquier afiliado que los acepte. Los afiliados se comprometen a aceptarlos conforme a su configuración y a la compensación de la red.

El pago con Bunz no genera cashback sobre la parte pagada con Bunz. El uso es personal, salvo transferencia permitida.

#### 6. Transferencias

Se permite transferir Bunz entre cuentas registradas, sin contraprestación y sin que exista compraventa, intermediación financiera ni obligación de conversión a dinero.

Está prohibido venderlos por dinero o bienes, usarlos para pagar salarios o deudas, intermediar o automatizar transferencias para extraer valor. Rabbitty puede fijar límites de monto y frecuencia.

Rabbitty puede revertir operaciones que violen este Reglamento y suspender la cuenta involucrada.

#### 7. Devoluciones, saldos negativos y fraude

Si una compra se reembolsa, los Bunz de esa compra se revocan. Si ya se usaron, el saldo puede quedar negativo y se compensa con futuras emisiones.

Un saldo negativo derivado de una reversión no se convierte en deuda exigible en dinero: se compensa con emisiones futuras y no genera intereses ni cobranza.

Simular compras, crear cuentas múltiples, manipular terminales o coludir con personal se considera abuso: reversión, suspensión, cancelación y, en su caso, acciones legales.

#### 8. Si un negocio cierra

Los Bunz siguen siendo válidos aunque ese negocio cierre: se usan en cualquier afiliado que los acepte.

Rabbitty no garantiza un valor monetario ni reembolsa Bunz en efectivo.

#### 9. Compensación entre afiliados

Cada emisión queda registrada con el negocio que la respalda. La redención en otro afiliado se compensa en la red conforme al libro de emisión y redención.

El detalle de la compensación de cada ciclo está disponible en el panel del negocio y en la conciliación.

#### 10. Cambios y contacto

Los cambios a este Reglamento se avisan con 30 días naturales y no aplican retroactivamente a Bunz ya acreditados. Dudas: hola@rabbitty.me.

---

### 2.10. Términos de Uso del Rabbitter

| Campo | Valor |
|---|---|
| Slug | rabbitter |
| Audiencia | Comensales |
| Versión | 2026-12-03.1 |
| Actualizado | 19 de noviembre de 2026 (rev. 1) |
| Publicado | Sí |

**Resumen:** Qué puedes esperar de Rabbitty, qué espera Rabbitty de ti, cómo funcionan tus Bunz y tus membresías, y cómo cerrar tu cuenta.

#### 1. Quién es Rabbitty

Rabbitty es operado por MXHUB ECOSISTEMA BLOCKCHAIN, S.A. DE C.V. (en adelante «Rabbitty»), RFC MEB2402087Z3, con domicilio en Lázaro Cárdenas 74, Col. Dorada, C.P. 63732, Bucerías, Nayarit, México. Medios de contacto y aclaraciones: hola@rabbitty.me.

Al crear tu cuenta aceptas estos Términos, el Aviso de Privacidad y el Reglamento de Bunz. El sistema registra la versión aceptada, la fecha y el medio.

#### 2. Qué hace y qué no hace Rabbitty

Rabbitty opera la plataforma: descubrimiento de negocios, pedidos, lealtad, membresías y herramientas de pago. Los alimentos y servicios los presta cada negocio afiliado, que es responsable de su calidad, precios, higiene y permisos.

Los cobros con tarjeta los procesa un proveedor de pagos autorizado; Rabbitty no custodia tu dinero ni es adquiriente. Rabbitty sí responde por el funcionamiento de su plataforma, por la administración de Bunz y por los servicios que opera directamente.

El comprobante y el CFDI del consumo los emite el negocio, no Rabbitty.

#### 3. Tu cuenta

Da datos veraces y mantén tu teléfono actualizado: es tu llave de acceso y donde pueden llegar tus Bunz.

Eres responsable de tu dispositivo y tu PIN. Una persona, una cuenta: las cuentas duplicadas para obtener beneficios se pueden cancelar.

#### 4. Bunz

Los Bunz son puntos de lealtad: no son dinero, no se compran ni se convierten a efectivo. No vencen en una cuenta registrada.

Las reglas de emisión, uso, transferencia y cancelación están en el Reglamento de la Economía Bunz, que forma parte de estos Términos.

#### 5. Membresías

Las membresías las vende cada negocio y sus beneficios los define ese negocio. Antes de contratar se muestran: precio total con impuestos, vigencia y renovación, beneficios y limitaciones, sucursales participantes, tope por ticket y política de cancelación.

Rabbitty exige a los afiliados una política mínima común: precio total visible antes de pagar, cancelación antes de usar el beneficio, reembolso cuando el servicio no se presta, aviso de cambio de precio con 30 días y qué ocurre si el negocio deja de operar.

Si un negocio deja de operar, el usuario puede solicitar el reembolso de la parte no disfrutada del ciclo en curso conforme a esa política; Rabbitty colabora con el afiliado para resolverlo.

#### 6. Pagos y propinas

Los cobros con tarjeta se procesan con proveedores certificados; no guardamos los datos completos de tu tarjeta.

La propina es voluntaria y puedes modificarla o dejarla en cero antes de pagar. Se entrega al negocio para su reparto al personal; no es ingreso de Rabbitty y no se cobra comisión de plataforma sobre ella.

Los ajustes y devoluciones de propina se registran y se reflejan en el comprobante del negocio.

#### 7. Conducta y contenido

No está permitido suplantar identidad, manipular cobros o recompensas, automatizar el uso, acosar al personal ni usar la app para fines distintos.

Si publicas reseñas o fotos, garantizas que son tuyas y veraces; Rabbitty puede retirar contenido ofensivo o falso.

#### 8. Baja y responsabilidad

Puedes cerrar tu cuenta desde la app o por correo. **Cerrar la cuenta no confisca tus Bunz**: durante 30 días conservas el saldo para consultarlo, transferirlo o reclamarlo conforme al Reglamento; se te avisa al inicio y al final de ese plazo.

Si al terminar el plazo no lo reclamaste ni transferiste, los Bunz se cancelan por ser un beneficio promocional sin uso, dejando constancia. En ningún caso se convierten en dinero ni en deuda a tu cargo.

Rabbitty responde por el funcionamiento de su plataforma, no por el servicio del negocio. Nada limita los derechos que la ley reconoce como irrenunciables al consumidor.

Para aclaraciones y reclamaciones: hola@rabbitty.me. Conservamos la evidencia de la contratación electrónica conforme al Aviso de Privacidad.

---

### 2.11. Términos del Pago de Cuentas de Terceros

| Campo | Valor |
|---|---|
| Slug | pago-terceros |
| Audiencia | Comensales (quien paga y quien recibe el pago) |
| Versión | 2026-12-03.1 |
| Actualizado | 3 de diciembre de 2026 (rev. 1) |
| Publicado | Sí |

**Resumen:** Pagar la cuenta que otro Rabbitter generó: quién autoriza, qué se cobra, qué pasa con los Bunz, cómo se acepta y qué límites tiene. El pago no cambia de dueño la relación con el negocio.

#### 1. Objeto y alcance

Estos Términos regulan el pago de una cuenta abierta en un negocio afiliado cuando quien paga no es el titular de esa cuenta (en adelante, «pago por terceros»). Se suman a los Términos de Uso del Rabbitter y al Reglamento de la Economía Bunz de MXHUB ECOSISTEMA BLOCKCHAIN, S.A. DE C.V. (en adelante «Rabbitty»), RFC MEB2402087Z3, con domicilio en Lázaro Cárdenas 74, Col. Dorada, C.P. 63732, Bucerías, Nayarit, México.

Aplican a la app, al enlace de pago y al QR de cobro del negocio. No aplican a pagos hechos por el propio titular de la cuenta ni a cobros presenciales registrados por el personal del negocio.

El pago por terceros es una facilidad: nadie está obligado a pagar la cuenta de otra persona y nadie puede ser obligado a recibir ese pago.

#### 2. Definiciones

Titular: el Rabbitter a cuya cuenta pertenece la orden o el consumo (quien la generó o quedó vinculado a ella).

Pagador: la persona con sesión en Rabbitty que decide cubrir total o parcialmente esa cuenta.

Negocio: el afiliado que prestó el consumo y a quien se le paga.

Orden: el registro del consumo, con folio, monto y estado.

Autorización: la conformidad del Titular —declarada por el Pagador o confirmada por el Titular en la app cuando la plataforma lo solicite— para que el Pagador cubra su cuenta, con monto, vigencia y destino de los Bunz.

#### 3. Quién puede pagar y qué se necesita

El Pagador debe tener cuenta activa en Rabbitty, aceptar estos Términos y contar con un método de pago válido. Debe ser mayor de edad y tener capacidad legal.

La cuenta debe estar abierta (no liquidada, no cancelada y sin pagos previos incompatibles). El monto se calcula en el servidor a partir de los productos registrados en la orden; el Pagador no puede modificarlo ni condicionarlo.

El Pagador declara, bajo su responsabilidad, que cuenta con la conformidad del Titular para cubrir la cuenta, y responde por esa declaración. La plataforma puede solicitar además la confirmación del Titular en su propia sesión antes de cobrar; cuando lo haga, sin esa confirmación no se crea el cargo.

La conformidad se refiere a una sola orden y a un monto máximo. El cobro debe completarse dentro de la vigencia del intento de pago (por defecto, 10 minutos) y no es transferible.

#### 4. Naturaleza del pago

El pago por terceros es un pago hecho por cuenta y en interés del Titular. Extingue la obligación del Titular frente al Negocio por el monto efectivamente pagado, en los términos del Código Civil Federal aplicable al pago hecho por un tercero.

El Pagador no adquiere por ello la calidad de consumidor frente al Negocio, no recibe el producto o servicio y no puede exigir al Negocio la entrega, salvo que el Negocio lo acepte expresamente.

El pago no crea sociedad, mandato retribuido, relación laboral ni representación entre Pagador, Titular y Rabbitty. Rabbitty sólo opera la plataforma, registra la operación y, cuando corresponde, procesa el cobro con un proveedor de pagos.

El Pagador puede pagar el total o la parte que la plataforma permita. Si paga una parte, el saldo sigue a cargo del Titular y se muestra en el comprobante.

#### 5. Aceptación electrónica y prueba

La aceptación se otorga marcando la casilla correspondiente y confirmando la acción; no se presume por el silencio ni por el simple uso de la app.

Se registra en la bitácora de la orden: identificador de la cuenta que acepta, versión del documento, fecha y hora, orden e importe. Esa evidencia se conserva al menos cinco años conforme a la Ley Federal de Protección al Consumidor, el Código de Comercio (mensajes de datos) y la NOM-151-SCFI-2016 en lo conducente.

Puedes solicitar copia de tu aceptación escribiendo a hola@rabbitty.me. Puedes revocar la Autorización antes de que se cobre, sin costo, cerrando la solicitud o pidiéndolo al Titular.

Cuando la operación requiera confirmación del Titular, éste la otorga por separado, en su propia sesión, con la misma mecánica y evidencia. Ninguna de las dos aceptaciones sustituye a la otra.

#### 6. Bunz de la compra

Por defecto, los Bunz que genere la compra corresponden al Titular, porque es quien realizó el consumo y quien asume la relación con el Negocio.

El Titular puede elegir, al autorizar, ceder esos Bunz al Pagador. La cesión se registra con la Autorización y se ejecuta al liquidarse el pago. Si no elige, se aplica el valor por defecto.

Los Bunz no son dinero, no se compran ni se convierten a efectivo; su emisión, uso y transferencia se rigen por el Reglamento de la Economía Bunz.

[REVISAR-ABOGADO] La cesión de Bunz entre Titular y Pagador debe validarse con el dictamen pendiente sobre la naturaleza de la red (arts. 22 y 24 de la Ley para Regular las Instituciones de Tecnología Financiera).

[REVISAR-ABOGADO] Validar el modelo de declaración del Pagador sobre la conformidad del Titular: qué evidencia se exige, cómo se prueba la oposición del Titular y qué ocurre si el Titular niega haber autorizado.

#### 7. Cobro, reembolsos y contracargos

El cobro se procesa con un proveedor de pagos autorizado. Rabbitty no custodia el dinero del Pagador ni del Negocio: registra la operación, calcula comisiones y concilia.

Un pago se considera realizado cuando el proveedor confirma la autorización y el importe queda liquidado, no cuando la pantalla muestra la confirmación.

Si el Negocio cancela el consumo o no lo presta, el reembolso corresponde al Pagador que cubrió el importe, por el mismo medio de pago, conforme al Anexo de Contracargos y Reembolsos. Si el pago fue parcial, el reembolso se aplica en la misma proporción.

Si el Titular o el Pagador impugnan el cargo, se sigue el procedimiento de contracargos: se aporta la evidencia de la orden, la Autorización aceptada y el comprobante. Rabbitty no decide la disputa; la resuelve el emisor conforme a sus reglas.

La comisión de plataforma se calcula sobre el monto pagado en dinero y no se duplica por el hecho de que pague un tercero.

#### 8. Datos personales

Para que el pago sea informado, el Pagador ve el nombre visible del Titular, el Negocio, el monto y el estado de la cuenta. No se muestra teléfono, correo ni historial del Titular.

El Titular ve quién solicita pagar su cuenta (nombre visible y monto) y decide. No se muestran datos de pago del Pagador.

Bases legales: ejecución de la relación contractual, consentimiento para la Autorización y cumplimiento de obligaciones legales (prevención de fraude, conservación de evidencia). El detalle, los plazos y los derechos ARCO están en el Aviso de Privacidad.

Los proveedores de pago reciben los datos necesarios para procesar el cargo y están sujetos a sus propias obligaciones y a estándares de seguridad de la industria de tarjetas (PCI DSS).

[REVISAR-ABOGADO] Si la plataforma opera con usuarios en la Unión Europea, Reino Unido, Brasil o California, deben revisarse las bases legales y los derechos equivalentes (GDPR/UK GDPR, LGPD, CCPA/CPRA), así como las cláusulas contractuales para transferencias internacionales.

#### 9. Prevención de fraude y límites

Rabbitty puede fijar montos máximos, número de operaciones, frecuencia y vigencia de las Autorizaciones; puede rechazar o revertir operaciones y suspender cuentas ante indicios de fraude, suplantación, colusión o uso de la plataforma para extraer valor.

Está prohibido usar el pago por terceros para lavar dinero, financiar actividades ilícitas, evadir controles, pagar deudas ajenas al consumo o lucrar con la operación. Rabbitty colabora con autoridades y proveedores de pago cuando existe requerimiento legal.

[REVISAR-ABOGADO] Confirmar si la operación cae en alguna hipótesis de la Ley Federal para la Prevención e Identificación de Operaciones con Recursos de Procedencia Ilícita y, en su caso, ajustar controles y avisos.

#### 10. Responsabilidad

Rabbitty responde por el funcionamiento de su plataforma y por el tratamiento correcto de la Autorización y del cobro que opera directamente. No responde por la calidad del consumo, que corresponde al Negocio.

Rabbitty no garantiza la solvencia del Titular ni del Pagador, ni la disponibilidad del proveedor de pagos. Si el pago falla, se informa y no se genera cargo.

Nada en estos Términos limita los derechos irrenunciables que la ley reconoce al consumidor ni la responsabilidad por dolo o negligencia grave.

#### 11. Menores de edad

El pago por terceros requiere mayoría de edad. Si detectamos una cuenta de menor, se suspende la función de pago hasta acreditar la capacidad o la autorización de quien ejerza la patria potestad, sin afectar el saldo de Bunz ya acreditado.

#### 12. Cambios, ley aplicable y contacto

Los cambios a estos Términos se avisan con 30 días naturales en la app y por correo, con la fecha efectiva y la versión nueva; no aplican retroactivamente a Autorizaciones ya aceptadas.

Se rigen por las leyes de los Estados Unidos Mexicanos. Antes de demandar, las partes intentarán resolver la controversia de buena fe por escrito en 30 días. Para relaciones de consumo, el Pagador y el Titular pueden acudir a la Procuraduría Federal del Consumidor conforme a la Ley Federal de Protección al Consumidor.

[REVISAR-ABOGADO] Para usuarios fuera de México debe evaluarse la ley imperativa de su país de residencia (consumo y protección de datos) y una cláusula de resolución de controversias compatible.

Contacto para aclaraciones: hola@rabbitty.me. Privacidad: privacidad@rabbitty.me.

---

## 3. Contrato de Participación (texto literal)

| Campo | Valor |
|---|---|
| Versión | 2026.11-v1.2 |
| Estado | approved |
| Aprobado | 2026-11-08 |
| Evidencia | nombre completo, casilla no premarcada, hash, fecha/hora del servidor, IP y user-agent |

> Aprobación operativa del fundador. No sustituye la revisión legal externa.

#### 01. Partes y aceptación

Este Contrato de Participación (el “Contrato”) se celebra entre MXHUB ECOSISTEMA BLOCKCHAIN, S.A. DE C.V., RFC MEB2402087Z3, con domicilio fiscal en Lázaro Cárdenas 74, Col. Dorada, C.P. 63732, Bucerías, Nayarit, México, que opera la marca comercial RABBITTY (nombre comercial AGOD ECOSYSTEM) (“Rabbitty”), y la persona física o moral que registra un negocio en la plataforma (el “Afiliado”).

La naturaleza mercantil, de adhesión u otra que corresponda a esta relación se determinará conforme a la legislación aplicable y al análisis legal de Rabbitty. La denominación “Contrato de Participación” no prejuzga sobre esa calificación.

La aceptación se realiza electrónicamente al completar el alta, marcar la casilla correspondiente y escribir el nombre completo del representante legal. La autenticación local del dispositivo (Face ID / Touch ID) es opcional y no constituye firma biométrica ni e.firma. El registro de fecha, hora, versión del Contrato, nombre, método y datos de conexión constituye evidencia del consentimiento.

El Afiliado declara tener capacidad legal y contar con facultades suficientes para obligar a su negocio. Si actúa en representación de una persona moral, declara ser su representante legal autorizado.

#### 02. Objeto

Rabbitty pone a disposición del Afiliado herramientas de punto de venta, administración, lealtad y cobro, así como la posibilidad de emitir recompensas denominadas “Bunz” a sus clientes dentro de la red Rabbitty.

El Afiliado podrá operar el POS, administrar menú o catálogo, personal, sucursales y reportes, y participar en campañas y programas de la red, sujeto a las reglas del programa vigentes.

#### 03. Naturaleza de los Bunz

Los Bunz son unidades promocionales de lealtad. No son dinero de curso legal, divisas, valores, instrumentos financieros, depósitos, inversiones ni activos virtuales con expectativa de rendimiento.

Los Bunz no son convertibles a efectivo, no generan intereses ni rendimientos y solo pueden canjearse en los comercios y bajo las condiciones del programa. Su valor y reglas pueden cambiar con aviso al Afiliado y a los usuarios.

Los Bunz son transferibles entre Rabbitters dentro de la plataforma y fungibles entre los establecimientos afiliados: pueden ganarse en un negocio y usarse en otro, conforme a las reglas y controles de seguridad del programa. La restricción de transferibilidad del incentivo o de la capacidad del Afiliado no aplica a los Bunz de los Rabbitters.

El Afiliado no podrá presentar los Bunz como dinero, inversión, ahorro garantizado o mecanismo de captación. Queda prohibido simular transacciones, crear cuentas falsas o manipular el programa.

#### 04. Obligaciones del Afiliado

El Afiliado es el único responsable de su operación, productos, servicios, precios, calidad, garantías, atención al cliente y del cumplimiento de las leyes que le resulten aplicables.

- Proporcionar información veraz, completa y actualizada de su negocio, sucursales, representantes y datos de contacto.
- Cumplir obligaciones fiscales, laborales, sanitarias, de protección al consumidor y de propiedad intelectual.
- Honrar las recompensas, promociones y precios ofrecidos a los clientes, sin discriminación ni cargos ocultos.
- No realizar transacciones simuladas, duplicadas o fraudulentas, ni usar el POS o los Bunz para fines distintos al programa de lealtad.
- Resguardar sus credenciales, PIN y accesos, y notificar de inmediato cualquier uso no autorizado.
- Atender reclamaciones de clientes relacionadas con sus productos o servicios.

#### 05. Obligaciones de Rabbitty

Rabbitty prestará la plataforma y el soporte con esfuerzo razonable, mantendrá medidas de seguridad y privacidad, y notificará cambios relevantes del servicio o del programa.

Rabbitty no garantiza disponibilidad ininterrumpida ni ausencia de errores. Podrá realizar mantenimientos, actualizaciones o suspensiones temporales por seguridad, cumplimiento o causas técnicas.

#### 06. Capacidad dinámica, recuperación y pagos

La capacidad comercial no es un paquete fijo ni una compra de Bunz. Se calcula con la operación del Afiliado y se confirma en una Oferta Económica Individual que identifica la capacidad autorizada, la provisionada, la composición, la vigencia y las condiciones de recuperación.

La capacidad puede incluir un incentivo de incorporación y capacidad adelantada recuperable. La recuperación se calcula por ciclo con una tasa dinámica, se informa con el importe exacto y requiere que el Afiliado la acepte expresamente antes de aplicarse. Si no la acepta, no se descuenta nada.

La recuperación sale de la capacidad nueva generada por actividad elegible. Nunca se aplica sobre capacidad comprometida con Rabbitters, no genera intereses ni comisiones y no tiene efectos retroactivos. La propuesta vence si no se acepta en el plazo informado.

La estimación que muestra el alta es referencial y no autoriza capacidad. Rabbitty podrá ajustar límites, suspender emisiones o solicitar información adicional para prevenir fraude, mantener cobertura o cumplir obligaciones regulatorias.

Los pagos por membresías, servicios o cualquier contraprestación se realizan por los medios habilitados y se informan antes de cobrar. Salvo que la ley disponga lo contrario, los pagos no son reembolsables. Los impuestos son responsabilidad del Afiliado.

#### 07. Recompensas y relación con los clientes

El Afiliado define el porcentaje de recompensa dentro de los rangos permitidos por la plataforma; el mínimo vigente es 10%. Las recompensas se aplican conforme a las reglas mostradas al cliente y al Afiliado.

La relación comercial, la entrega de productos o servicios y cualquier reclamación del consumidor son responsabilidad exclusiva del Afiliado. Rabbitty no es proveedor, fabricante, distribuidor ni garante de esos productos o servicios.

Los clientes conservan sus derechos como consumidores conforme a la legislación mexicana. Nada en este Contrato limita esos derechos.

#### 08. Evidencia de aceptación

La aceptación se registra con el nombre completo del firmante y una acción afirmativa no premarcada. Se conserva la versión exacta del Contrato, su hash, la fecha y hora del servidor, el método de aceptación, la IP y el agente de usuario cuando se recaben legalmente, y la copia entregada al Afiliado.

Cuando exista un representante de persona moral, se conserva evidencia razonable de sus facultades. La confirmación de Rabbitty por persona autorizada y la reproducción posterior del expediente íntegro forman parte del expediente de aceptación.

La autenticación local del dispositivo (Face ID / Touch ID) es opcional y no constituye firma biométrica ni e.firma. RABBITTY no almacena plantillas biométricas.

#### 09. Datos personales y confidencialidad

El tratamiento de datos personales se rige por el Aviso de Privacidad de Rabbitty. El Afiliado debe contar con las bases legales para los datos de sus clientes y colaboradores que capture en la plataforma.

Cada parte protegerá la información confidencial de la otra y solo la usará para operar el programa. Esta obligación sobrevive a la terminación del Contrato.

#### 10. Propiedad intelectual

Las marcas, software, diseños, contenidos y materiales de Rabbitty son propiedad de Rabbitty o de sus licenciantes. El Afiliado recibe una licencia limitada, revocable y no exclusiva para usar la plataforma y los materiales del programa.

El Afiliado no podrá registrar, copiar, modificar, sublicenciar ni explotar la propiedad intelectual de Rabbitty sin autorización escrita. El Afiliado conserva la titularidad de su marca y contenidos, y otorga a Rabbitty una licencia para mostrarlos en la plataforma.

#### 11. Limitación de responsabilidad e indemnización

En la máxima medida permitida por la ley, Rabbitty no será responsable por daños indirectos, incidentales, especiales, punitivos o por lucro cesante, pérdida de datos, interrupciones de terceros, fuerza mayor o hechos fuera de su control razonable.

La responsabilidad total de Rabbitty derivada de este Contrato se limita al monto efectivamente pagado por el Afiliado por el servicio en los tres meses anteriores al evento. Esta limitación no reduce derechos irrenunciables ni obligaciones esenciales de Rabbitty.

El Afiliado indemnizará y sacará en paz y a salvo a Rabbitty frente a reclamaciones, sanciones, daños y gastos (incluidos honorarios legales razonables) derivados de su operación, productos, servicios, incumplimiento legal, datos de clientes, fraude o violación de este Contrato.

#### 12. Vigencia, suspensión y terminación

El Contrato entra en vigor al aceptarse y permanece vigente mientras el Afiliado opere en la red, salvo terminación.

Rabbitty podrá suspender o terminar el acceso de forma inmediata ante fraude, riesgo, incumplimiento grave, requerimiento legal o conducta que afecte a la red o a los usuarios. El Afiliado podrá solicitar la baja cuando lo desee.

Al terminar, se detendrán nuevas autorizaciones, se identificarán redenciones y compromisos, se conciliará la capacidad y la obligación pendiente y se conservarán los registros. La terminación no convierte unilateralmente la obligación de capacidad en deuda monetaria. Las obligaciones de confidencialidad, propiedad intelectual, indemnización y las que por su naturaleza deban sobrevivir, continuarán vigentes.

#### 13. Modificaciones y notificaciones

Rabbitty podrá actualizar este Contrato por cambios legales, operativos o de producto. La versión vigente y su fecha se publicarán en este sitio y se notificarán por los medios de contacto registrados.

Las notificaciones se entenderán recibidas en el correo o teléfono registrados por el Afiliado. Es responsabilidad del Afiliado mantenerlos actualizados.

#### 14. Ley aplicable y jurisdicción

Este Contrato se rige por las leyes de los Estados Unidos Mexicanos. Para controversias, las partes se someten a los tribunales competentes de Guadalajara, Jalisco, renunciando a cualquier otro fuero que pudiera corresponderles, sin perjuicio de los derechos irrenunciables del consumidor.

Contacto legal y de privacidad: legal@rabbitty.me · privacidad@rabbitty.me.

---

## 4. Autorización de Renovación de Turno POS (texto literal)

Versión: 2026-11-29

> Base operativa. Requiere revisión de abogado junto con los Términos y el Aviso de Privacidad.

#### 1. Qué autorizas

Autorizas a Rabbitty a extender la vigencia del turno de empleado que ya está abierto en una terminal de punto de venta (POS) de tu negocio, por el número de horas indicado en la pantalla.

La renovación conserva el mismo empleado, la misma terminal y la misma sesión. No crea un turno nuevo, no cambia al empleado y no sustituye el PIN que se exige para iniciar un turno distinto.

La autorización es voluntaria. Puedes rechazarla, cerrar el turno desde el panel o revocar la terminal en cualquier momento.

#### 2. Declaraciones del propietario

Declaras que eres el propietario del negocio o que tienes facultades suficientes para obligarlo, y que la cuenta desde la que autorizas te pertenece.

Confirmas que el empleado identificado en la pantalla está en su jornada, que verificaste su identidad y que está autorizado para cobrar y operar la caja durante el periodo extendido.

Confirmas que la terminal identificada se encuentra en un lugar controlado por el negocio y que no fue extraviada, robada ni entregada a una persona no autorizada.

#### 3. Seguridad y control

El token del turno permanece en la terminal. Rabbitty no lo comparte contigo ni con terceros y no permite que se use desde otro dispositivo.

Cada renovación queda registrada con el turno, la terminal, el empleado, la versión de estos términos, la fecha y hora, tu usuario y datos técnicos de la conexión.

Rabbitty puede rechazar o suspender una renovación si detecta fraude, uso indebido, una terminal revocada o un riesgo de seguridad. También puede exigir que el empleado vuelva a iniciar turno con su PIN.

#### 4. Responsabilidad del negocio

El negocio responde por las operaciones que el empleado realice durante el turno, incluidas las ventas, cobros, cancelaciones, reembolsos y movimientos de caja permitidos por su rol.

Si el empleado deja de estar autorizado, debes cerrar el turno o revocar la terminal de inmediato. La renovación no impide que ejerzas esos controles.

La renovación no crea una relación laboral entre Rabbitty y el empleado. El empleado sigue siendo responsabilidad del negocio.

#### 5. Aceptación electrónica y evidencia

Aceptas estos términos de forma electrónica al marcar la casilla y presionar el botón de autorización. La aceptación tiene la misma fuerza que una firma manuscrita para acreditar tu consentimiento.

Rabbitty conserva como evidencia la versión del texto, la fecha y hora, tu identificador de usuario, el turno, la terminal, el empleado, la duración autorizada, la dirección IP y el agente de usuario.

Puedes solicitar una copia de la autorización escribiendo a hola@rabbitty.me.

#### 6. Límites y documentos aplicables

La renovación no garantiza disponibilidad del servicio, conectividad, cobros, autorizaciones de tarjeta ni abonos de proveedores de pago.

Estos términos se suman a los Términos y Condiciones de la Plataforma, al Aviso de Privacidad y a las reglas de la economía Bunz. En caso de conflicto sobre esta autorización, prevalece este texto.

La legislación aplicable y la jurisdicción son las que correspondan conforme a los Términos y Condiciones de la Plataforma.

---

## 5. Matriz de revisión

Cada fila cruza tu lista con el texto real. La columna **Falta** es la decisión pendiente, no una opinión sobre la redacción.

| # | Documento | Dónde está | Qué ya cubre | Qué falta / decisión |
|---|---|---|---|---|
| 1 | Términos de Plataforma | doc. **terminos** §1–11 | Operador (MXHUB, RFC, domicilio, contacto), orden de prelación, roles, uso aceptable, comisión, disponibilidad, datos, equipos, suspensión, limitación, terminación, ley y tribunales | Si la LLC será titular del software/marca: quién contrata y con quién. Registro del contrato de adhesión ante PROFECO. Definir "Plataforma" y publicar la versión/fecha en el cuerpo, no solo en metadata |
| 2 | Contrato de afiliado | **contract.ts** | Partes, objeto, obligaciones, capacidad dinámica y recuperación, recompensas, evidencia de aceptación, datos, PI, responsabilidad, terminación, modificaciones, jurisdicción (Guadalajara) | La contraparte es MXHUB. Si opera la LLC, falta la cadena contractual. No fija comisiones (remite al anexo). Impuestos: solo "responsabilidad del Afiliado" |
| 3 | Anexo de Pagos | doc. **payments** | Riel vs comisión, 3.8 % sobre dinero, base sin Bunz, ejemplo, flujo, retención, IVA, cambios | No cubre LITE (cobro de monto libre con Connect), seña de cita, ni pedidos de Uber Eats/Rappi/Didi: quién cobra, quién reembolsa y qué comisión aplica. Tampoco el cargo por servicio |
| 4 | Contracargos y reembolsos | doc. **chargebacks** | Definiciones, quién asume, evidencia, retención, reembolsos, cancelaciones, reclamos | Plazo propio máximo para responder al afiliado (hoy remite al proveedor). Cruce explícito con Bunz revertidos (vive en bunz §7) |
| 5 | Reglamento Bunz | doc. **bunz** | Naturaleza, obtención, respaldo, topes, vigencia, bóveda 3 meses, uso, transferencias, fraude, cierre, cambios | Fórmula de compensación entre afiliados: dice "conforme al libro" sin precio ni periodicidad. Dictamen LFITF (arts. 22/23/24) marcado como pendiente |
| 6 | Términos del Rabbitter | doc. **rabbitter** | Cuenta, Bunz, membresías, pagos y propinas, conducta, baja y responsabilidad | No tiene ley aplicable ni controversias. No trata menores. **Contradice al Reglamento**: bunz §4 dice que no vencen; rabbitter §8 cancela a los 30 días de cerrar la cuenta |
| 7 | Aviso de Privacidad | doc. **privacidad** | Responsable, datos, finalidades, encargados y transferencias, conservación, ARCO (20+15 días), seguridad, cambios | Encargados por categoría, no por nombre. Falta aviso para menores y el plazo de notificación de incidentes. Revisar que la página muestre versión y fecha |
| 8 | DPA | doc. **dpa** | Roles, alcance, instrucciones, subencargados, seguridad, incidentes, ARCO, devolución y auditoría | Plazo concreto de notificación de incidentes (48/72 h), auditoría y costos, lista nominal de subencargados y cláusula intragrupo |
| 9 | Comodato de equipos | doc. **equipos** (NO publicado) | Objeto, plazo, cuota, obligaciones, daño/pérdida/robo, terminación, borrado del dispositivo | Falta acta modelo, tabla de valores de reposición y seguro. Correcto que no se publique sin hardware |
| 10 | Opción de venta | solo **Docs/legal/03B-OPCION-VENTA.md** | Papel de trabajo | No existe como documento canónico. Si se va a ofrecer, necesita precio, condiciones, entrega, garantías y titularidad |
| 11 | Membresías | doc. **membresias** | Quién vende, vigencia, renovación, uso, cancelación, reembolsos, cierre del negocio, obligaciones | Cobro recurrente/domiciliación y su autorización. Qué pasa si el afiliado no responde: hoy Rabbitty "acompaña", sin obligación |
| 12 | Propinas | doc. **propinas** | Voluntariedad, registro separado, destinatario, ajustes, responsabilidad del afiliado | Tratamiento fiscal explícito (ISR/retenciones) y comprobante. Hoy se delega por completo al afiliado |
| 13 | Pago de Cuentas de Terceros | doc. **pago-terceros** | Objeto, definiciones, quién paga, naturaleza, aceptación y prueba, Bunz, cobro, datos, fraude, responsabilidad, menores, ley | Cerrar los cinco **[REVISAR-ABOGADO]** (cesión de Bunz, conformidad del titular, NOM-151, LFPIORPI y usuarios fuera de México) |
| 14 | Turnos POS | **posShiftTerms.ts** | Autorización, declaraciones, seguridad, responsabilidad, evidencia | Diferencias de caja y cierre de turno (lo que pediste): quién responde por el faltante, cómo se documenta y qué pasa con el efectivo |
| 15 | Documentos fiscales | solo **payments** §7 | Quién factura la comisión (MXHUB), IVA, comprobantes | No hay documento propio: régimen, CFDI, retenciones, constancia de situación fiscal y qué se factura en LITE, citas y agregadores |

### 5.1 Los tres documentos que propones (no existen)

**A. Contrato de licencia de propiedad intelectual y software (LLC ↔ operadora MX)**

- Titularidad: quién es dueño del código, la marca RABBITTY/AGOD, los diseños y la base de datos.
- Licencia: exclusiva o no, territorio, sublicencia a la operadora y a los afiliados, mejoras y obras derivadas.
- Datos: la operadora trata datos por cuenta de la titular; remisión al DPA y al acuerdo intragrupo.
- Contraprestación, terminación, efecto sobre los contratos con afiliados y ley aplicable.

**B. Política de uso aceptable y seguridad**

- Conductas prohibidas (fraude, cuentas múltiples, automatización, scraping, abuso de reembolsos, manipulación de terminales).
- Accesos: usuarios nominales, PIN, terminales, rotación, revocación y deber de reporte.
- Medidas: suspensión cautelar, plazo de subsanación, apelación y evidencia.
- Seguridad: reporte de vulnerabilidades, respuesta a incidentes, prohibición de pruebas sin autorización.
- Coordinación con Términos §4 y §9, y con el DPA §6.

**C. Acuerdo de tratamiento y transferencia intragrupo**

- Entidades, roles (responsable/encargado) por tratamiento y por país.
- Transferencias: finalidades, categorías, bases legales y cláusulas contractuales.
- Seguridad, incidentes, auditoría, conservación y devolución.
- Coordinación obligatoria con el Aviso de Privacidad §4 y el DPA §8.

---

## 6. Hallazgos concretos sobre el texto actual

1. **Contradicción Bunz.** bunz §4: "no vencen y no se cancelan por inactividad". rabbitter §8: al cerrar la cuenta se conservan 30 días y luego "se cancelan". Un abogado lo va a marcar. Hay que decidir una sola regla y reflejarla en ambos.
2. **Comisión incompleta para lo que ya opera.** payments fija 3.8 % sobre pedidos de la app. No dice nada de LITE de monto libre, de la seña de una cita ni de pedidos de marketplace (que llegan ya pagados). Son flujos en producción: la cláusula va atrasada.
3. **Conservación sin categorías.** pago-terceros §5 exige conservar la aceptación al menos cinco años; privacidad §6 da 12 meses a las bitácoras. No es contradicción probada: lo es solo si la aceptación vive únicamente dentro de la bitácora. Falta declarar la categoría y el almacenamiento de cada evidencia (ver D5 de la matriz).
4. **El contrato no fija precio.** El Contrato de Participación remite a la Oferta Económica y al Anexo, pero no contiene ni la comisión ni la fórmula. Es defendible, pero exige que la oferta quede firmada y archivada por afiliado.
5. **Entidad única.** Todo se celebra con MXHUB. Si la LLC será titular del software o de la marca, hoy no hay documento que lo declare ni que ligue la licencia.
6. **Comodato anunciado sin publicar.** Términos §8 invoca el Contrato de Comodato. Está bien mientras no haya hardware; el día que se entregue un lector, hay que publicarlo y subir versión.
7. **Menores.** Solo pago-terceros los trata. El Rabbitter (cuenta, Bunz, membresías) no dice nada.
8. **PROFECO sin clasificar.** Ningún texto publicado informa registro ni domicilio para reclamaciones. No se afirma incumplimiento: hay que clasificar cada relación (obligatorio vs voluntario) antes de registrar (ver D7 de la matriz).
9. **Compensación entre afiliados sin fórmula.** bunz §9 afirma que la redención "se compensa en la red conforme al libro", sin precio, periodicidad ni quién paga a quién. Es la cláusula con más riesgo operativo y financiero.
10. **Retención y debido proceso.** Términos §9 permite retener liquidaciones; no fija plazo máximo de decisión ni interés por retención indebida.

---

## 7. Checklist de cierre

| # | Decisión o tarea | Responsable | Estado |
|---|---|---|---|
| 1 | Definir si contrata MXHUB, la LLC o ambas, y la cadena de licencia | Fundador | Abierto |
| 2 | Dictamen LFITF (Bunz) arts. 22, 23 y 24 | Abogado | Abierto |
| 3 | Clasificar contratos y decidir registro ante PROFECO | Abogado | Abierto |
| 4 | Unificar la regla de vigencia de Bunz (contradicción §6.1) | Fundador + abogado | Abierto |
| 5 | Anexo de Pagos: LITE, citas y agregadores | Fundador | Abierto |
| 6 | Alinear conservación de evidencia (5 años vs 12 meses) | Abogado + técnico | Abierto |
| 7 | Documento fiscal (CFDI, retenciones, regímenes) | Contador | Abierto |
| 8 | Licencia de PI y software | Abogado | Abierto |
| 9 | Política de uso aceptable y seguridad | Fundador + abogado | Abierto |
| 10 | Acuerdo intragrupo de datos | Abogado + privacidad | Abierto |
| 11 | Redactar opción de venta (hoy solo papel de trabajo) | Abogado | Abierto |
| 12 | Publicar versión y fecha en el cuerpo de cada documento | Técnico | Abierto |
| 13 | Verificar que cada alta guarde versión, hash y evidencia | Técnico | Verificado en contrato y turnos; revisar alta web y pago-terceros |

---

## 8. Anexo: documentos de trabajo fuera del código

Estos no son texto publicado; son expediente interno y no deben citarse como contrato:

- **Docs/legal/** números 00 a 16 (índice, RAT, ARCO, conservación, DPA, comodato, opción de venta, chargebacks, aviso, Rabbitter, Bunz, evidencia de aceptación, anexos, fiscal, 626, matriz de tratamientos).
- **Docs/MCCE-CONTRATO-AFILIADO-v1.0.md**, **MCCE-CONTRATO-MARCO-v1.2.md**, **MCCE-CONTRATO-ECONOMICO-HIBRIDO-v1.0.md**, **MCCE-EXPEDIENTE-LEGAL-OPERATIVO-v1.2.md**, **MCCE-PAQUETE-FISCAL-LEGAL-PRIVACIDAD.md**, **MCCE-LEGAL-PENDIENTES-PARA-LLENAR.md**.
- **Docs/AVISO-DE-PRIVACIDAD-RABBITTY.md** y **Docs/AUDITORIA-LEGAL-PRIVACIDAD-HALLAZGOS-Y-CIERRE-2026-11-07.md**.
- **Docs/PAYMENTS/** (estrategia Rabbitty Pay, PSP, hardware, terminal).

Si alguno contradice el texto canónico, manda el canónico (código) y hay que retirar o marcar el de trabajo.

