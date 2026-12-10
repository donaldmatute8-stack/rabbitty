# Estrategia de nichos: LITE, agenda y admin modular

> Decisión base: **un solo backend y un solo portal**, con módulos activados por
> `participationModel` + `capabilities` + `niches.capabilities`. No se construyen
> admins separados por giro.

## 1. Dos ejes, no dos productos

| Eje | Valores | Qué cambia |
|---|---|---|
| Modelo | `POS` / `LITE` | Caja, mesas, KDS y comisión por pedido vs. perfil, Bunz y canjes |
| Capacidades | `points`, `bunzPay`, `rabbityPay`, `offers`, `canjes`, `orders`, `services`, `memberships`, `reservations` | Qué módulos ve el afiliado |

Un negocio puede empezar LITE y **escalar** a POS o agenda sin migrar de sistema:
se cambian modelo y capacidades. Lo que no usa, no aparece.

## 2. Clasificación de nichos

### A. LITE puro (sin caja ni agenda)

- Tiendas de ropa/accesorios: catálogo, ofertas y puntos; sin inventario.
- Tacos/antojitos y cafeterías **sin caja**: pedidos en línea, Bunny/tarjeta,
  contabilidad.
- Servicios sin cita (lavandería, cerrajería): perfil, puntos y canjes.

Con lo que ya hay: perfil, feed, ofertas, canjes, cobro LITE con tarjeta,
contabilidad y pedidos. **No requiere código nuevo**, solo activar capacidades y
plantillas.

### B. LITE + agenda (citas)

- Barberías, salones, estética, spa, tatuajes.
- Consultorios y contadores (cita + documentos después).

Con lo que ya hay: `services`, `appointments`, agenda, reserva pública, seña y
recordatorios. Falta activar el nicho y pulir plantillas.

### C. POS (operación de local)

- Restaurantes, cafeterías y bares con caja, mesas y KDS.
- Food trucks con caja.

Ya existe y es el caso de 626. No se toca.

### D. POS + agenda

- Clínicas con caja, spas con caja. Se activan ambos módulos; no hay producto
  aparte.

### E. POS + inventario

- Tiendas con stock real. `inventory` ya existe por nicho.

## 3. Orden de ataque (de lo más simple a lo más difícil)

| Orden | Nicho | Qué falta | Riesgo |
|---|---|---|---|
| 1 | **Barbería / salón LITE + agenda** | Activar `services`, plantilla de servicios, copy | Bajo: módulo nuevo ya probado |
| 2 | **Tienda de ropa LITE** | Activar `offers` y `points`, plantilla de catálogo | Bajo: sin código nuevo |
| 3 | **Tacos/comida sin POS** | Pedidos LITE + cobro tarjeta/Bunz + contabilidad | Medio: operación sin caja |
| 4 | **Contadores / consultorios** | Agenda + documentos (nuevo) | Medio |
| 5 | **Spa/clínica con POS** | Activar POS + agenda | Medio |
| 6 | **Restaurante con POS** | Ya operativo | — |

## 4. Qué se necesita por nicho (checklist)

1. Entrada en `niches` con `capabilities` correctas.
2. `participationModel` por defecto (LITE/POS) al aprobar.
3. Plantilla de onboarding: datos, servicios u ofertas iniciales.
4. Copy y ejemplos en el portal (estados vacíos).
5. Capacidades activas y módulos visibles.
6. Prueba en vivo: alta, primer movimiento, contabilidad.

## 5. Nichos que se quedan LITE siempre

- Tiendas pequeñas sin caja.
- Tacos/antojitos de mostrador sin POS.
- Servicios sin agenda.
- Afiliados que solo quieren puntos/ofertas.

No es una limitación técnica: es su operación. Si crecen, se cambia el modelo sin
salir de Rabbitty.

## 6. Lo que NO se hará

- Un admin distinto por giro.
- Duplicar puntos con sellos.
- Construir POS para quien no tiene caja.
- Activar módulos que el negocio no usa: la fricción mata la adopción.

## 7. Siguiente paso recomendado

1. Activar el nicho **barbería/salón** con `services` y probarlo con un negocio
   real pequeño (Bucerías).
2. Activar **tienda de ropa LITE** (sin código).
3. Con dos nichos funcionando, decidir el tercero (tacos) con datos.
