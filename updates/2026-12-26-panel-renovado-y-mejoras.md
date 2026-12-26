---
slug: 2026-12-26-panel-renovado-y-mejoras
title: Panel de negocios renovado y mejor operación en Rabbitty
date: 2026-12-26
category: IMPROVEMENT
audience: GENERAL
tags: [admin, panel, visual, reservas, pagos, reportes, lealtad, impresos]
summary: Nuevo diseño del admin web/iPad, reservaciones reales con CRUD, rieles de cobro con desglose exacto, reportes unificados, lealtad y membresías más claras, portal de negocios v2 e impresos restaurados.
---

## Lo nuevo en el panel de negocios

Renovamos el panel de administración (web y iPad) para que operar sea más claro y rápido:

- **Navegación reorganizada** por Operación, Equipo, Dinero & Contabilidad, Carta & Productos, Lealtad & Membresías y Configuración, con búsqueda ⌘K, accesos rápidos y tooltips en el header.
- **Resumen operativo** más limpio: KPIs con más aire, nueva sección **Dinero & Contabilidad** (ventas de hoy/mes, IVA, gastos operativos y balance) y accesos directos a lo que más se usa.
- **Reservaciones reales**: se eliminaron los datos demo. Ahora puedes **crear, confirmar, completar y cancelar** reservas desde el admin, con vista de lista y calendario adaptativo; el admin móvil (`/m`) sigue confirmando y cancelando.
- **Rieles de cobro**: desglose exacto de un cobro con tarjeta — retención Rabbitty (uso del riel 1 % + comisión de marketplace si está activa), tarifa del procesador Stripe (3.6 % + $3 + IVA) y neto estimado para tu negocio.
- **Reportes**: Inteligencia Financiera y Cuadre & Auditoría ahora comparten pestañas en una sola sección, sin duplicar pantallas. **Analíticas Pro** activas para todos los negocios.
- **Lealtad y Membresías**: mismo lenguaje visual; planes en tarjetas, KPIs de miembros/MRR/retención/churn, analíticas avanzadas colapsables y estado de carga claro. Las “reglas del simulador” quedaron etiquetadas como simulación y ya no se presentan como datos reales.
- **Configuración**: pestañas Negocio / Módulos y legal / Pagos / Seguridad sin menús, tarjetas ni enlaces duplicados.
- **Carta & Productos**: pestañas internas para Menú, Recetas, Inventario, Compras, Proveedores, Tienda, Precios y Menú TV; filtros de categorías con iconos visibles.
- **Más accesos**: Facturas emitidas (`/invoices`), Lista de espera (`/waitlist`), Reloj checador, Reglas de comportamiento y Novedades, también desde la búsqueda ⌘K.
- **Menú Digital TV**: la vista previa ya carga integrada en el panel.
- **Kiosko QR**: se corrigió la detección de pagos para avanzar correctamente a éxito o cancelación.
- **Panel God Admin**: reparados tenants, lifecycle, economía, escalado, insights y métricas de ecosistema para el equipo Rabbitty.
- **Impresos**: PDFs restaurados y acceso renovado con clave de administrador o código temporal de 24 h.

## Portal de negocios y app

- **Portal `/business` v2**: dashboard, ofertas, pedidos, clientes, campañas, libro contable, reportes, configuración con datos/horario/PIN/Rabbitty Pay y acceso “Panel avanzado (Admin)”.
- **Admin móvil (`/m`)**: pedidos y cola de cocina, catálogo, inventario, reservas, reportes, clientes, equipo y membresías desde el teléfono.
- **Bunzy actualizado**: 64 bloques de conocimiento con guías de academia, soporte y directorio de módulos.
- **Ajustes visuales**: tipografía y espaciados, scrollbar original, mejor comportamiento en iPad, estados de carga y textos consistentes.

## Seguridad y continuidad

- Se rotó el acceso a materiales impresos/GTM: ya no se usa una clave embebida en la página; la validación es en servidor.
- No cambia el cobro ni la operación del POS; los datos de tu negocio siguen en el servidor.
- ¿Tienes dudas o algo no se ve bien? Escríbenos desde **Ayuda → Soporte** o desde Bunzy.
