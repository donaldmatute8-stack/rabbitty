# RABBITTY 2027 · GROWTH MASTERPLAN

**Documento maestro de estrategia, producto y expansión territorial**
**Versión:** 1.0 · propuesta para decisión
**Fecha:** 2026-12-01
**Horizonte:** diciembre 2026 – diciembre 2027
**Fuentes:** Rabbitty Local Growth Network (maestro), Rabbitty Exchange, Rabbitty Merch / Rabbitty Plus
**Estado:** estrategia consolidada. No sustituye los documentos técnicos por línea; los ordena y les fija dependencias, metas y compuertas.

---

## 0. Resumen ejecutivo

Rabbitty no necesita convencer a un comercio de abandonar Uber Eats, DiDi Food, Rappi, su POS o su libreta. Necesita darle una razón para **estar** en Rabbitty, después una razón para **vender** desde Rabbitty y, solo cuando ya obtuvo valor, una razón para **operar** desde Rabbitty.

La estrategia tiene cuatro motores y una infraestructura:

| Motor | Función | Documento base |
|---|---|---|
| **Rabbitty Local Growth Network** | Adquirir comercios y Rabbiters, localidad por localidad | Local Growth Network |
| **Rabbitty Commerce + Admin** | Convertir presencia en operaciones y operaciones en hábito | Local Growth Network + producto actual |
| **Rabbitty Plus + Merch Intelligence** | Retener, monetizar afinidad y aumentar recurrencia | Rabbitty Merch / Plus |
| **Rabbitty Exchange** | Convertir inventario comercial disponible en distribución y adquisición | Rabbitty Exchange |

La secuencia no es negociable:

```
Growth Network incorpora comercios
        ↓
los comercios atraen Rabbiters
        ↓
Commerce genera operaciones
        ↓
Admin profundiza la relación
        ↓
Plus aumenta recurrencia
        ↓
Merch Intelligence monetiza afinidad
        ↓
Exchange amplifica la distribución de toda la red
```

**Decisión maestra:** el primer semestre de 2027 se dedica a **densidad comercial y actividad transaccional** en una sola localidad: **Bucerías**. No se dispersa el equipo construyendo funcionalidades premium antes de demostrar que una localidad funciona.

**Objetivo operativo inicial de Bucerías:**

- 50 comercios afiliados.
- 30 comercios realmente activos.
- 10 comercios operando pedidos o ventas dentro de Rabbitty.
- 1,000 Rabbiters registrados.
- QR de Rabbitty en todos los comercios participantes.
- Primera campaña de adquisición financiada parcialmente con Rabbitty Exchange.

Eso no es una cifra para presumir: es la prueba de que el modelo territorial es replicable.

---

## 1. Tesis y principios

### 1.1 La tesis

1. **Entrar por donde ya están los comercios.** Los comercios que ya venden por agregadores tienen catálogo, fotos, pedidos digitales, disciplina operativa y disposición a pagar por clientes. No hay que evangelizarlos; hay que ofrecerles el siguiente nivel.
2. **No exigir migración.** Estar en Rabbitty no obliga a dejar Uber, DiDi, Rappi ni el POS actual.
3. **Subir por una escalera, no vender todo de golpe.** Presencia → Commerce → Operations.
4. **Densidad antes que cobertura.** 200 afiliados dispersos no sirven si el Rabbiter no encuentra dónde usar Rabbitty. La unidad de expansión es la localidad, no la ciudad.
5. **La gratuidad debe ser un producto completo.** Plus no se vende haciendo mala la versión gratis; se vende haciendo que la membresía valga más.
6. **Exchange no es trueque.** Es una red de intercambio de inventario comercial y capacidad publicitaria, con créditos internos respaldados por obligaciones verificables.
7. **El comercio activo no es el que tiene ficha.** Activo = realiza acciones comerciales medibles: recibe pedidos, valida canjes, publica promociones, usa reportes, atiende clientes.
8. **Exchange puede financiar la adquisición antes de que exista presupuesto publicitario.** Esa es su ventaja estratégica.

### 1.2 Principios de ejecución

- **Una localidad, un responsable, una campaña.** No abrir mercados sin dueño territorial.
- **Medir activación, no registros.** Un alta sin primera operación no cuenta para la meta principal.
- **Cada escritura sensible deja evidencia.** Autoridad en servidor, auditoría, idempotencia y scopes por tenant/sucursal.
- **Nada de datos inventados.** Si falta una fuente: `UNKNOWN`, `UNAVAILABLE` o no se muestra.
- **Tres economías separadas:** fiat, Bunz y REC. Nunca se mezclan.
- **Flags y compuertas.** Cada línea nueva se enciende por tenant, fase o mercado; siempre con kill switch.
- **No construir software para validar lo que se puede validar a mano.** Exchange empieza con acuerdos manuales; Plus empieza con tres beneficios; los agregadores empiezan con un adaptador.

---

## 2. Estado actual a diciembre 2026

### 2.1 Lo que ya existe y está en producción

| Capacidad | Estado | Evidencia / notas |
|---|---|---|
| Admin web completo (POS, caja, menú, inventario, reportes, CRM, campañas, reservas, membresías) | **IMPLEMENTED** | `apps/admin`, `packages/api`; 626 Café operando |
| App Rabbitter (Telegram/miniapp + shell nativo) | **IMPLEMENTED** | `telegram-miniapp`, Capacitor; carga `app.rabbitty.me` |
| Bunz: wallet, minteo, canjes, libro detrás de flag | **IMPLEMENTED / PARCIAL** | Según auditoría de Merch Intelligence; ledger con flag |
| Admin móvil `/m` | **IMPLEMENTED + WIRED** | Dueños, gerentes y admins; 11 rutas; selector de sucursal; PWA; consentimiento |
| QR de acceso + código corto de emparejamiento | **IMPLEMENTED** | HMAC, un solo uso, TTL 5 min, rate limit |
| Login OTP | **PARCIAL** | México bloqueado por falta de proveedor SMS; Telegram/correo disponibles |
| `/updates` automatizado | **IMPLEMENTED** | Workflow publica `updates/*.md`, notifica y envía correo |
| Membresías (planes, miembros, beneficios) | **IMPLEMENTED** | Admin completo + lectura móvil |
| Reservas, pedidos, KDS, inventario | **IMPLEMENTED** | Móvil con escrituras reversibles y auditoría |
| Motor de reglas, campañas, segmentos, referidos | **PARCIAL** | Existe base; falta instrumentación de adquisición |
| Entrega local / Uber Direct | **PARCIAL** | Servicio existente; cobertura y condiciones a validar |

### 2.2 Lo que falta para ejecutar el plan

| Capacidad | Estado | Por qué bloquea |
|---|---|---|
| Onboarding asistido de comercios | **SPEC ONLY** | Sin esto, cada alta depende de configuración manual |
| Onboarding autogestionado | **SPEC ONLY** | Necesario para volumen y comercios fuera de la zona del equipo |
| Importación CSV de catálogos | **SPEC ONLY** | Sin esto, digitalizar 20–30 comercios es artesanal |
| Plantillas por vertical | **SPEC ONLY** | Restaurante, café, gym, hotel y tienda no configuran lo mismo |
| Merchant Acquisition CRM | **SPEC ONLY** | Sin pipeline, el equipo comercial vive en WhatsApp y hojas |
| Atribución QR / enlaces / códigos | **PARCIAL** | Existen QR; falta atribución de campaña y CAC |
| Capa de pedidos externos (agregadores) | **SPEC ONLY** | No debe ser requisito para lanzar; sí una línea técnica posterior |
| `Rabbitty Plus` | **SPEC ONLY** | Documento conceptual; sin catálogo, economía ni entitlement de membresía |
| `Rabbitty Exchange` / REC | **SPEC ONLY** | Sin ledger, valoración, contratos ni redención |
| Merch Intelligence / Top Fans / POD | **SPEC ONLY / PARCIAL** | Existe plan en `DOCS/CONCEPTOS/MERCH-INTELLIGENCE`; no implementado |
| Gating por plan/paquete | **PARCIAL** | `ownedBusinesses.package` existe sin enforcement |
| Analítica de activación y cohortes | **PARCIAL** | Reportes operativos sí; embudo comercial no |

### 2.3 Nota de nomenclatura

- **Rabbitty Merch** (documento de membresía) se implementa como **`Rabbitty Plus`**.
- **Merch Intelligence** es la línea de comunidad, reconocimiento, afinidad y comercio de marca. No es la membresía.
- **Rabbitty Exchange** es la red de intercambio B2B y capacidad publicitaria. No es Bunz.
- **REC** es la unidad contable interna de Exchange. No es dinero ni Bunz.

---

## 3. Arquitectura estratégica

### 3.1 Los cuatro motores

```
┌──────────────────────────────────────────────────────────────┐
│                  RABBITTY LOCAL GROWTH NETWORK               │
│  adquisición · onboarding · activación · expansión territorial│
└───────────────┬───────────────────────────────┬──────────────┘
                │                               │
      ┌─────────▼─────────┐           ┌─────────▼─────────┐
      │  RABBITTY COMMERCE │           │ RABBITTY EXCHANGE │
      │  pedidos, compras  │           │ inventario B2B    │
      │  + ADMIN/POS/CRM   │           │ + media network   │
      └─────────┬─────────┘           └─────────┬─────────┘
                │                               │
      ┌─────────▼─────────┐                     │
      │   RABBITTY PLUS    │◄────────────────────┘
      │ retención/beneficios│      distribución y campañas
      │ + MERCH INTELLIGENCE│
      └───────────────────┘
```

### 3.2 Regla de secuencia

| Fase | Motor dominante | Resultado esperado |
|---|---|---|
| 1. Presencia | Growth Network | Comercios publicados y QR activos |
| 2. Transacción | Commerce | Pedidos, canjes, primeras compras |
| 3. Operación | Admin/POS/CRM | Caja, inventario, reportes, recurrencia |
| 4. Retención | Plus + Merch | Membresía, beneficios, comunidad |
| 5. Distribución | Exchange | Publicidad y capacidad que financian crecimiento |

No se salta una fase. Un comercio puede quedarse en la fase 1; es válido. Lo que no se permite es declararlo “activo” si no ejecutó una acción comercial medible.

### 3.3 Prioridades maestras 2027

No todas las líneas se ejecutan con la misma intensidad:

| Prioridad | Línea | Enfoque |
|---|---|---|
| 1 | Producto y estabilidad | Cerrar testeo y operación confiable |
| 2 | Local Growth Network | Incorporación masiva y adquisición |
| 3 | Commerce + Admin | Activación y conversión de comercios |
| 4 | Exchange | Alianzas y distribución publicitaria |
| 5 | Plus y Merch Intelligence | Retención y monetización posterior |

El primer semestre se dedica a densidad comercial y actividad transaccional. No se dispersa el equipo construyendo funcionalidades premium mientras se conquista la primera localidad.

---

## 4. Rabbitty Local Growth Network

### 4.1 Los tres niveles de incorporación

| Nivel | Nombre | Qué obtiene el comercio | Criterio de entrada | Métrica de éxito |
|---|---|---|---|---|
| 1 | **Rabbitty Presence** | Perfil, ubicación, catálogo, horarios, promociones, QR | Datos verificados + autorización de materiales | Publicado y con QR activo |
| 2 | **Rabbitty Commerce** | Tienda, pedidos directos, promociones, clientes, membresías, beneficios | Catálogo operativo + canal de contacto + reglas de entrega | Primera operación válida |
| 3 | **Rabbitty Operations** | Admin como herramienta diaria: POS, caja, inventario, reportes, CRM | Operación real y disposición a migrar procesos | Uso recurrente semanal |

**Regla comercial:** nunca vender el nivel 3 en la primera visita. La propuesta inicial es presencia + canal adicional; el POS se propone cuando el comercio ya experimentó valor.

**Precio:** hipótesis a validar, no decisión cerrada. Presence puede ser gratuita o de bajo costo; Commerce y Operations deben cobrarse por valor operativo, no por “estar listado”. Ver §10.

### 4.2 Los cinco canales de adquisición

#### Canal A · Comercios que ya usan agregadores

- **Perfil:** ya digitalizados, con fotos, menú, pedidos y disposición a pagar por clientes.
- **Mensaje:** “Ya tienes presencia digital y recibes pedidos. Rabbitty te da otro canal de clientes, promociones, fidelización y herramientas comerciales. No necesitas dejar las plataformas que ya usas.”
- **Prospección:** mapear los comercios visibles en Uber Eats, DiDi Food y Rappi por zona; registrar en el CRM; validar autorización antes de usar materiales.
- **Límite:** no prometer sincronización automática de pedidos. Eso requiere integración autorizada y técnicamente habilitada.
- **KPI:** leads con agregador, conversión a Presence, tiempo a primera publicación.

#### Canal B · Rabbitty Field Acquisition

- **Perfil:** equipo comercial recorriendo corredores comerciales por zona.
- **Verticales:** restaurantes, cafeterías, taquerías, neverías, tiendas, gimnasios, hoteles y servicios turísticos.
- **Regla:** suficiente densidad en una misma zona antes de pasar a la siguiente.
- **KPI:** visitas por zona, contactos válidos, conversión por corredor, cobertura.

#### Canal C · Rabbitty Exchange como canal de distribución

- **Perfil:** medios, imprentas, agencias, publicidad exterior, hoteles y empresas de servicios.
- **Mecánica:** el aliado produce o difunde materiales con QR de Rabbitty para comercios; recibe capacidad de intercambio (REC) y participación en campañas.
- **Ventaja:** convierte inventario no vendido en distribución real.
- **KPI:** aliados fundadores, inventario comprometido, comercios activados por material, CAC financiado por Exchange.

#### Canal D · Merchant Referral

- **Mecánica:** cada afiliado invita comercios.
- **Condición de recompensa:** el referido completa onboarding, publica su negocio, activa su primer canal comercial y genera su primera operación válida.
- **Prohibición:** pagar por registros vacíos.
- **KPI:** referidos válidos, activación del referido, ingreso atribuido.

#### Canal E · Rabbitter Acquisition

- **Materiales:** QR de establecimiento, menú/catálogo, beneficios, membresía, primera compra y enlace de invitación.
- **Mecánica:** el usuario llega por un negocio concreto y descubre la red.
- **KPI:** registros por comercio, primera compra, recurrencia, costo por Rabbiter activado.

### 4.3 Onboarding: la pieza que debe existir antes de salir en volumen

#### A. Assisted Onboarding (equipo comercial)

Flujo mínimo:

1. Crear tenant y sucursal.
2. Registrar propietario y usuarios administrativos.
3. Asignar categoría, nicho, ubicación y horarios.
4. Importar catálogo (CSV o captura asistida).
5. Subir fotos y descripción.
6. Configurar operación: pickup, delivery, mesas, reservas, métodos de pago.
7. Validar datos y publicar.
8. Entregar QR y material.
9. Programar el journey de 60 días.

#### B. Self-Service Onboarding

1. Crear cuenta.
2. Registrar negocio.
3. Añadir sucursal.
4. Importar catálogo.
5. Configurar servicios y entrega.
6. Invitar empleados.
7. Publicar.

#### Requisitos técnicos

| Funcionalidad | Prioridad | Notas |
|---|---|---|
| Creación de tenants y sucursales | Alta | Reutilizar `ownedBusinesses`, `restaurants`, `branches` |
| Invitación de propietario y roles | Alta | Dueño, gerente, admin; staff operativo después |
| Importación CSV de catálogos | Alta | Validación, errores por fila, idempotencia |
| Carga múltiple de fotos | Alta | Cuota, compresión, S3 existente |
| Plantillas por vertical | Alta | Restaurante, café, gym, hotel, tienda, servicios |
| Duplicar catálogo entre sucursales | Media | Multi-sucursal |
| Onboarding autogestionado | Alta | Formulario + revisión automática/manual |
| Importación directa de agregadores | Posterior | Solo con autorización y API |
| Publicación con checklist | Alta | Evita fichas incompletas |

**Regla:** el onboarding debe ser específico por vertical. Un restaurante no configura lo mismo que un hotel o un gimnasio.

### 4.4 Merchant Activation Journey (60 días)

| Días | Etapa | Acciones | Criterio de salida |
|---|---|---|---|
| 0–7 | **Presencia** | Publicación, QR, materiales, verificación de datos | Ficha publicada + QR colocado |
| 8–15 | **Primeros usuarios** | Promoción de bienvenida, campaña local, primeras interacciones | ≥ 10 Rabbiters alcanzados |
| 16–30 | **Primeras operaciones** | Pedido directo, canje, beneficio o reserva | ≥ 1 operación válida |
| 31–45 | **Administración** | Reportes, clientes, campañas, herramientas del Admin | ≥ 1 reporte consultado / campaña creada |
| 46–60 | **Operación integrada** | Propuesta de POS, caja, inventario, usuarios | Decisión informada (sí/no) |

No todos llegan al nivel 3. Una tienda pequeña puede vivir en Presence + Commerce. Un restaurante de alto volumen probablemente sí quiera Operations.

### 4.5 Canales de pedido y capa de integración externa

| Canal | Responsable inicial | Regla |
|---|---|---|
| Pedidos Rabbitty | Rabbitty Commerce | Canal propio, atribución completa |
| Pedidos agregadores | Plataforma correspondiente | No se promete integración automática hasta que exista |
| Teléfono / WhatsApp | Comercio o canal directo | Puede digitalizarse después |
| Mostrador / mesa | POS del comercio o Rabbitty Admin | Fuera de la capa externa |

**External Order Integration Layer** (posterior, no requisito de lanzamiento):

- Adaptadores por proveedor.
- Mapeo de sucursal.
- Mapeo de productos y variantes.
- Normalización de pedidos.
- Sincronización de disponibilidad.
- Estados, cancelaciones y conciliación.
- Identificación obligatoria del canal de origen.

**Oportunidad adicional:** Uber Direct y DiDi Tu Negocio permiten usar redes de reparto para pedidos nacidos en canales propios. Evaluar por costo, cobertura y condiciones; no desarrollar flota propia al inicio.

### 4.6 Expansión territorial

| Etapa | Mercados | Compuerta para avanzar |
|---|---|---|
| Mercado inicial | **Bucerías** | 50 afiliados, 30 activos, 10 con operación, 1,000 Rabbiters |
| Expansión regional | Mezcales · Nuevo Nayarit · La Cruz de Huanacaxtle | Bucerías estable y con responsable local |
| Consolidación regional | Puerto Vallarta · San Pancho · Sayulita | Equipo comercial local + aliados regionales |
| Expansión estatal | Tepic · Guadalajara | Playbook probado y responsables territoriales |

**Prohibición:** abrir una localidad sin responsable, comercios activos y campaña propia. La cobertura no es un mapa; es actividad.

### 4.7 Playbook de venta por tipo de comercio

| Tipo | Propuesta |
|---|---|
| Restaurante con Uber/Rappi/DiDi | Otro canal de adquisición y fidelización |
| Restaurante tradicional | Digitalización y pedidos |
| Café o nevería | Clientes recurrentes, promociones y recompensas |
| Gimnasio | Membresías, comunidad y fidelización |
| Hotel | Visibilidad, experiencias y consumo cruzado |
| Tienda | Catálogo, clientes y promociones |
| Servicios | Captación, agenda y recompra |

Mensaje común:

> “No queremos reemplazar tus canales actuales. Queremos que tengas una red adicional de clientes, herramientas para fidelizarlos y una plataforma que pueda crecer contigo.”

### 4.8 Merchant Acquisition CRM

Debe permitir:

- Prospecto y razón social.
- Localidad y zona.
- Categoría y vertical.
- Contacto comercial.
- Plataformas que usa hoy (Uber, DiDi, Rappi, POS, ninguno).
- Estado de negociación.
- Fecha de seguimiento y próxima acción.
- Responsable comercial.
- Estado de onboarding.
- Fecha de activación.
- Motivo de abandono / pérdida.

**Pipeline mínimo:** Lead → Contactado → Interesado → Onboarding → Publicado → Activado → En riesgo → Perdido.

**Regla:** sin CRM no se escala el equipo comercial. Las hojas de cálculo no son una fuente de verdad.

---

## 5. Rabbitty Exchange

### 5.1 Concepto

No es una comunidad de trueque. Es una **red de intercambio de inventario comercial y capacidad publicitaria**.

Ejemplo:

- Una radio entrega espacios publicitarios no vendidos por valor negociado de $100,000 MXN.
- Rabbitty le reconoce 100,000 REC.
- La radio usa esos REC para consumir alimentos, experiencias, viajes o servicios de la red.
- Rabbitty obtiene publicidad; los comercios obtienen ventas y visitas.
- La radio monetiza inventario que probablemente habría quedado vacío.

**Argumento comercial:** “No estás regalando espacios; estás monetizando inventario no comercializado”.

**Identidad:** `RABBITTY EXCHANGE · Your inventory. Your network. Your growth.`

**Dos productos, una infraestructura:**

- **Exchange:** mercado de intercambio entre empresas.
- **Media Network:** red de medios y distribución publicitaria.

La misma infraestructura de ofertas, valoración, ledger, matching y redención sirve a ambos. No se construyen dos sistemas.

**Principio comercial:** no vender publicidad; vender **crecimiento financiado con capacidad disponible**. La conversación no es “dame publicidad y te doy consumo”, sino “integra tu inventario no comercializado a una red que te permite acceder a nuevos clientes, servicios y oportunidades comerciales”.

### 5.2 REC · Rabbitty Exchange Credits

| Atributo | Regla |
|---|---|
| Naturaleza | Unidad contable interna de intercambio |
| No es | Dinero, Bunz, depósito, moneda convertible |
| Respaldo | Obligación comercial verificable del proveedor |
| Emisión | Solo contra inventario/compromiso validado |
| Límites | Exposición por empresa, vencimientos, cupos de aceptación |
| Redención | Solo en afiliados y condiciones definidas |
| Contabilidad | Libro separado del fiat y de Bunz |

**Regla dura:** no se permite emisión de REC sin respaldo. Sin esta regla, Exchange se convierte en deuda comercial sin liquidez.

### 5.3 Tres economías separadas

| Sistema | Función | Nunca se mezcla con |
|---|---|---|
| **Fiat** | Pagos, cobros, comisiones, impuestos | Bunz / REC |
| **Bunz** | Recompensas y consumo interno | Fiat / REC |
| **REC** | Intercambio B2B de inventario y capacidad | Fiat / Bunz |

Cada economía tiene su ledger, sus reportes y su tratamiento fiscal. La conversión directa entre ellas queda prohibida salvo decisión legal/financiera explícita.

### 5.4 Lado de la oferta (inventario)

| Aliado | Inventario típico |
|---|---|
| Radio / TV | Spots remanentes, menciones, entrevistas, patrocinios |
| Publicidad exterior | Espectaculares, pantallas, mobiliario urbano |
| Imprentas | Impresión, lonas, folletos, producción |
| Hoteles / turismo | Noches, upgrades, experiencias, tours |
| Productoras / agencias | Foto, video, campañas, diseño |
| Restaurantes | Capacidad en horarios de baja demanda |
| Transporte | Capacidad en horarios específicos |

**Valoración:** conservadora y verificable. No usar tarifas de lista infladas. Considerar disponibilidad real, vigencia, condiciones y evidencia de cumplimiento.

### 5.5 Lado de la demanda (afiliados que aceptan REC)

Cada afiliado define:

- Productos o servicios elegibles.
- Horarios, fechas y temporadas excluidas.
- Cupos disponibles.
- Límite por usuario.
- Porcentaje máximo de capacidad destinado a intercambio.

**Condición de sostenibilidad:** el intercambio debe consumir **capacidad incremental**, no desplazar ventas que el negocio ya habría realizado.

### 5.6 Intercambios multilaterales

El valor no está en el trueque bilateral. Está en resolver la doble coincidencia de necesidades con una red y un ledger:

```
Radio entrega publicidad  → recibe REC
Hotel ofrece hospedaje    → recibe REC de la radio
Restaurante ofrece experiencia → recibe REC del hotel
Imprenta produce materiales → recibe REC del restaurante
Radio consume servicios con sus REC
```

**Requisitos:** ofertas compatibles, aprobaciones, contratos, límites de exposición, vencimientos y evidencia de cumplimiento.

**Campañas cruzadas (Rabbitty Cross-Promotion):**

- La radio anuncia Rabbitty.
- Los espectaculares refuerzan la campaña.
- Los restaurantes colocan QR en sus establecimientos.
- Los hoteles ofrecen beneficios a sus huéspedes.
- La imprenta produce materiales para los comercios.
- Los negocios promueven Rabbitty entre sus clientes.
- Los nuevos Rabbiters descubren otros negocios afiliados.

Cada aliado se convierte en un canal de distribución. El panel de resultados muestra campañas ejecutadas, inventario utilizado, beneficios redimidos y tráfico atribuible cuando sea medible.

### 5.7 Módulos del producto

| Módulo | Función | MVP |
|---|---|---|
| Inventory Marketplace | Publicar inventario disponible | Sí |
| Valuation Engine | Valorar cada oferta | Sí, manual asistida |
| Exchange Ledger | Saldos, obligaciones y movimientos REC | Sí |
| Matching Engine | Encontrar coincidencias | Después |
| Campaign Manager | Crear y ejecutar campañas | Después |
| Redemption Engine | Canjear capacidad | Sí |
| Performance Analytics | Medir resultados y utilización | Sí, básico |

Al inicio puede operar con panel interno + automatizaciones. No se necesita el marketplace completo el día uno.

### 5.8 Atribución y medición

- QR por aliado, campaña y comercio.
- Códigos y enlaces con UTM.
- Registro de origen del Rabbiter.
- Redención vinculada a campaña.
- Reporte para el aliado: campañas ejecutadas, inventario utilizado, beneficios redimidos, tráfico atribuible.

**Indicadores:** inventario adquirido, % redimido, usuarios nuevos atribuibles, margen fiat de operaciones relacionadas.

### 5.9 Riesgos y salvaguardas

| Riesgo | Salvaguarda |
|---|---|
| Emitir REC sin respaldo | Límite por oferta + contrato + aprobación |
| REC como moneda paralela | Prohibición contractual y contable |
| Canibalización de ventas | Solo capacidad incremental |
| Inventario sobrevalorado | Valoración conservadora y evidencia |
| Incumplimiento del aliado | Vencimientos, penalizaciones, reputación |
| Complejidad fiscal | Asesoría legal/financiera desde el piloto |
| Distracción del producto | Exchange se valida a mano antes de software completo |

### 5.10 Etapas de lanzamiento

1. **Red fundadora local (Puerto Vallarta):** 5–10 aliados; 2 medios, 1 exterior, 1 imprenta, 2 hoteles, restaurantes. Inventario real comprometido.
2. **Primera campaña Rabbitty:** espacios, QR, códigos de atribución; medir registros, activaciones y primeras compras.
3. **Exchange operativo:** panel de ofertas, valoración, créditos, solicitudes, aprobaciones y redenciones.
4. **Expansión regional:** medios y empresas de otras ciudades de Jalisco.
5. **National / Global:** reglas por ciudad/país, contratos, impuestos y operación local.

**Primer objetivo:** 10 empresas fundadoras en Puerto Vallarta con inventario real y una primera campaña financiada por intercambio.

---

## 6. Rabbitty Plus (documento “Rabbitty Merch”)

### 6.1 Posicionamiento

> Rabbitty gratis te permite participar en el ecosistema. Rabbitty Plus hace que aprovecharlo sea parte de tu estilo de vida.

No se vende como “quitar anuncios” ni “desbloquear funciones”. Se vende como **acceso a un ecosistema de beneficios** que normalmente no tendrías.

### 6.2 Los cinco beneficios

#### 1. Rabbitty Pass

Credencial digital con beneficios exclusivos en comercios afiliados:

- Café o bebida de cortesía bajo condiciones.
- Upgrade de producto.
- Precio exclusivo en servicios.
- Beneficio especial en restaurantes.
- Experiencias reservadas.

Cada comercio define qué ofrece, cupos, horarios y condiciones. **No hay descuentos universales.**

#### 2. Rabbitty Choice

Un beneficio especial elegible cada mes de una selección personalizada. Crea un motivo para abrir la app todos los meses. Sujeto a disponibilidad y condiciones.

#### 3. Rabbitty Insider

- Preventa de productos.
- Lanzamientos y colecciones.
- Eventos privados.
- Acceso anticipado a promociones.
- Lista prioritaria cuando el negocio lo permita.

Conecta con Merch Intelligence, pero **no compra estatus de fan**.

#### 4. Rabbitty Smart

Asistente de beneficios:

- Dónde hay beneficios cerca.
- Cuáles puede usar hoy.
- Qué ventajas tiene en negocios que frecuenta.
- Qué beneficio mensual no ha usado.
- Cuánto ha ahorrado realmente.

Mensaje: “No tienes que buscar beneficios. Rabbitty los encuentra por ti”.

#### 5. Rabbitty Recognition

- Insignia de miembro.
- Experiencias para miembros activos.
- Acceso a campañas de Top Fans.
- Reconocimiento por antigüedad y participación.
- Sorpresas patrocinadas por negocios.

**Límite:** Premium da acceso a experiencias, no falsifica la relación del usuario con los comercios.

### 6.3 Free vs Plus

| Funcionalidad | Free | Plus |
|---|---|---|
| Wallet y pagos | Sí | Sí |
| Ganar y usar Bunz | Sí | Sí |
| Promociones públicas | Sí | Sí |
| Beneficios exclusivos | — | Sí |
| Rabbitty Choice mensual | — | Sí |
| Acceso anticipado | — | Sí |
| Recomendaciones | Básicas | Avanzadas |
| Colecciones exclusivas | — | Sí |
| Experiencias de miembros | — | Sí |

La versión gratuita debe seguir siendo un producto completo. No se quitan Wallet, pagos ni Bunz.

### 6.4 Economía de la membresía

Regla comercial:

> El valor razonablemente obtenible cada mes debe superar claramente el costo de la membresía.

- Mostrar **ahorro realizado**, nunca ahorro potencial como si ya fuera dinero.
- Los comercios pueden patrocinar beneficios específicos.
- Plus debe ser una herramienta de crecimiento de la red, no solo una suscripción al consumidor.
- Evitar subsidiar indiscriminadamente a los comercios.
- No comprometer la economía Bunz.

**Hipótesis de precio:** a validar con 626 y la red fundadora. No fijar precio público antes de medir valor real mensual, costo de beneficios y disposición a pagar.

### 6.5 Catálogo y reglas de beneficios

Cada beneficio debe tener:

- Comercio y sucursal.
- Tipo de beneficio.
- Valor comercial y costo real.
- Cupo total y por miembro.
- Frecuencia (mensual, semanal, único).
- Horarios y fechas excluidas.
- Condiciones de compra mínima.
- Vigencia.
- Regla de capacidad incremental.
- Evidencia de redención.

### 6.6 Arquitectura de producto

Reutilizar:

- `membershipPlans`, `membershipPlanVersions`, `membershipEntitlements`, `membershipSubscriptions`.
- `entitlementUsages` para redención.
- POS y Admin para validar canjes.
- Notificaciones y outbox.
- Auditoría y rate limits.

Construir:

- Wallet de beneficios Plus.
- Elección mensual (Choice).
- Catálogo de experiencias (Insider).
- Recomendación contextual (Smart).
- Insignias y reconocimiento (Recognition).
- Medición de ahorro realizado.
- Reglas anti-abuso: identidad, cupos, idempotencia, límites por dispositivo/cuenta.

### 6.7 Lanzamiento

1. Tres beneficios: Pass, Choice, Insider.
2. Piloto con 626 y comercios fundadores.
3. Medir 2–3 momentos de valor real al mes.
4. Después: Smart y Recognition con datos reales.

**Métrica de éxito:** que cancelar se sienta como perder algo importante, no como perder un descuento.

### 6.8 Relación con Merch Intelligence

- Merch Intelligence construye afinidad y comunidad (Top Fans, colecciones, productos).
- Plus da acceso y experiencias.
- **Regla:** el estatus de Top Fan se gana por afinidad real; no se compra con la membresía.

---

## 7. Roadmap 2026–2027

### 7.1 Diciembre 2026 · Preparación y activación

**Objetivo:** dejar Rabbitty listo para salir al mercado sin mezclar lanzamiento comercial con una versión inestable.

- Cerrar pruebas finales y bloqueadores.
- Definir onboarding masivo y flujo asistido.
- Preparar importación CSV.
- Preparar material comercial y QR.
- Construir pipeline de prospectos de Bucerías.
- Preparar capacitación comercial.
- Definir indicadores de adquisición y activación.
- Seleccionar comercios piloto.
- Validar manualmente Exchange con 3–5 aliados.
- Definir catálogo mínimo de Plus.

**Compuerta:** ningún lanzamiento comercial si hay un bloqueador operativo abierto.

### 7.2 Enero 2027 · Lanzamiento de Bucerías

- 20–30 comercios prospectados como meta.
- Prioridad: restaurantes, cafés, taquerías, neverías.
- Incorporar comercios que ya operan con agregadores.
- Activar QR en establecimientos.
- Primeros Rabbiters.
- Campañas locales.
- Medir publicados y operando, no registros.

### 7.3 Febrero 2027 · Densidad comercial

- Ampliar catálogo.
- Incorporar gimnasios, tiendas y servicios.
- Campañas de primera compra.
- Referidos de comercios.
- Membresías y Bunz según funciones existentes.
- Primera campaña de Exchange.
- Analizar recurrencia y conversión.

**Meta orientativa:** 40–60 comercios acumulados, 25–35 realmente activos.

### 7.4 Marzo 2027 · Pedidos y operación

- Más comercios en Commerce.
- Mejorar experiencia de pedidos.
- Medir visitas → compras.
- Identificar candidatos a Admin.
- Primer adaptador externo con el proveedor de mejores condiciones.
- Casos de éxito locales.

### 7.5 Abril 2027 · Expansión cercana

- Mezcales y Nuevo Nayarit.
- Responsable territorial.
- Campaña por localidad.
- Alianzas con hoteles y turismo.
- Exchange regional.
- Promociones cruzadas.

### 7.6 Mayo 2027 · Puerto Vallarta

- Prospección y afiliados ancla.
- Acuerdos con medios y publicidad.
- Campaña de lanzamiento.
- Activación por QR y beneficios.
- Oportunidades de Admin.

**Compuerta:** no abrir si Bucerías aún requiere atención operativa constante.

### 7.7 Junio 2027 · Consolidación regional

- Mejorar onboarding.
- Automatizar tareas repetitivas.
- Rentabilidad por afiliado.
- CAC de comercios y Rabbiters.
- Retención.
- Desempeño de Exchange.
- Soporte comercial.

### 7.8 Julio 2027 · Sayulita y San Pancho

- Hoteles, restaurantes, experiencias, transporte.
- Campañas para visitantes y residentes.
- Red turística diferenciada.

### 7.9 Agosto 2027 · Admin Adoption

- Campaña de conversión de afiliados.
- Capacitación de propietarios.
- POS e inventario.
- Reportes y CRM.
- Pedidos centralizados donde existan integraciones.
- Casos de éxito.

### 7.10 Septiembre 2027 · Expansión estatal

- Tepic y evaluación de Guadalajara.
- Responsables comerciales.
- Afiliados fundadores.
- Competencia y densidad.
- Replicar onboarding.
- Acuerdos regionales de medios y Exchange.

### 7.11 Octubre 2027 · Rabbitty Growth Network

- Campañas entre localidades.
- Promociones cruzadas.
- Exchange multilateral.
- Referidos regionales.
- Alianzas con cadenas.
- Merch Intelligence y Plus solo donde tráfico y economía lo justifiquen.

### 7.12 Noviembre 2027 · Optimización y escalamiento

- Cohortes de afiliados.
- Actividad de Rabbiters.
- Optimizar adquisición.
- Conversión a Admin.
- Ciudades con mejor potencial.
- Preparar expansión nacional.

### 7.13 Diciembre 2027 · Cierre y siguiente ciclo

- Rentabilidad.
- Retención de comercios y usuarios.
- Desempeño de Exchange.
- Actividad de Commerce.
- Penetración de Admin.
- Selección de nuevas ciudades.

### 7.14 Compuertas trimestrales

| Trimestre | Compuerta |
|---|---|
| Q1 2027 | Bucerías con 40–60 comercios y 25–35 activos |
| Q2 2027 | Primera operación externa + expansión a Mezcales/Nuevo Nayarit/PV |
| Q3 2027 | Admin Adoption medible + Sayulita/San Pancho |
| Q4 2027 | Red medible, Exchange operativo, decisión de expansión nacional |

---

## 8. Roadmap técnico

### 8.1 P0 · Antes de enero 2027

| ID | Entregable | Depende de | Criterio de aceptación |
|---|---|---|---|
| P0-01 | Onboarding asistido de comercios | Auth, tenants, branches | Alta completa sin SQL manual |
| P0-02 | Importación CSV de catálogo | Menú/productos | Errores por fila, idempotencia, preview |
| P0-03 | Plantillas por vertical | Nichos | Configuración inicial distinta por vertical |
| P0-04 | Publicación con checklist | Onboarding | No se publica ficha incompleta |
| P0-05 | Merchant Acquisition CRM | Core | Pipeline, tareas, seguimiento, motivo de pérdida |
| P0-06 | QR y enlaces con atribución | QR existente | Origen de comercio/campaña medible |
| P0-07 | Panel de activación | Eventos | Publicado → primera operación → recurrente |
| P0-08 | Referidos de comercios | Referrals existente | Recompensa solo tras activación |
| P0-09 | Catálogo mínimo Plus | Membresías | 3 beneficios piloto con reglas |
| P0-10 | Validación manual Exchange | Contratos | 3–5 aliados con inventario real |

### 8.2 P1 · Q1–Q2 2027

- Capa de pedidos externos: diseño + primer adaptador.
- Gating por plan/paquete.
- Embudo comercial instrumentado.
- Onboarding autogestionado.
- Duplicación de catálogo entre sucursales.
- Medición de CAC y cohortes.
- Exchange MVP: ofertas, valoración, ledger, redención.

### 8.3 P2 · Q2–Q3 2027

- Exchange: matching, campañas, analytics.
- Plus: Wallet de beneficios, Choice, Insider.
- Atribución completa de campañas Exchange.
- Admin Adoption: métricas de uso y campañas de conversión.

### 8.4 P3 · Q3–Q4 2027

- Plus: Smart y Recognition.
- Merch Intelligence: Top Fans, colecciones, POD si el piloto lo justifica.
- Exchange regional y multilocal.
- Expansión estatal.

### 8.5 Modelo de datos propuesto (nuevo)

| Entidad | Propósito |
|---|---|
| `merchant_leads` | Prospectos, zona, canal, estado, responsable |
| `merchant_onboarding_tasks` | Checklist y bloqueos por tenant |
| `catalog_imports` | Archivo, filas, errores, estado |
| `merchant_activation_events` | Publicado, primera operación, recurrencia |
| `referral_attributions` | Quién refirió a quién y cuándo activó |
| `exchange_offers` | Inventario ofrecido, valoración, vigencia |
| `exchange_credit_ledger` | Emisión, consumo, vencimiento de REC |
| `exchange_redemptions` | Canje en afiliado, evidencia, campaña |
| `exchange_campaigns` | Campaña, aliados, presupuesto, atribución |
| `plus_benefit_catalog` | Beneficios, reglas, cupos, comercio |
| `plus_benefit_wallets` | Beneficios disponibles por miembro |
| `plus_benefit_redemptions` | Canje, ahorro realizado, auditoría |

Todas las tablas nuevas: aditivas, con tenant/branch scope, auditoría e idempotencia donde haya dinero, créditos o beneficios.

### 8.6 Reutilización obligatoria

- Identidad y sesión: `users`, NextAuth.
- Tenants: `ownedBusinesses`, `restaurants`, `branches`.
- Pagos: Stripe Connect / payment core.
- Bunz: ledger existente (detrás de flag).
- Membresías: planes, versiones, entitlements, suscripciones.
- Notificaciones: outbox + APNs/FCM.
- Medios: S3.
- Auditoría: `auditEntries`.
- Admin móvil: `/m` y shell actual.
- Reportes: `analytics`.
- Campañas y segmentos: `campaigns`, `crm`.

**Prohibición:** crear un segundo sistema de comercios, una segunda wallet o un segundo ledger de Bunz.

### 8.7 Dependencias críticas

| Si falta… | Se bloquea… |
|---|---|
| Onboarding asistido + CSV | Volumen de comercios y lanzamiento Bucerías |
| CRM comercial | Medición de CAC, pipeline y responsables |
| Atribución QR/enlace | CAC real, Exchange y campañas |
| Catálogo de beneficios + reglas | Plus |
| Ledger REC + contratos | Exchange |
| Consentimiento y datos | Smart / personalización |
| Plan gating | Monetización por paquete |
| Soporte y SLA | Retención y operación |

---

## 9. Métricas y gobierno

### 9.1 North Star

> **Comercios activos con actividad comercial medible por localidad.**

No descargas. No registros brutos. No fichas publicadas sin operación.

### 9.2 Árbol de indicadores

| Área | Indicador | Definición |
|---|---|---|
| Adquisición | Merchant Leads | Comercios prospectados |
| Adquisición | Merchant Conversion | Prospectos que se afilian |
| Onboarding | Onboarding Completion | Altas completadas |
| Activación | Published Merchants | Comercios publicados |
| Activación | Active Merchants | Comercios con actividad real |
| Transacción | Commerce Activation | Comercios con operaciones Rabbitty |
| Operación | Admin Adoption | Comercios que usan Admin |
| Usuarios | Active Rabbitters | Usuarios con actividad comercial |
| Usuarios | Repeat Purchase | Recompra |
| Cobertura | Local Coverage | Cobertura por localidad |
| Economía | CAC | Costo de adquisición |
| Retención | Retention | Permanencia de comercios y usuarios |
| Exchange | Inventory Redeemed | % de inventario utilizado |
| Plus | Value Moments | Momentos de valor real por miembro/mes |

### 9.3 Metas de referencia año 1

| Meta | Rango |
|---|---|
| Comercios afiliados acumulados | 150–250 |
| Comercios activos | 100–160 |
| Rabbiters registrados | 3,000–5,000 |
| Comercios activos usando funciones comerciales | 40–60% |

Son objetivos de planeación, no pronósticos. Se recalibran tras 60–90 días de datos reales.

### 9.4 Tres tableros

1. **Producto y estabilidad:** bugs, disponibilidad, tiempos, incidentes, adopción de `/m`.
2. **Expansión comercial:** leads, conversión, onboarding, publicados, activos, CAC.
3. **Crecimiento de usuarios:** Rabbiters, primera compra, recurrencia, Plus, Exchange.

No se mezclan en un solo dashboard. Desarrollo no es resultado comercial.

### 9.5 Cadencia

- **Diario:** operación y bloqueadores.
- **Semanal:** pipeline comercial, activaciones, incidentes.
- **Mensual:** cohortes, CAC, retención, economía.
- **Trimestral:** compuertas de expansión y recálculo de metas.

### 9.6 Reglas de datos

- Una fuente de verdad por métrica.
- Definiciones documentadas.
- Un comercio no es activo por tener ficha.
- Un correo enviado no es una activación.
- Un REC emitido no es ingreso.
- Si falta la fuente: `UNKNOWN`, no cero.

---

## 10. Economía y precios (hipótesis a validar)

### 10.1 Comercios

| Nivel | Modelo posible | Validar |
|---|---|---|
| Presence | Gratis o bajo costo | Valor de estar listado y recibir QR |
| Commerce | Suscripción o comisión por operación | Volumen, margen, disposición a pagar |
| Operations | Suscripción por sucursal/terminal | Ahorro operativo vs POS actual |

No fijar precios antes de medir:

- Costo de onboarding por comercio.
- Costo de soporte.
- CAC por canal.
- Ingreso por operación.
- Retención a 90/180 días.

### 10.2 Plus

- Precio mensual a validar.
- Costo real de beneficios.
- % financiado por comercios.
- Ahorro real por miembro.
- Churn y motivos.

**Regla:** si el valor real mensual no supera el precio, no se lanza.

### 10.3 Exchange

- Los REC no son ingreso.
- El ingreso es fiat por operaciones relacionadas, comisiones o servicios.
- Medir margen fiat, no “valor” de inventario.
- Provisionar obligaciones y vencimientos.

---

## 11. Riesgos y mitigaciones

| Riesgo | Impacto | Mitigación |
|---|---|---|
| Baja densidad | La app no sirve al Rabbiter | No expandir hasta compuerta local |
| Onboarding artesanal | No escala | Wizard + CSV + plantillas |
| Comercios publicados sin operar | Métricas falsas | Activo = acción medible |
| Canibalización por Exchange | Comercios pierden ventas | Solo capacidad incremental |
| REC sin respaldo | Deuda sin liquidez | Límites, contratos, ledger, vencimientos |
| Complejidad fiscal | Riesgo legal | Asesoría desde el piloto |
| Dependencia de agregadores | Bloqueo técnico/comercial | Integración posterior, no requisito |
| Plus mal diseñado | Churn y subsidio | 3 beneficios, valor real, precio validado |
| Merch sin afinidad | Comunidad artificial | Top Fans por afinidad, no por pago |
| Soporte desbordado | Mala experiencia | Playbooks, SLA, base de conocimiento |
| Datos dispersos | Decisiones ciegas | CRM + eventos + tableros |
| Distracción de producto | Nada termina | Prioridades maestras y compuertas |

---

## 12. Decisiones

### 12.1 Aprobadas

1. Estrategia de tres niveles: Presence → Commerce → Operations.
2. No exigir migración ni abandono de agregadores/POS.
3. Densidad local antes de cobertura.
4. Bucerías como primer mercado.
5. Exchange con REC separado de fiat y Bunz.
6. Plus no degrada la versión gratuita.
7. Top Fans por afinidad, no por pago.
8. No prometer integración de agregadores hasta tenerla.
9. Medir activación, no registros.
10. Admin móvil `/m` abierto a dueños, gerentes y admins de negocios aprobados.

### 12.2 Pendientes de decisión

1. Precio de Plus y catálogo mínimo definitivo.
2. Límites, vencimientos y gobernanza de REC.
3. Primer proveedor/agregador para el adaptador externo.
4. Metas definitivas de Bucerías y presupuesto comercial.
5. Contratación de responsables territoriales.
6. Tratamiento fiscal de Exchange.
7. Planes/paquetes y gating.
8. Alcance de Merch Intelligence en 2027.
9. Si Presence será gratuita para siempre o solo en lanzamiento.
10. Política de datos y consentimiento para Smart/Plus.

### 12.3 No hacer (guardrails)

- No construir el marketplace completo de Exchange antes de cerrar intercambios reales a mano.
- No lanzar Plus con diez beneficios; empezar con tres.
- No abrir una localidad sin responsable, densidad y campaña propia.
- No pagar recompensas por registros vacíos.
- No usar REC como moneda, depósito o equivalente de Bunz.
- No prometer sincronización con Uber, DiDi o Rappi hasta que exista integración autorizada.
- No vender POS/Operations en la primera visita.
- No comprar estatus de Top Fan con la membresía.
- No mezclar fiat, Bunz y REC en un mismo ledger o reporte.
- No declarar “activo” a un comercio sin una acción comercial medible.
- No crear un segundo sistema de comercios, wallet o ledger.
- No mostrar ahorros potenciales de Plus como si fueran dinero ya ahorrado.

---

## 13. Next 30 / 60 / 90 días

### 13.1 Próximos 30 días (diciembre 2026)

| Semana | Entregable | Responsable |
|---|---|---|
| 1 | Cerrar bloqueadores de producto y QA de `/m` con 626 | Producto |
| 2 | Especificar onboarding asistido + CSV + plantillas | Producto |
| 3 | Merchant Acquisition CRM: pipeline y campos | Producto + Growth |
| 4 | Pipeline Bucerías: 40–60 prospectos | Growth |
| 4 | Material comercial, QR y guiones por vertical | Growth |
| 4 | Validar 3–5 aliados Exchange con inventario real | Founder |

### 13.2 Próximos 60 días (enero 2027)

- Lanzamiento Bucerías: 20–30 comercios prospectados.
- Primeros 10 publicados.
- Primeras operaciones y canjes.
- Primer informe semanal de embudo.
- Primer caso de éxito local.
- Exchange: primera campaña con un aliado.

### 13.3 Próximos 90 días (febrero 2027)

- 40–60 comercios acumulados.
- 25–35 activos.
- Primer adaptador externo en evaluación.
- Plus: catálogo piloto y precio validado.
- Exchange: ledger manual y primeras redenciones.
- Revisión de compuerta Q1.

### 13.4 Equipo mínimo sugerido (roles, no personas)

| Rol | Responsabilidad |
|---|---|
| Founder / dirección | Decisiones, aliados Exchange, compuertas |
| Producto + tecnología | Onboarding, CRM, Exchange, Plus |
| Growth lead | Bucerías, pipeline, campañas, CAC |
| Operación / soporte | Activación, SLA, casos de éxito |
| Finanzas / legal | REC, contratos, impuestos, precios |
| Diseño / contenido | Materiales, QR, campañas, verticales |

No se abre una localidad nueva sin un responsable territorial claramente asignado.

---

## 14. Preguntas abiertas

1. ¿Presence será gratuita o tendrá costo de activación?
2. ¿Commerce cobra comisión, suscripción o ambas?
3. ¿Operations se vende por sucursal, por terminal o por usuarios?
4. ¿Quién es el responsable territorial de Bucerías?
5. ¿Cuál es el presupuesto de adquisición del primer trimestre?
6. ¿Qué aliado de Exchange entra primero y con qué inventario?
7. ¿Cómo se valora una noche de hotel o un spot de radio sin inflar?
8. ¿Qué pasa si un aliado no cumple el inventario comprometido?
9. ¿Plus se lanza antes o después de la primera campaña Exchange?
10. ¿Merch Intelligence se activa en 2027 o queda como línea de 2028?
11. ¿Qué datos de usuario puede usar Smart y con qué consentimiento?
12. ¿Qué umbral de actividad define “comercio activo” para la meta oficial?

---

## Apéndice A · Matriz de extracción de fuentes

| Fuente | Secciones absorbidas |
|---|---|
| Local Growth Network | Tesis, tres niveles, cinco canales, onboarding, journey 60 días, pedidos, expansión, roadmap mensual, KPIs, prioridades, Bucerías |
| Rabbitty Exchange | Concepto, REC, tres economías, oferta/demanda, matching multilateral, módulos, etapas, métricas, riesgos |
| Rabbitty Merch / Plus | Posicionamiento, cinco beneficios, Free vs Plus, economía, lanzamiento, relación con Merch Intelligence |
| Documento actual del repo | Admin móvil, QR/pairing, updates, membresías, estado real y límites |

## Apéndice B · Glosario

- **Presence:** nivel 1, ficha y catálogo.
- **Commerce:** nivel 2, pedidos y operaciones Rabbitty.
- **Operations:** nivel 3, Admin/POS como herramienta diaria.
- **Rabbiter:** usuario consumidor de la red.
- **Bunz:** recompensa interna.
- **REC:** crédito interno de Exchange.
- **Capacity:** inventario disponible no vendido.
- **Incremental:** capacidad que no desplaza ventas existentes.
- **Active Merchant:** comercio con acción comercial medible.
- **CAC:** costo de adquisición de cliente/comercio.
- **Value Moment:** uso real de un beneficio Plus que el usuario percibe como valioso.

## Apéndice C · Checklist de lanzamiento Bucerías

- [ ] 40–60 prospectos en CRM.
- [ ] 20–30 comercios contactados.
- [ ] 10–15 con onboarding iniciado.
- [ ] 10 publicados con QR.
- [ ] 5 con primera operación.
- [ ] Material comercial por vertical.
- [ ] Responsable territorial definido.
- [ ] Campaña local con atribución.
- [ ] Aliado Exchange con inventario comprometido.
- [ ] Tablero semanal de embudo.
- [ ] Soporte y SLA definidos.
- [ ] Caso de éxito documentado.

## Apéndice D · Definiciones operativas

- **Publicado:** ficha visible, datos completos y QR activo.
- **Activado:** primera operación válida (pedido, canje, reserva o venta).
- **Recurrente:** actividad en al menos dos meses distintos.
- **Operando:** usa Admin/POS/CRM al menos semanalmente.
- **Cobertura:** comercios activos por zona, no comercios registrados.
- **Ahorro Plus:** suma de beneficios efectivamente redimidos, no potenciales.
- **REC emitido:** obligación registrada, no ingreso.
- **REC redimido:** capacidad consumida con evidencia.

---

**Fin del documento maestro.**
