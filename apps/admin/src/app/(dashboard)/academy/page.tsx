"use client";

import { useState } from "react";
import Link from "next/link";
import { Card } from "@rabbitty/ui";
import { BookOpen, ChevronRight, Building2, DollarSign, Monitor, Store, Award, Megaphone, Cake, QrCode, Gift, Store as StoreIcon, Salad, Truck, Receipt as ReceiptIcon, Clock, Users, Sparkles, Activity, Compass, Headphones, Flame, Ticket, Coins, KeyRound, Search, MessageCircle, ExternalLink, Link2 } from "lucide-react";

type GuideRole = "all" | "admin" | "pos" | "marketing" | "phygital";

interface Guide {
  id: string;
  icon: any;
  label: string;
  desc: string;
  role: GuideRole;
  content: string;
  route?: string;
  keywords?: string[];
}

const guides: Guide[] = [
  {
    id: "memberships-wishlist",
    icon: Gift,
    label: "Membresías, lista de deseos y avisos",
    desc: "Crea planes que se venden solos, regalos entre clientes y avisos que sí convierten",
    role: "all",
    content: `## Membresías, lista de deseos y avisos inteligentes

### 1) Membresías (tu ingreso recurrente)

1. **Admin → Memberships → Crear plan**: nombre, precio, periodicidad y beneficios
   (consumo incluido, descuento %, crédito o acceso).
2. **Publicar**: al publicar la versión el plan aparece en **Descubrir** de la app.
   Si no quieres que se vea, apaga *Visible en el marketplace*.
3. **Venta en caja**: en el POS elige el plan, cobra y la membresía queda activa al
   instante (el cliente la ve en su Pass).
4. **Canje**: el cliente muestra su pase; el POS lo escanea y **aplica los beneficios
   automáticamente**. El consumo es atómico: no se puede canjear dos veces.
5. **Ticket**: si la membresía cubre todo, **no imprime Bunz ni QR** (no hay compra que
   recompensar). Si hay productos pagados además de la membresía, imprime el desglose
   de pago y el QR de recompensa solo si no hubo crédito automático.

**Métricas que debes mirar** (Admin → Memberships): miembros activos, MRR, churn 30d,
retención 30d, renovaciones, canjes por socio y distribución Bronce/Plata/Oro.

### 2) Bono de lealtad (crece con la antigüedad)

- **Plata** (2-4 renovaciones): +10 % de Bunz sobre el cashback de esa compra.
- **Oro** (5+): +20 %.
- Se paga de un **pozo mensual** equivalente al 10 % del neto de esa membresía; si el
  pozo se agota, no hay bono hasta el siguiente mes. **Nunca se emite Bunz sin respaldo.**
- Cortesías y promociones **no** generan bono. El ticket imprime "Incluye +X Bunz por lealtad".

### 3) Lista de deseos y regalos (nuevo canal de venta)

- El cliente guarda deseos desde el **corazón de cada producto** o uno libre con monto.
- Comparte su lista con **un grupo** (madriguera). Los miembros ven sus deseos.
- **Me apunto**: alguien se compromete a regalarlo; al dueño le llega el aviso.
- **Regalar pagando**: se cobra con Stripe (comisión 8 %) y el destinatario recibe un
  **código**; se canjea en el POS con **Canjear vale**. Vence a los 60 días.
- Caducidad de deseos: 90 días (se renueva al actualizar la lista).

### 4) Avisos que sí convierten

- **"Ya te alcanza"**: cuando el saldo del cliente cubre su favorito, y está en su
  horario habitual o cerca. Máximo 1 por negocio cada 3 días, 3 por semana.
- **"Hace 21 días que no vienes"**, **cumpleaños**, **promo sobre su favorito**.
- El cliente debe **activar** el aviso en Ajustes → Notificaciones (opt-in explícito).
- Respeta silencio 21:00–09:00 y no manda nada si la app está abierta (sale in-app).

### 5) Lo que NO debes hacer

- No prometas Bunz "por venir": solo se emiten por consumo pagado o bono con pozo.
- No compartas listas de deseos de clientes: son privadas; tú solo ves el vale al canjear.
- No cambies precios de un plan activo: crea una nueva versión (los miembros conservan
  sus condiciones).
`,
  },

  {
    id: "comandero",
    icon: Monitor,
    label: "Comandero digital y reloj checador",
    desc: "Toma pedidos desde el celular o tablet, sin comprar hardware nuevo",
    role: "pos",
    content: `## Comandero digital

El comandero convierte **cualquier celular o tablet** en una terminal para tomar pedidos. No necesitas comprar equipos dedicados: el mesero usa su propio teléfono.

### Cómo se enciende (una sola vez)

1. **Ajustes → Terminales**: crea una terminal con tipo **COMANDERO** y asígnale estación (Barra, Cocina…).
2. **Ajustes → Reloj checador**: deja esa pantalla abierta en la caja o en una tablet de la entrada. Muestra un QR que rota cada minuto.
3. En el celular del mesero abre **/comandero**, escanea el QR y captura su PIN.

### Cómo se usa

- **Mesas**: toca la mesa (o Para llevar / Mostrador). Si ya tiene cuenta abierta, se reutiliza: nunca se abren dos.
- **Platillos**: toca uno, elige cantidad, **extras** (solo los del menú, con su precio), **alergias** (catálogo + nota libre), **nota para cocina** y **para quién es** (nombre del comensal).
- **Tanda**: todo queda *en captura* hasta que tocas **Enviar**. Ahí sale a la estación que corresponde.
- **Editar**: mientras la cuenta no se cierre puedes seguir agregando y enviando tandas.

### Qué gana el comercio

| Antes | Con comandero |
|---|---|
| Comprar handhelds dedicados | El celular del mesero |
| Papel y captura posterior | Pedido directo a cocina/barra |
| Comandas que se pierden | Cola por estación con aviso en vivo |
| Errores de nombre | "Para Luis" impreso en la comanda |
| Alergias verbales | Alergias en rojo en la pantalla de cocina |

### Lo que NO hace

- No cobra: la cuenta se cierra en caja.
- No maneja propina.
- No emite factura.

### El chequeo

Sin checar no hay comandero. El QR prueba que el dispositivo está en la sucursal; el PIN prueba quién es. Al cerrar sesión se registra la salida y el admin puede ver el historial y cerrar turnos huérfanos.

### Sin señal

El comandero abre aunque no haya red (queda en caché) y lo que captures se guarda en el propio dispositivo. Al volver el Wi-Fi se reenvía solo: verás "N en cola" en la cabecera.

### Bloquear el equipo (opcional)

- **iPhone/iPad**: Ajustes → Accesibilidad → Acceso Guiado (triple clic para fijar la app).
- **Android**: Ajustes → Seguridad → Fijación de pantalla.
- **Con MDM**: modo quiosco, solo la app y solo Wi-Fi.

Con eso el mesero no puede salirse a otras apps ni recibir notificaciones que lo distraigan.`,
  },
  {
    id: "poa",
    icon: Activity,
    label: "Proof of Atmosphere (PoA)",
    desc: "Mide el retorno empírico de tus intervenciones acústicas y ambientales",
    role: "phygital",
    content: `## Proof of Atmosphere (PoA)\n\nEl sistema PoA transforma la atmósfera de tu local en un activo cuantitativo con métricas de negocio comprobables.\n\n### ¿Cómo funciona?\n1. **Diagnóstico Agregado**: Tus clientes expresan voluntariamente su necesidad emocional (Calma, Enfoque, Energía, Celebración) de forma anónima.\n2. **Recetas Ambientales**: Tu equipo activa ajustes sugeridos de iluminación, volumen musical, servicio y maridaje de menú.\n3. **Correlación de Retorno**: El sistema mide empíricamente el tiempo de permanencia, ticket promedio y recompra a 7 y 30 días durante los períodos de receta activa.\n\n### Privacidad Estricta:\n- Mínimo de 10 respuestas agregadas requeridas antes de desplegar métricas para proteger al 100% la privacidad del cliente.\n\n### Beneficio para el Afiliado:\nDemuestra con datos duros qué ambiente genera mayor utilidad en tu negocio sin gastar en agencias de neuromarketing.`,
  },
  {
    id: "vibe-passport",
    icon: Compass,
    label: "Rabbitty Vibe Passport",
    desc: "Rutas urbanas colaborativas para atraer nuevos clientes sin gasto en pauta",
    role: "phygital",
    content: `## Rabbitty Vibe Passport\n\nEl pasaporte de vibra urbana es una red de descubrimiento físico entre comercios no competidores.\n\n### Dinámica de Rutas:\n- **Conexión de Estilos**: Tu café de mañana se conecta con un espacio de coworking al mediodía y una coctelería o restaurante de noche.\n- **Sellos Digitales**: El Rabbitter sella su pasaporte al consumir en cada punto afiliado de la ruta.\n- **Recompensas Colectivas**: Los Bunz provienen exclusivamente del consumo real (o de bóvedas prepagadas por los comercios organizadores), garantizando sostenibilidad económica sin inflación.\n\n### Ventaja Comercial:\nRecibe tráfico de calidad de clientes que ya frecuentan otros negocios de tu misma sintonía en la ciudad.`,
  },
  {
    id: "sonic-room",
    icon: Headphones,
    label: "The Collective Sonic Room",
    desc: "Identidad sonora respetuosa con derechos de autor y preferencias colectivas",
    role: "phygital",
    content: `## The Collective Sonic Room\n\nIdentidad sonora inteligente y adaptativa para tu establecimiento.\n\n### Modelo Decoplado Legal:\n- **Cumplimiento Normativo (TOS)**: No utilizamos APIs no autorizadas para reproducción en locales comerciales. Tu negocio gestiona su ambientación con curadurías sonoras recomendadas o servicios de música ambiental con licencia.\n- **Curadurías de Frecuencia**: Sugerencias acústicas de géneros y BPM (Lo-Fi, Neo-Soul, Ambient, Deep House) adaptadas al pulso de la sala.\n- **Deeplinks para Rabbitters**: Los clientes que deseen sumergirse en la vibra con sus propios auriculares reciben enlaces universales (Spotify, Apple Music, YouTube) directamente en su teléfono.\n\n### Objetivo:\nEvitar ambientes ruidosos o fuera de contexto que ahuyenten a clientes de ticket alto.`,
  },
  {
    id: "vibe-graph",
    icon: Store,
    label: "Rabbitty Vibe Graph",
    desc: "Inteligencia de red descentralizada y colaboraciones entre afiliados",
    role: "phygital",
    content: `## Rabbitty Vibe Graph\n\nEl grafo de experiencia colectiva de Rabbitty mapea las correlaciones de estilo de vida de los usuarios.\n\n### Inteligencia Predictiva:\n- **Patrones de Recurrencia**: Descubre si los clientes que visitan tu salón en modo 'Enfoque' tienen un 40% más de probabilidad de regresar fines de semana en modo 'Celebración'.\n- **Alianzas Estratégicas**: Identifica qué otros comercios de tu vecindario comparten tu base demográfica para lanzar promociones cruzadas respaldadas con Bunz.\n- **Ventaja Inalcanzable**: Este tejido de datos de estilo de vida local crea una barrera competitiva imposible de replicar por plataformas de cupones o terminales bancarias tradicionales.`,
  },
  {
    id: "catering",
    icon: Building2,
    label: "Eventos & Catering",
    desc: "Gestión de eventos, menús personalizados y contratos de catering",
    role: "admin",
    content: `## Gestión de Eventos y Catering\n\nLa página de Eventos & Catering permite gestionar eventos especiales con menús personalizados.\n\n### Funcionalidades:\n- **Crear evento**: Define nombre, fecha, número de personas y detalles del menú\n- **Menú personalizado**: Campo menuDetails (JSON) para personalizar el menú por evento\n- **Depósitos**: Tracking de depósitos y montos totales\n- **Estados**: PENDING → CONFIRMED → DEPOSIT_PAID → COMPLETED → CANCELLED\n\n### Ubicación:\nMenú lateral → Eventos`,
  },
  {
    id: "dynamic-pricing",
    icon: DollarSign,
    label: "Precios Dinámicos",
    desc: "Configura reglas de precios inteligentes por hora, día y demanda",
    role: "admin",
    content: `## Precios Dinámicos IA\n\nEl sistema de precios dinámicos permite ajustar automáticamente los precios según reglas configurables.\n\n### Tipos de Reglas:\n- **Porcentaje**: Ajusta el precio un X% arriba o abajo\n- **Monto fijo**: Suma o resta un monto específico\n\n### Configuración:\n- Día de la semana (opcional)\n- Rango de horas\n- Prioridad (las reglas con mayor prioridad se aplican primero)\n- Precios mínimos y máximos como caps de seguridad\n\n### Ubicación:\nMenú lateral → Precios Dinámicos`,
  },
  {
    id: "menu-boards",
    icon: Monitor,
    label: "Menú Digital TV",
    desc: "Configura pantallas digitales con el menú actualizado en tiempo real",
    role: "admin",
    content: `## Menú Digital TV\n\nConvierte cualquier pantalla HDMI en un menú digital actualizado en tiempo real.\n\n### Cómo funciona:\n1. El menú se actualiza automáticamente cuando editas platillos\n2. La pantalla TV se conecta a una URL exclusiva por sucursal\n3. Sin caché — los cambios se reflejan al instante\n\n### URLs:\n- Vista TV: \`/menu-board/[branchId]\`\n- API JSON: \`/api/menu-board/[branchId]\`\n\n### Ubicación:\nMenú lateral → Menú Digital`,
  },
  {
    id: "multi-store",
    icon: Store,
    label: "Dashboard Multi-Sucursal",
    desc: "Gestiona todas tus sucursales desde un solo panel",
    role: "admin",
    content: `## Dashboard Multi-Sucursal\n\nEl dashboard unificado muestra KPIs de todas las sucursales en una sola vista.\n\n### Características:\n- Selector de sucursal en el header del admin\n- KPIs agregados: órdenes totales, ingresos totales, clientes únicos\n- Desglose por sucursal con métricas individuales\n- Contexto global (BranchContext) disponible en todas las páginas\n\n### Cómo usar:\n1. Usa el selector en la esquina superior derecha\n2. Selecciona "Todas las sucursales" para ver datos consolidados\n3. Selecciona una sucursal específica para ver sus datos`,
  },
  {
    id: "rabbit-chair",
    icon: Sparkles,
    label: "Rabbit Chair · La Silla",
    desc: "La experiencia de bar oscuro: cupo secreto, aporte libre y diez minutos",
    role: "admin",
    content: `## Rabbit Chair · La Silla

Una silla, una luz, diez minutos. El cliente no habla: configura y paga desde el teléfono.

### 1) Antes de abrir

- Necesitas **créditos de activación**. Rabbitty los otorga por hito (regalo); no hay cobro por ahora.
- Define: **formato** (una silla, varias a la vez, oleadas o parejas), **cupo**, **aporte mínimo** (desde $50), **duración** (10 min por defecto), **carta** (café, coctelería o ambas) y **bartender** (fijo o sorpresa).
- Si la carta incluye alcohol, el sistema marca la experiencia como **+18**.

### 2) Crear y abrir

1. Marketing → **Rabbit Chair**.
2. Llena la activación y toca **Crear**.
3. Toca **Abrir**. En ese momento la Silla queda en vivo.

### 3) Operar desde el POS

- En el POS toca **La Silla** (barra superior).
- **Apartar lugar**: para un invitado sin cuenta.
- **Sentar** cuando llega a la silla.
- **Servido** arranca el cronómetro de 10 minutos; al terminar, la luz cambia.

### 4) Reglas

- El aporte es **libre** con mínimo de $50 y **solo tarjeta**.
- El pedido de marketplace/app nunca se cobra dos veces: la experiencia es aparte.
- Cerrar la activación la archiva; entra a tu caja como cualquier venta.
- Cancelar un **borrador** devuelve el crédito.

### 5) Avanzado

- **Sortear** fecha con Bunzy o **Lanzar ahora**: el aviso sale por push a los Rabbitters.
- **Lista de espera**: si la silla se llena, el cliente entra a la fila; al liberarse un lugar se le invita por push.
- **Cobro del aporte en caja**: se registra como una orden normal (entra a caja y reportes).
- **App**: el cliente toma su lugar, configura la bebida sin hablar, **paga con tarjeta** (si el negocio tiene Stripe conectado) y recibe un **pase con QR**. Si no hay Stripe, el aporte se cobra en caja.

> Guía relacionada: **Terminales, cajas y asignaciones** (para dejar el POS listo).`,
  },
  {
    id: "empleados-roles",
    icon: Users,
    label: "Empleados, roles y terminales",
    desc: "Cómo dar de alta a tu equipo, qué puede hacer cada rol y cómo se abre la caja",
    role: "admin",
    content: `## Empleados, roles y terminales

Son dos mitades distintas: la **ficha** dice quién es la persona y la **terminal** dice en qué dispositivo trabaja.

### 1) Roles y permisos

- **Propietario, Admin y Gerente**: pedidos, cobrar, caja, descuentos, reembolsos, configuración y reportes.
- **Cajero**: cobra, maneja caja y redime Bunz. NO reembolsa, NO regala cortesías, NO configura.
- **Mesero**: toma pedidos y cobra. NO abre/cierra caja ni reembolsa.
- **Cocina**: solo usa KDS.
- El rol **nunca** amplía la sucursal: un cajero sigue atado a la suya.
- Solo el dueño o un Admin pueden crear o editar administradores.

### 2) Dar de alta a un empleado

- Entra a **Personal & Roles → Agregar Empleado**.
- Captura nombre, correo, rol y un **PIN de 4 dígitos**.
- El **correo** es único por sucursal y el **PIN** también: no se comparten.
- El PIN se guarda cifrado; si se olvida, se asigna uno nuevo desde el lápiz.
- Si la tarjeta dice **Sin PIN**, ese empleado no puede abrir turno en el POS.

### 3) Dar de baja (no se borra)

- Lápiz → desmarca **Empleado activo**, o basura → **Dar de baja**.
- Deja de entrar, su PIN deja de servir y desaparece del POS.
- Se **conserva** su historial de ventas, propinas y turnos. Es reversible.
- El sistema **nunca** deja la sucursal sin un Admin/Gerente activo.

### 4) Abrir turno y caja

- El empleado abre turno **con su PIN** en el POS.
- Todo se atribuye a esa persona: ventas, propinas, descuentos, anulaciones.
- Anular, reembolsar o autorizar pide **PIN de Admin/Gerente**, no el del cajero.
- Un turno por terminal; al abrir uno nuevo se cierran los huérfanos de esa terminal.

### 5) Dónde seguir

- **Ajustes → Terminales**: vincular dispositivos, tipo, caja/gaveta y estación.
- Guía relacionada: **Terminales, cajas y asignaciones**.`,
  },
  {
    id: "terminales-cajas",
    icon: Monitor,
    label: "Terminales, cajas y asignaciones",
    desc: "Vincular el iPad o la Mac, asignar gaveta y estación, y revocar sin perder historial",
    role: "pos",
    content: `## Terminales, cajas y asignaciones

**Nada se asigna solo.** Cada dispositivo se autoriza una vez y luego se configura en su tarjeta.

### 1) Vincular la terminal

- En el dispositivo abre **/pos/link** e inicia sesión con la cuenta del negocio.
- Ponle un nombre reconocible: **Caja 1**, **Caja Mac**, **iPad Barra**.
- Entra a **/pos**: ese dispositivo ya está autorizado.
- Si el dispositivo no tiene sesión: **/pos/auth** genera un **código de 6 dígitos** que el dueño o admin recibe por push o Telegram.
- También hay **QR de invitación de un solo uso** en Ajustes → Terminal Móvil.

### 2) Asignaciones (Ajustes → Terminales)

- **Tipo**: **Caja** cobra, **Comandero** toma pedidos, **KDS** es pantalla de cocina.
- **Caja / gaveta**: nombre del corte (por defecto **MAIN**). Todas las terminales con el mismo nombre comparten corte de caja.
- **Estación fija**: a qué estación de preparación manda los pedidos.
- **Empleado**: NO se asigna aquí. Se elige al **abrir turno con su PIN**.

Regla: **el dispositivo se asigna a la caja; la persona se asigna al turno.**

### 3) Control y revocación

- **Cerrar turno**: si el empleado se fue sin cerrarlo.
- **Revocar**: el dispositivo deja de abrir sesión nueva, pero **no borra ventas ni historial**.
- El reporte **Ajustes → Terminales** muestra terminales usables, staff con PIN y turnos abiertos.

### 4) Impresión

- En **iPad** solo la **app nativa Rabbitty POS** imprime por Bluetooth.
- Safari, Edge o la PWA en iPadOS **no** exponen Web Bluetooth.
- El ticket imprime el **QR de recompensa** cuando el cliente no está vinculado, y los **Bunz acreditados** cuando sí lo está.`,
  },
  {
    id: "accesos-admin",
    icon: KeyRound,
    label: "Accesos del panel (sin contraseñas)",
    desc: "Quién entra, cómo se entra y cómo se retira un acceso sin romper la operación",
    role: "admin",
    content: `## Accesos del panel

El panel **no usa contraseña**.

### 1) Cómo se entra

- Abre **admin.rabbitty.me/login** y escribe tu correo.
- Recibe un **enlace o código de un solo uso** (caduca en minutos).
- También se puede entrar con **Telegram**; la passkey (Face ID / Touch ID) es opcional y depende del dispositivo.
- Un correo **sin cuenta** no recibe el enlace: primero se crea la cuenta y la ficha de staff.

### 2) Qué necesita un administrador

- Cuenta con ese correo.
- **Ficha de staff activa** en la sucursal, con rol Admin y PIN de 4 dígitos.
- Sucursal de producción activa.

### 3) Retirar un acceso

- Personal & Roles → lápiz → desmarca **Empleado activo**.
- Deja de entrar, su PIN deja de servir y desaparece del POS.
- Se conserva su historial y se puede reactivar cuando vuelva.
- Nunca borres filas de staff a mano: se pierde el historial.`,
  },
  {
    id: "pos-basics",
    icon: StoreIcon,
    label: "POS Básico",
    desc: "Guía rápida del punto de venta: mesas, órdenes y cobro",
    role: "pos",
    content: `## POS Básico\n\nEl punto de venta es el corazón operativo de Rabbitty.\n\n### Funciones principales:\n- **Seleccionar mesa**: Toca una mesa en el mapa para iniciar orden\n- **Agregar platillos**: Navega por categorías y selecciona productos\n- **Modificadores**: Tamaños, ingredientes extras, instrucciones especiales\n- **Cobrar**: Efectivo, tarjeta o Bunz\n\n### Atajos:\n- Barra espaciadora para buscar platillos\n- Click derecho en mesa para ver detalle\n- Doble click en producto para agregar rápido`,
  },
  {
    id: "inventory",
    icon: Salad,
    label: "Inventario y Recetas",
    desc: "Gestiona ingredientes, recetas y calcula costos reales",
    role: "admin",
    content: `## Inventario y Recetas\n\nControla tu inventario y calcula el costo real de cada platillo.\n\n### Gestión de Inventario:\n- Crea ingredientes con unidad de medida y precio unitario\n- Recibe alertas de stock bajo automáticamente\n- Historial de movimientos (entradas/salidas)\n\n### Recetas:\n- Vincula ingredientes a platillos con cantidad requerida\n- Costeo automático: el sistema calcula el margen de ganancia\n- Actualización de costos al recibir compras`,
  },
  {
    id: "suppliers",
    icon: Truck,
    label: "Proveedores y Compras",
    desc: "Gestiona proveedores y crea órdenes de compra",
    role: "admin",
    content: `## Proveedores y Compras\n\nAdministra tus proveedores y automatiza las órdenes de compra.\n\n### Proveedores:\n- Registra nombre, contacto, teléfono y email\n- Historial de órdenes por proveedor\n\n### Órdenes de Compra:\n- Crea órdenes seleccionando ítems del inventario\n- Al recibir, el inventario se actualiza automáticamente\n- Estados: PENDING → ORDERED → RECEIVED`,
  },
  {
    id: "expenses",
    icon: ReceiptIcon,
    label: "Gastos y P&L",
    desc: "Registra gastos y visualiza el estado de resultados",
    role: "admin",
    content: `## Gastos y Rentabilidad\n\nLleva el control financiero de tu negocio.\n\n### Gestión de Gastos:\n- Categorías: renta, nómina, insumos, servicios, marketing\n- Registro con descripción, monto, fecha y comprobante\n\n### P&L (Estado de Resultados):\n- Ingresos totales del período\n- Gastos por categoría\n- Utilidad neta y margen de ganancia\n- Filtro por rango de fechas`,
  },
  {
    id: "staff-shifts",
    icon: Clock,
    label: "Control de Turnos",
    desc: "Registra entrada/salida del personal",
    role: "pos",
    content: `## Control de Turnos\n\nReloj checador digital integrado al POS.\n\n### Cómo funciona:\n1. El staff hace clock-in al iniciar su turno\n2. Clock-out automático al cerrar\n3. Vista de turnos activos en tiempo real\n\n### Reportes:\n- Horas trabajadas por empleado\n- Historial de turnos con filtro por fecha`,
  },
  {
    id: "qr-payments",
    icon: QrCode,
    label: "Pagos QR",
    desc: "Configura el pago en mesa, split de cuenta y propinas digitales",
    role: "pos",
    content: `## Pagos QR\n\nPermite a los clientes pagar desde su mesa escaneando un código QR.\n\n### Opciones de pago:\n- **Pagar todo**: Pago completo con tarjeta o efectivo\n- **Dividir cuenta**: Divide el total entre N personas\n- **Propina**: Agrega propina (10%, 15%, 20% o monto personalizado)\n- **Recibo digital**: El recibo se envía al Telegram del cliente\n\n### Flujo:\n1. Cliente escanea QR de la mesa\n2. Ve el resumen de su cuenta\n3. Elige pagar, dividir o agregar propina\n4. Recibe confirmación y recibo digital`,
  },
  {
    id: "loyalty",
    icon: Award,
    label: "Programa de Lealtad",
    desc: "Configura el sistema de recompensas y niveles para tus clientes",
    role: "marketing",
    content: `## Programa de Lealtad\n\nEl programa de lealtad recompensa a los clientes con Bunz por cada compra.\n\n### KPIs disponibles:\n- Usuarios registrados\n- Bunz ganados totales\n- Bunz gastados totales\n- Hops acumulados (experiencia)\n\n### Niveles:\n- Cada nivel requiere cierta cantidad de Hops\n- Los niveles tienen multiplicadores de Bunz\n- Top 10 usuarios por Hops visible en la página\n\n### Ubicación:\nMenú lateral → Lealtad`,
  },

  {
    id: "capacity-recovery",
    icon: Coins,
    label: "Capacidad y recuperación",
    desc: "Cómo se calcula tu capacidad, qué es la capacidad adelantada y cómo aceptar o rechazar una propuesta",
    role: "admin",
    content: `## Capacidad y recuperación

Tu capacidad es el límite operativo para recibir redenciones de Bunz. **No es dinero, depósito, inversión ni compra de Bunz.**

### 1. Capacidad dinámica, no paquetes fijos
La capacidad se estima con:
\`\`\`
capacidad = ventas mensuales elegibles × % de recompensa × meses de cobertura
\`\`\`
- En el alta ves una **estimación referencial**. No autoriza capacidad ni cobra nada.
- La capacidad real se confirma en una **Oferta Económica Individual** después de revisar tu negocio.
- Puede incluir un **incentivo de incorporación** y **capacidad adelantada recuperable**.

### 2. Qué protege el sistema
- La capacidad **comprometida** con los Rabbitters no se toca.
- La recuperación sale solo de la **capacidad nueva generada** por actividad elegible.
- No hay intereses, comisión ni cambios retroactivos.
- Si rechazas una propuesta, **no se descuenta nada**.

### 3. Propuesta de recuperación
Al cierre de cada ciclo, Rabbitty calcula una tasa según tu progreso y te muestra:
- Base generada del periodo.
- Tasa propuesta y por qué.
- Importe exacto a retener.
- Pendiente antes y después.
- Capacidad disponible antes y después.
- Cobertura antes y después.
- Vigencia de la propuesta.

### 4. Aceptar o rechazar
1. Entra a **Configuración → Recuperación**.
2. Revisa la tarjeta **Propuesta del ciclo**.
3. Toca **Revisar y aceptar**.
4. Lee el importe exacto, las condiciones y escribe tu nombre completo.
5. Marca la casilla y confirma.

Si el motor está en **shadow**, se registra tu conformidad y la evidencia, pero no se mueven saldos. En **dual/enforce** se aplica la retención y se actualiza tu estado de cuenta.

### 5. Dónde verlo
- **Afiliado:** Configuración → Recuperación.
- **GOD:** Centro económico → Capacidad → Recuperación dinámica.
- **Estado de cuenta:** capacidad autorizada, provisionada, disponible, comprometida y pendiente de recuperar.

### 6. Reglas rápidas
- La propuesta vence en 15 días.
- Una propuesta aceptada no se puede volver a aceptar.
- Sandbox no genera propuestas.
- GOD puede auditar, pero no aplicar sin tu aceptación.`,
  },
  {
    id: "memberships",
    icon: Ticket,
    label: "Rabbitty Memberships",
    desc: "Crea, publica y vende membresías con beneficios recurrentes; canjea con el QR dorado",
    role: "marketing",
    content: `## Rabbitty Memberships

Las membresías convierten tus clientes frecuentes en ingreso **recurrente y predecible**: pagan una cuota (mensual, trimestral, semestral o anual) y reciben beneficios que se renuevan solos.

### 1. Crea tu plan (Admin → Membresías → Nuevo plan)
- **Precio y periodicidad**: cuota a cobrar y con qué frecuencia se renueva.
- **Beneficios** (cada uno con su propio ciclo):
  - **Producto incluido**: ej. "1 café al día" (ciclo diario) o "2 postres al mes" (mensual).
  - **Descuento %**: ej. 10% en toda la cuenta (el % se define por regla).
  - **Saldo de crédito**: Bunz/crédito para gastar en tu local.
  - **Acceso a evento** y **Bolsa de consumos** (paquete con cuota).
- **Cupo máximo** (opcional): limita cuántos miembros pueden tener el plan.

### 2. Publica el plan
El plan nace como **borrador**. Al publicarlo, se convierte en la versión vigente. Editar después crea una **versión nueva**: tus miembros actuales conservan sus condiciones — nadie pierde beneficios a mitad de ciclo.

### 3. Vende (3 caminos)
1. **Self-service con Stripe**: el cliente entra al perfil de tu negocio en la app → 🎟️ Membresías → Suscribirse → paga con Stripe Connect (el dinero llega directo a TU cuenta). Requiere tener Stripe conectado en tu POS.
2. **Venta en caja**: Admin → Membresías → Miembros → "Vender plan en caja": busca al cliente por @handle, teléfono o su código numérico y actívala con pago CASH_POS.
3. **Promo**: actívala manualmente como regalo o campaña.

### 4. Canje en caja
- El cliente abre Perfil → Mis Membresías y muestra su **QR dorado** (rota cada 30 segundos por seguridad).
- Con el POS en modo escaneo (modal de Rabbitter), el QR se detecta solo: verás el nombre del miembro y cuántos usos quedan.
- Alternativa manual: Admin → Membresías → Canje en caja (pega el token).
- El sistema es **a prueba de dobles canjes**: cada escaneo consume la cuota del ciclo de forma atómica; los ciclos (diario/semanal/mensual) se reinician solos.

### 5. Canculaciones y control
- **Miembros**: Admin → Membresías → Miembros (plan, estado, vencimiento, forma de pago).
- **Cancelación**: el cliente cancela en su app y conserva beneficios hasta el fin del periodo pagado.
- **Expiración**: al vencer el periodo, la membresía pasa a Expirada automáticamente (cron) y el canje la rechaza.

### Buenas prácticas
- Empieza con un plan simple (1 producto incluido diario + 10% descuento) y cuota al 30-40% del gasto promedio del cliente frecuente.
- Nombra los planes por beneficio claro: "Café Ilimitado", "Mesa VIP", "Comida Semanal".
- Publica antes de compartir: solo los planes publicados son visibles y comprables.`,
  },
  {
    id: "campaigns",
    icon: Megaphone,
    label: "Campañas de Marketing",
    desc: "Crea y envía campañas segmentadas a tus clientes",
    role: "marketing",
    content: `## Campañas de Marketing\n\nCrea campañas de mensajes masivos segmentados por tipo de cliente.\n\n### Segmentos disponibles:\n- **ALL**: Todos los clientes\n- **VIP**: Clientes frecuentes (5+ visitas)\n- **RECURRENT**: Clientes regulares (2-4 visitas)\n- **NEW**: Clientes nuevos (1 visita)\n- **CHURN_RISK**: Clientes en riesgo de abandono\n\n### Cómo crear una campaña:\n1. Haz clic en "Nueva Campaña"\n2. Define nombre, segmento objetivo y mensaje\n3. La campaña se crea como borrador\n4. Haz clic en "Enviar Ahora" para enviarla\n\n### Analytics:\n- Tasas de entrega visibles en cada campaña enviada\n- Seguimiento de entregados vs fallidos`,
  },
  {
    id: "birthdays",
    icon: Cake,
    label: "Cumpleaños",
    desc: "Automatiza recompensas de cumpleaños para tus clientes",
    role: "marketing",
    content: `## Cumpleaños\n\nAutomatiza recompensas para clientes en su cumpleaños.\n\n### Configuración:\n- **Bunz de regalo**: Cantidad de Bunz a regalar (default: 100)\n- **Mensaje personalizado**: Usa variables como {name} y {bonus}\n\n### Vista de próximos cumpleaños:\n- Clientes ordenados por días hasta su cumpleaños\n- Los que cumplen en 7 días o menos se marcan en rosa\n- Los que cumplen en 30 días o menos se marcan en amarillo\n\n### Automatización:\nEl cron \`/api/cron/birthdays\` revisa diariamente quién cumple años y acredita Bunz automáticamente`,
  },
  {
    id: "referrals",
    icon: Gift,
    label: "Programa de Referidos",
    desc: "Gestiona el programa de referidos y analiza su rendimiento",
    role: "marketing",
    content: `## Programa de Referidos\n\nLos clientes pueden invitar a amigos y ganar recompensas.\n\n### KPIs disponibles:\n- Invitadores únicos\n- Invitados registrados\n- Total de referidos\n- Bunz en recompensas\n\n### Historial:\n- Lista completa de referidos\n- Estado: PENDING / COMPLETED / CANCELLED\n- Recompensa en Bunz por cada referido\n\n### Ubicación:\nMenú lateral → Referidos`,
  },
  {
    id: "cash-cut",
    icon: ReceiptIcon,
    label: "Corte de Caja (Cierre de Turno)",
    desc: "Apertura, retiros de gastos operativos (agua/insumos), cuadre de terminal bancaria y Ticket Z",
    role: "pos",
    content: `## Guía Operativa de Turnos y Corte de Caja

Cada venta en efectivo queda ligada a un turno de caja con un cajero responsable. **Sin turno abierto no se puede cobrar en efectivo.**

### 1. Apertura de Caja (Fondo de Cambio)
- En el POS toca **'Caja cerrada · Abrir'**.
- Ingresa tu **PIN de cajero (4 dígitos)** y el monto con el que inicia la gaveta (monedas y billetes para dar cambio).
- Se imprime automáticamente el comprobante de apertura.

### 2. Retiros y Gastos Operativos Menores (Agua, Café, Insumos)
- Si llega un proveedor y necesitas pagar en efectivo (ej. garrafones de agua o café), entra a **Caja / Turno → Retiro**.
- Ingresa el monto exacto, la justificación clara (ej. *"Pago 2 garrafones de agua"*) y tu PIN.
- **Validación automática:** El sistema te muestra el saldo disponible en gaveta y bloquea retiros si no hay suficiente efectivo.
- Este gasto se descuenta automáticamente del efectivo que deberás entregar al final del turno.

### 3. Corte X (Reporte Previo Informativo y Cuadre de Tarjetas)
- **¿Para qué sirve?** Para saber con exactitud cuánto dinero registrado debe haber en gaveta y cotejar que las ventas de tarjeta coincidan al centavo con los vouchers de tu terminal física (Clip, Mercado Pago o Banco) antes de cerrar.
- **Acceso Directo 1-Clic:** Toca el botón **"Corte X"** en el header del POS.
- **Blindaje de Arqueo Ciego:** Las cifras del sistema permanecen ocultas hasta que ingresas tu PIN de 4 dígitos. Una vez capturado, se revelan las ventas y se expide el ticket térmico al instante. **No cierra la caja, no exige retiros y no detiene las ventas**.

### 4. Retiro de Efectivo de Ganancias y Cierre Definitivo (Corte Z)
- **Paso A (Retiro de Ganancias):** Con el Corte X en mano, el cajero realiza el retiro de efectivo en **Caja / Turno → Retiro** para dejar la gaveta lista (en ceros o con el fondo base para el siguiente turno).
- **Paso B (Cierre Z):** Con la caja cuadrada y el retiro efectuado, se ejecuta el **Corte Z** ingresando el efectivo final y los PINs del cajero y gerente. Se imprime el comprobante fiscal Z definitivo para contabilidad.

### 5. Pausar Comandas en Mostrador (En Espera tipo Óptima POS)
- Si un cliente en mostrador no decide qué pedir o va por más cosas, presiona el botón **"Pausar"** en el carrito.
- El sistema le asigna un número de folio (ej. \`ESP-1\`), guarda los platillos intactos sin afectar inventario y libera la pantalla para atender al siguiente comensal.
- Para rescatarla en cualquier momento, pulsa el botón **"En Espera (N)"** en el header superior y presiona *Rescatar*.

### 6. Candado de Persistencia, Modo Kiosco y Anti-Abandono
- **Candado Anti-Pérdida:** Si el iPad se apaga o se refresca la app, los productos del carrito no desaparecen; se restauran en automático vía memoria local.
- **Guardia Anti-Abandono:** Si hay artículos en el carrito, una alerta visual fija en el POS te advierte que hay una operación en curso para pausarla o cobrarla, y el navegador bloquea cierres accidentales.
- **Modo Kiosco POS:** Los empleados con rol de cajero o mesero tienen protegida la salida al Dashboard con PIN de 4 dígitos de Gerente/Admin para evitar accesos indebidos a configuración o reportes.

### 7. ¿Qué pasa si hay descuadre?
- El sistema no bloquea el turno: permite capturar la cantidad real y exige una nota explicativa para auditoría. Nada se borra ni se altera en la bitácora inmutable.

👉 *Puedes consultar o imprimir el manual gráfico completo en: Menú → Manual Operativo & Caja (\`/operations-manual\`)*`,
  },
  {
    id: "financial-reports",
    icon: Activity,
    label: "Reportes de Ventas, Métodos y CSV",
    desc: "Análisis de tendencias de ventas, ticket promedio, IVA desglosado y exportación contable",
    role: "admin",
    content: `## Reportes Financieros y Métricas de Negocio\n\nEl módulo de Reportes consolida la salud comercial y fiscal de tu sucursal o grupo de restaurantes.\n\n### Indicadores Clave (KPIs):\n- **Ventas Netas vs Impuestos**: Visualiza el subtotal, el IVA (16%) y las ventas brutas separadas para contabilidad clara.\n- **Distribución de Métodos de Pago**: Proporción real de cobros en Efectivo, Terminales de Tarjeta bancaria y Recompensas Bunz.\n- **Top Platillos y Horas Pico**: Identifica tus productos estrella por margen de contribución y horas de mayor afluencia.\n- **Exportación Contable en CSV**: Descarga el archivo de auditoría con un solo clic conteniendo ID de orden, fecha, cliente, subtotal, impuestos y el estatus de factura (registro interno: la emisión fiscal depende de tu PAC conectado).`,
  },
  {
    id: "kiosk-guide",
    icon: Monitor,
    label: "Kiosko Autoservicio en iPad / Stand",
    desc: "Configuración de pantalla táctil autónoma para que los comensales ordenen y paguen sin filas",
    role: "pos",
    content: `## Kiosko Autoservicio Rabbitty\n\nConvierte cualquier iPad o pantalla táctil en una terminal de pedidos autónoma para evitar cuellos de botella en mostrador.\n\n### Lo que necesitas (y lo que NO):\n- **SOLO cargas productos y fotos** desde tu Admin (Menú → Platillos). El kiosko lee tu menú automáticamente.\n- **TODO lo demás es automático**: pagos con Rabbitty Pay (el cliente paga desde SU teléfono con Apple Pay/tarjeta/bunz), acreditación de Bunz con identificación por QR, reclamo de ticket, órdenes en tu POS y cocina (KDS).\n- **Cero cajero, cero fricción**: el cliente escanea, ordena, paga y gana Bunz — tú solo ves las órdenes llegar.\n\n### Características del Kiosko:\n- **Pantalla Siempre Activa**: WakeLock API evita que el iPad entre en reposo durante el horario comercial.\n- **Menú Visual**: Categorías claras, fotografías en alta definición, modificadores personalizados.\n- **Pago QR Real**: El cliente escanea el QR del kiosko, paga en su teléfono y el kiosko confirma el pago al instante.\n- **Bunz Automáticos**: Con o sin cuenta — el cliente reclama sus Bunz escaneando el QR de reclamo al terminar.\n- **Ruta de Acceso**: Menú superior de Admin → Kiosko (o directamente en \`/kiosk\`).`,
  },
  {
    id: "kds-kitchen",
    icon: Flame,
    label: "KDS (Pantalla Digital de Cocina / Bar)",
    desc: "Flujo de comandas en tiempo real con alertas térmicas por tiempo de espera",
    role: "pos",
    content: `## KDS - Kitchen Display System\n\nElimina el papel en cocina y agiliza los tiempos de preparación con el display de cocina digital interactivo.\n\n### Estados de Comanda:\n- **PENDING (Pendiente)**: Nueva orden recibida desde el POS, QR de mesa o Kiosko.\n- **IN_PROGRESS (En Preparación)**: El cocinero o barista toca el platillo para avisar al salón que está en marcha.\n- **READY (Listo para Entrega)**: Notifica automáticamente a los meseros que la mesa está servida.\n\n### Alertas Térmicas por Colores:\n- **Verde (<5 min)**: Tiempo óptimo de preparación.\n- **Naranja (5-12 min)**: Tiempo estándar en atención.\n- **Rojo Pulsante (>12 min)**: Alerta visual de retraso crítico para priorizar la mesa.`,
  },
  {
    id: "customers",
    icon: Users,
    label: "Gestión de Clientes",
    desc: "Administra tus clientes, su segmentación e historial",
    role: "marketing",
    content: `## Gestión de Clientes\n\nVisualiza y administra la base de clientes del restaurante.\n\n### Información disponible:\n- Nombre, teléfono, cumpleaños\n- Total de visitas y gasto acumulado\n- Última visita\n- Segmento automático (VIP, RECURRENT, NEW, CHURN_RISK)\n- Consentimiento de marketing`,
  },
    {
      id: "pagos-con-bunz",
      icon: Coins,
      label: "Pagos con Bunz",
      desc: "Configura disponibilidad, límites y catálogo de productos para que tus clientes paguen con Bunz sin QR",
      role: "pos",
      content: `## Pagos con Bunz — acepta Bunz directamente en el pago

Permite a tus clientes pagar su cuenta 100% con Bunz desde su App (botón "Pagar con Bunz" en el recibo), sin escanear QR.

### Cómo se activa (Admin → Ajustes → Bunz):
- **Aceptar Bunz** (checkbox de activación)
- **Disponibilidad**: Siempre / Días y horarios (timezone del negocio)
- **Mínimo y máximo por factura** (0 = sin límite)
- **Límite diario de Bunz recibidos** (0 = sin límite, guard atómico)
- **% máximo de la factura pagable en Bunz** (si es < 100, el resto se cobra fiat en caja)
- **Catálogo de productos** (opcional; vacío = toda la cuenta)

### Para el cliente:
- El recibo de compra tiene un botón "Pagar con Bunz" cuando tiene saldo suficiente.
- NO aparece si está fuera de horario, superó límite, o el saldo es insuficiente.
- El pago es verificado atómicamente por Rabbitty (0 conflictos, 0 doble-pago, 0 cashback fiat sobre consumo 100% Bunz según D-10).
- Al redimir los Bunz, tu stock de disponibilidad se reduce — el producto/servicio comprometido se cumple (cierre del ciclo de emisión).

### Y notificaciones:
El push worker notifica a tu POS al instante cuando la cuenta fue liquidada por cualquier vía (funciona también en tu app móvil del owner).`,
    },
  {
    id: "mapa-admin",
    icon: Compass,
    label: "Mapa del Admin y Portal de Negocio",
    desc: "Dónde está cada cosa: Admin completo, portal /business en el celular, Command Menu (⌘K) y Bunzy",
    role: "all",
    route: "/",
    keywords: ["mapa", "inicio", "portal", "business", "navegacion", "command menu", "ayuda", "admin", "panel"],
    content: `## Mapa del Admin y Portal de Negocio

Rabbitty tiene dos superficies que se complementan:

### 1) Portal de Negocio (/business) — para el día a día desde el celular
- Es la versión sencilla y móvil-first para el dueño: dashboard, ofertas, pedidos, clientes, campañas, libro Bunz, contabilidad, reportes, configuración y más.
- Entra desde la app o en https://app.rabbitty.me/business. En "Más opciones" encuentras el acceso "Panel avanzado (Admin)" cuando necesites configuración profunda.

### 2) Admin completo (este panel) — para operar y configurar a fondo
- **Operación En Vivo:** Dashboard (/), Cocina / KDS (/kitchen), Kiosko (/kiosk), Turnos y Reloj (/staff/shifts), Mapa de Mesas (/table-layout), Reservaciones (/reservations), Reputación (/ratings), Terminales POS (/settings/terminals), Reloj checador (/settings/checkin).
- **Dinero & Contabilidad:** Resumen de dinero (/money), Turnos de Caja (/cash-shifts), Reportes (/reports), Cuadre & Auditoría (/reports/audit), Reembolsos (/refunds), Gastos (/expenses), Conciliaciones (/conciliaciones), Rieles de cobro (/payments), Facturación CFDI (/settings/billing).
- **Carta & Productos:** Platillos & Menú (/menu), Tienda & Envíos (/store), Recetas (/recipes), Inventario (/inventory), Órdenes de compra (/purchases), Proveedores (/suppliers), Precios Dinámicos (/pricing), Menú Digital TV (/menu-boards).
- **Lealtad & Membresías:** Cashback Bunz (/loyalty), Membresías (/memberships), Nichos (/niches), Catering (/catering), Guías & Academy (/academy), Ayuda & Soporte (/?chat=support), Manual Operativo (/operations-manual).
- **Configuración:** Mi restaurante & POS (/restaurants), Mi negocio (/perfil-negocio), Pasarela & Stripe Connect (/settings?tab=payments), Personal & Roles (/staff), Impresoras (/printers), Hardware (/hardware), Sincronización POS (/restaurant-sync), Ajustes & Seguridad (/settings).
- **Marketing Studio** (arriba del menú): campañas, mood, atmósfera, audiencias, referidos, cumpleaños y QR.
- **God Mode** (solo God Admin con 2FA): centro de mando, tenants, economía, ecosistema y soporte.

### Atajos que ahorran tiempo
- **Command Menu:** pulsa ⌘K (Mac) o Ctrl+K (Windows) en cualquier pantalla para buscar módulos, guías y acciones.
- **Bunzy Co-Pilot:** botón "Bunzy" en la barra superior; responde con datos vivos de tu sucursal y te da enlaces a módulos, guías y docs.
- **POS y Kiosko:** botones directos en la barra superior. Cada dispositivo debe estar vinculado como terminal (Ajustes → Terminales).
- **Soporte:** pestaña Soporte del drawer de Bunzy o /?chat=support; también /academy y /operations-manual.`,
  },
  {
    id: "primeros-pasos",
    icon: KeyRound,
    label: "Primeros pasos de un negocio",
    desc: "De cero a la primera venta y el primer corte de caja en 8 pasos, con enlaces directos",
    role: "admin",
    route: "/onboarding",
    keywords: ["primeros pasos", "onboarding", "empezar", "configurar", "alta", "nuevo negocio", "checklist"],
    content: `## Primeros pasos de un negocio

Sigue este orden para dejar el negocio operando sin huecos:

### 1) Perfil y datos del negocio
- **Configuración → Mi negocio** (/perfil-negocio): nombre, "Acerca de", dirección, horario, logo, % de cashback y datos fiscales.
- Completa la **Barra de Preparación (Readiness)** del Dashboard: te marca qué falta.

### 2) Menú y productos
- **Carta & Productos → Platillos & Menú** (/menu): categorías, productos, precios, fotos y modificadores.
- Opcional: Recetas & Costos (/recipes), Inventario (/inventory) y Proveedores (/suppliers).

### 3) Equipo y accesos
- **Configuración → Personal & Roles** (/staff): crea empleados con nombre, correo, rol y PIN de 4 dígitos.
- Roles: Propietario/Admin/Gerente (todo), Cajero (cobra y caja), Mesero (pedidos), Cocina (solo KDS).
- El acceso al panel es sin contraseña (enlace mágico por correo o Telegram). Ver guía "Accesos del panel".

### 4) Terminales y dispositivos
- **Configuración → Terminales** (/settings/terminals): vincula la caja principal (/pos/link), define tipo (Caja/Comandero/KDS), gaveta y estación.
- Imprime desde iPad solo con la app nativa Rabbitty POS (Bluetooth); en Mac/Web usa la impresora configurada en /printers o /hardware.

### 5) Caja y cobros
- **Configuración → Pasarela & Stripe Connect** (/settings?tab=payments): conecta tu cuenta bancaria para cobrar con tarjeta y recibir depósitos directos.
- **Dinero → Turnos de Caja** (/cash-shifts): abre turno con fondo inicial y tu PIN; sin turno abierto no se cobra en efectivo.
- Ver guía "Cobros, Rabbitty Pay y Stripe Connect".

### 6) Lealtad, membresías y marketing
- **Lealtad → Cashback Bunz** (/loyalty): define tu porcentaje de recompensa (mínimo 2%, máximo 50%).
- **Membresías** (/memberships): crea planes y publícalos si quieres venderlos desde la app.
- **Marketing Studio** (/marketing): campañas, audiencias, QR de mesas y automatizaciones.

### 7) Primer cobro y primer corte
- En el POS (/pos): identifica al Rabbitter (QR o teléfono), cobra en efectivo/tarjeta/Bunz y entrega ticket con QR de reclamo.
- Al final del día: Corte X (previo), retiros permitidos y Corte Z con PIN de cajero y supervisor.
- Revisa **Cuadre & Auditoría** (/reports/audit) y **Turnos de Caja** (/cash-shifts).

### 8) Soporte y aprendizaje
- **Guías & Academy** (/academy), **Manual Operativo** (/operations-manual) y **Ayuda & Soporte** (/?chat=support).
- Pregunta a **Bunzy** en la barra superior o usa ⌘K para navegar.`,
  },
  {
    id: "cobros-rabbitty-pay",
    icon: Ticket,
    label: "Cobros, Rabbitty Pay y Stripe Connect",
    desc: "Conecta tu cuenta bancaria, cobra con tarjeta o QR en mesa y entiende tus depósitos",
    role: "pos",
    route: "/settings?tab=payments",
    keywords: ["stripe", "connect", "rabbitty pay", "cobros", "tarjeta", "pagos", "payout", "deposito", "qr", "mesa", "apple pay", "google pay"],
    content: `## Cobros, Rabbitty Pay y Stripe Connect

### Conectar tu cuenta de cobro
1. Ve a **Configuración → Pasarela & Stripe Connect** (/settings?tab=payments) o usa el botón de Bunzy "Conectar Stripe & Pagos en Mesa".
2. Completa el onboarding de Stripe Connect (datos del negocio y cuenta bancaria/CLABE). Lo hace el dueño o un Admin.
3. Cuando la cuenta queda habilitada (chargesEnabled y payoutsEnabled), los cobros con tarjeta se activan y el dinero se deposita directamente en tu cuenta bancaria según el calendario de Stripe.

### Formas de cobrar
- **POS con tarjeta:** en /pos elige el método Tarjeta con la terminal integrada o lectura manual; el cobro queda en la orden y en el corte de caja. En /payments ves los rieles de cobro disponibles.
- **Rabbitty Pay (link/QR):** genera un cobro con tarjeta desde el Portal de Negocio (/business/charge en LITE) o desde el flujo de pago (/pay/...). El cliente paga con Apple Pay/Google Pay/tarjeta desde su teléfono.
- **QR en mesa / Kiosko:** el cliente escanea el QR de la mesa o del kiosko (/kiosk), pide y paga desde su teléfono; la orden llega al POS y a cocina (KDS). En kiosko el pago se hace por Rabbitty Pay si la cuenta está conectada.
- **Efectivo y Bunz:** disponibles en el POS aunque no tengas Stripe conectado. Los pagos con Bunz no generan cashback.

### Qué revisar cada día
- **Turnos de Caja** (/cash-shifts): movimientos y cortes de efectivo.
- **Reportes** (/reports) y **Cuadre & Auditoría** (/reports/audit): ventas por método, IVA, diferencias.
- **Pagos** (/payments): estado de los rieles y cobros con tarjeta.
- Si una cuenta Stripe no está conectada o le falta verificación, los cobros con tarjeta permanecen apagados; Bunzy te lo indica en su contexto y puedes reconectar desde la misma pantalla.

### Comisiones y depósitos
- Rabbitty cobra la comisión de plataforma configurada sobre el cobro (p. ej. 1% en Rabbitty Pay) y Stripe aplica sus tarifas de procesamiento; el resto se deposita a tu cuenta Connect.
- Los reembolsos (/refunds) se gestionan desde el admin y se reflejan en el corte y en la pasarela.
- No prometas depósitos instantáneos: el tiempo depende de Stripe y de la verificación de tu cuenta.`,
  },
  {
    id: "facturacion-cfdi",
    icon: ReceiptIcon,
    label: "Facturación CFDI con tu PAC",
    desc: "Conecta tu propio PAC, timbra desde el POS y entiende qué cubre (y qué no) Rabbitty",
    role: "admin",
    route: "/settings/billing",
    keywords: ["cfdi", "factura", "facturacion", "sat", "pac", "timbrar", "rfc", "fiscal"],
    content: `## Facturación CFDI con tu PAC

### Cómo funciona (estado real)
- Cada negocio conecta **su propia cuenta de PAC** (Proveedor Autorizado de Certificación) en **Configuración → Facturación CFDI** (/settings/billing).
- Tú pagas los timbres directamente a tu proveedor. Rabbitty **no cobra timbres ni timbra con su certificado**.
- Si no has conectado tu PAC, la facturación está **APAGADA**: las solicitudes se rechazan con un mensaje claro y no se generan comprobantes simulados.

### Pasos para activarla
1. Ten a la mano tu RFC, razón social, régimen fiscal, código postal y credenciales de tu PAC (usuario/contraseña o token, según el proveedor).
2. Entra a /settings/billing y captura las credenciales. Se guardan cifradas y no se muestran de nuevo en texto plano.
3. Configura tus datos fiscales en **Mi negocio** (/perfil-negocio → pestaña Sucursal) para que salgan correctos en el comprobante.
4. Haz una factura de prueba desde el POS o desde el flujo de facturación y verifica que el timbre y el XML/PDF se generen.

### Facturas y notas
- Revisa tus comprobantes emitidos y solicitudes en **Facturación CFDI** (/settings/billing) y en **Facturas** (/invoices).
- Si un cliente pide factura después de la compra, puede solicitarse desde el ticket/orden según el flujo del POS; verifica que el PAC esté conectado antes de prometerla.
- Para cancelaciones o ajustes usa el flujo de facturación; no edites datos fiscales de una factura ya timbrada.

### Qué NO hace Rabbitty
- No es tu contador ni tu PAC: no emite asesoría fiscal ni timbra sin tus credenciales.
- No incluye facturación "de regalo": sin PAC configurado no hay cfdi.`,
  },
  {
    id: "conciliaciones-bunz",
    icon: Coins,
    label: "Conciliaciones y libro Bunz",
    desc: "Revisa Bunz otorgados y canjeados, corrige diferencias y entiende tu libro contable",
    role: "admin",
    route: "/conciliaciones",
    keywords: ["conciliacion", "conciliaciones", "ledger", "libro", "bunz", "ajuste", "diferencia", "auditoria", "obligaciones"],
    content: `## Conciliaciones y libro Bunz

### Qué es el libro Bunz (ledger)
- Cada emisión (EARN) y canje (SPEND) de Bunz queda en asientos contables auditables con su referencia de orden.
- En el Portal de Negocio (/business/ledger) y en el admin puedes revisar el libro y detectar huecos o diferencias.
- La capacidad/recompensa máxima está acotada por el tope del sistema (BUNZ_MAX_PCT, 40%): las tasas de recompensa o campañas no pueden superarlo.

### Conciliación de Bunz (cuando algo no cuadra)
1. **Detecta:** una orden cobrada sin Bunz acreditados, o Bunz acreditados de menos.
2. **Revisa en el admin:** **Dinero → Conciliaciones** (/conciliaciones) o el libro del negocio (/business/ledger); localiza la orden y el monto esperado vs acreditado.
3. **Propone el ajuste:** el negocio revisa y decide; queda el registro de quién, cuándo y cuánto.
4. **Autorización Rabbitty:** el equipo autoriza la entrega. Los Bunz se acreditan con la misma llave de la orden original, así que **nunca se duplican**.
5. **Aviso al cliente:** al rabbitter le llega la notificación de Bunz actualizados y el movimiento se refleja en su billetera.

### Buenas prácticas
- No prometas Bunz "por venir" ni los regales fuera del flujo: solo se emiten por consumo pagado, campañas aprobadas o bonos con pozo.
- Registra ajustes por el flujo de conciliación, no por transferencias manuales sin trazabilidad.
- Revisa **Obligaciones** y el **libro** semanalmente; ante dudas abre un ticket en **Soporte** (/?chat=support) con folio de orden y monto.
- Para el detalle de reglas de capacidad y recuperación, consulta la guía "Capacidad y recuperación".`,
  },
  {
    id: "bunzy-copilot",
    icon: Sparkles,
    label: "Bunzy Co-Pilot y ayuda",
    desc: "Pregúntale a Bunzy con datos vivos, recibe enlaces a módulos, guías y docs, y llega a soporte",
    role: "all",
    route: "/?chat=bunzy",
    keywords: ["bunzy", "copilot", "ayuda", "soporte", "guias", "docs", "preguntas", "asistente", "ia"],
    content: `## Bunzy Co-Pilot y ayuda

### Qué es
Bunzy es el Co-Pilot del Admin. Se abre con el botón **Bunzy** de la barra superior y está conectado a datos vivos de tu sucursal: estado de caja, ventas recientes, Stripe Connect, saldo y recompensa Bunz.

### Qué puedes preguntarle
- **Operación:** "¿Cómo está mi caja?", "¿Cuántas ventas llevo hoy?", "¿Cómo cierro el turno?".
- **Dónde está algo:** "¿Dónde doy de alta a un empleado?", "¿Dónde veo el cuadre?", "¿Cómo concilio Bunz?".
- **Guías y docs:** pídele la guía o el enlace y te responde con el módulo (/staff, /reports/audit, /academy?guide=...) o la documentación correspondiente.
- **Campañas:** puede proponer una campaña; **tú revisas y confirmas** antes de aplicarla. Nunca mueve saldos ni cobra por su cuenta.

### Cómo pedirle mejor
1. Menciona el módulo o el problema concreto ("POS no imprime en iPad", "quiero cambiar mi % de cashback").
2. Si es un error o mejora, Bunzy lo registra en tu hilo de **Soporte** (pestaña Soporte del mismo drawer o /?chat=support).
3. Revisa las pestañas del drawer: **Co-Pilot**, **Bunzy** (canal oficial), **Clientes**, **Soporte** y **Avisos**.

### Enlaces útiles
- **Guías interactivas:** /academy (búscalas o abre una directo con /academy?guide=empleados-roles).
- **Manual operativo y caja:** /operations-manual (imprimible).
- **Documentación para clientes:** https://app.rabbitty.me/support/docs y https://app.rabbitty.me/support/faq.
- **Soporte humano:** hilo 1:1 en tu negocio; incluye negocio, sucursal, pantalla y mensaje de error.

### Límites
- Bunzy no es asesor fiscal/contable vinculante y no sustituye el soporte humano.
- No compartas contraseñas, llaves ni datos sensibles en el chat.
- Si Bunzy no sabe algo, abre Soporte; no inventa montos ni fechas.`,
  },
];

const ROLES: { key: GuideRole; label: string }[] = [
  { key: "all", label: "Todas" },
  { key: "phygital", label: "Atmósfera & Vibe" },
  { key: "admin", label: "Administración" },
  { key: "pos", label: "POS / Operación" },
  { key: "marketing", label: "Marketing" },
];

const ROLE_BADGES: Record<string, { label: string; color: string }> = {
  phygital: { label: "Atmósfera & Vibe", color: "text-amber-400 bg-amber-500/10 border-amber-500/20" },
  admin: { label: "Admin", color: "text-blue-400 bg-blue-500/10 border-blue-500/20" },
  pos: { label: "POS", color: "text-emerald-400 bg-emerald-500/10 border-emerald-500/20" },
  marketing: { label: "Marketing", color: "text-purple-400 bg-purple-500/10 border-purple-500/20" },
};

// Módulo real al que lleva cada guía (el botón "Abrir módulo" del lector).
const GUIDE_ROUTES: Record<string, string> = {
  "memberships-wishlist": "/memberships",
  comandero: "/comandero",
  poa: "/marketing/atmosphere",
  "vibe-passport": "/marketing/atmosphere",
  "sonic-room": "/marketing/atmosphere",
  "vibe-graph": "/marketing/atmosphere",
  catering: "/catering",
  "dynamic-pricing": "/pricing",
  "menu-boards": "/menu-boards",
  "multi-store": "/restaurants",
  "rabbit-chair": "/marketing/rabbit-chair",
  "empleados-roles": "/staff",
  "terminales-cajas": "/settings/terminals",
  "accesos-admin": "/settings",
  "pos-basics": "/pos",
  inventory: "/inventory",
  suppliers: "/suppliers",
  expenses: "/expenses",
  "staff-shifts": "/staff/shifts",
  "qr-payments": "/payments",
  loyalty: "/loyalty",
  "capacity-recovery": "/settings/recovery",
  memberships: "/memberships",
  campaigns: "/marketing/campaigns",
  birthdays: "/marketing/automations/birthdays",
  referrals: "/marketing/referrals",
  "cash-cut": "/cash-shifts",
  "financial-reports": "/reports",
  "kiosk-guide": "/kiosk",
  "kds-kitchen": "/kitchen",
  customers: "/marketing/audiences",
  "pagos-con-bunz": "/settings",
};

export default function AcademyPage() {
  const [selected, setSelected] = useState<string | null>(() => {
    if (typeof window !== "undefined") {
      const g = new URLSearchParams(window.location.search).get("guide");
      if (g && guides.some((x) => x.id === g)) return g;
    }
    return null;
  });
  const [roleFilter, setRoleFilter] = useState<GuideRole>(() => {
    // Deep-link: /academy?role=marketing|pos|admin|phygital
    if (typeof window !== "undefined") {
      const q = new URLSearchParams(window.location.search).get("role");
      if (q && ["all", "admin", "pos", "marketing", "phygital"].includes(q)) return q as GuideRole;
    }
    return "all";
  });
  const [query, setQuery] = useState<string>(() => {
    if (typeof window !== "undefined") {
      return new URLSearchParams(window.location.search).get("q") ?? "";
    }
    return "";
  });
  const [copied, setCopied] = useState(false);

  const filtered = guides.filter((g) => {
    const roleOk = roleFilter === "all" || g.role === roleFilter;
    const q = query.trim().toLowerCase();
    if (!q) return roleOk;
    const haystack = [g.label, g.desc, g.id, ...(g.keywords ?? []), g.content].join(" ").toLowerCase();
    return roleOk && haystack.includes(q);
  });
  const guide = guides.find((g) => g.id === selected);

  const selectGuide = (id: string | null) => {
    setSelected(id);
    setCopied(false);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      if (id) url.searchParams.set("guide", id);
      else url.searchParams.delete("guide");
      window.history.replaceState(null, "", url.toString());
    }
  };

  if (guide) {
    const Icon = guide.icon;
    const badge = ROLE_BADGES[guide.role];
    const route = guide.route || GUIDE_ROUTES[guide.id];
    const copyLink = async () => {
      try {
        const url = new URL(window.location.href);
        url.searchParams.set("guide", guide.id);
        await navigator.clipboard.writeText(url.toString());
        setCopied(true);
        setTimeout(() => setCopied(false), 1800);
      } catch {
        /* clipboard no disponible */
      }
    };
    return (
      <div className="space-y-6">
        <button onClick={() => selectGuide(null)} className="text-sm text-pink-400 hover:text-pink-300 flex items-center gap-1">
          <ChevronRight className="h-4 w-4 rotate-180" /> Volver a guías
        </button>
        <Card className="border border-white/5 bg-white/5 p-8 backdrop-blur-md">
          <div className="flex items-center gap-4 mb-5">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-pink-500/10 text-pink-400">
              <Icon className="h-7 w-7" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-2xl font-black text-white">{guide.label}</h1>
                {badge && <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${badge.color}`}>{badge.label}</span>}
              </div>
              <p className="text-sm text-gray-400 mt-1">{guide.desc}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 mb-6">
            {route && (
              <Link
                href={route}
                className="inline-flex items-center gap-1.5 rounded-xl border border-pink-500/30 bg-pink-500/15 px-3 py-2 text-xs font-bold text-pink-300 hover:bg-pink-500/25 transition-colors"
              >
                <ExternalLink className="h-3.5 w-3.5" /> Abrir módulo
              </Link>
            )}
            <Link
              href={`/?chat=bunzy&ask=${encodeURIComponent(`¿Cómo uso ${guide.label}?`)}`}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs font-bold text-gray-200 hover:bg-white/10 transition-colors"
            >
              <MessageCircle className="h-3.5 w-3.5" /> Preguntar a Bunzy
            </Link>
            <button
              type="button"
              onClick={copyLink}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs font-bold text-gray-300 hover:bg-white/10 transition-colors cursor-pointer"
            >
              <Link2 className="h-3.5 w-3.5" /> {copied ? "Enlace copiado" : "Copiar enlace"}
            </button>
          </div>

          <div className="prose prose-invert max-w-none">
            {guide.content.split("\n").map((line, i) => {
              if (line.startsWith("## ")) return <h2 key={i} className="text-lg font-bold text-white mt-6 mb-3">{line.slice(3)}</h2>;
              if (line.startsWith("### ")) return <h3 key={i} className="text-base font-bold text-pink-400 mt-4 mb-2">{line.slice(4)}</h3>;
              if (line.startsWith("- **")) {
                const parts = line.split("**:");
                if (parts.length > 1) {
                  return <li key={i} className="text-sm text-gray-300 ml-4 mb-1"><strong className="text-white">{parts[0].slice(3)}</strong>{parts.slice(1).join("**:")}</li>;
                }
              }
              if (line.startsWith("- ")) return <li key={i} className="text-sm text-gray-300 ml-4 mb-1">{line.slice(2)}</li>;
              if (line.trim() === "") return null;
              return <p key={i} className="text-sm text-gray-300 mb-2">{line}</p>;
            })}
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="relative overflow-hidden rounded-3xl border border-white/5 bg-linear-to-br from-gray-900/60 to-black/80 p-8 shadow-2xl backdrop-blur-xl">
        <div className="absolute top-0 right-0 h-48 w-48 rounded-full bg-pink-500/10 blur-3xl" />
        <div className="relative z-10">
          <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-pink-500">
            <BookOpen className="h-3.5 w-3.5" /> Centro de Aprendizaje
          </span>
          <h1 className="text-4xl font-black tracking-tight text-transparent bg-clip-text bg-linear-to-r from-white via-gray-200 to-gray-500 mt-2">
            Academy
          </h1>
          <p className="text-gray-400 mt-2 text-sm font-medium">
            {guides.length} guías interactivas para todas las funcionalidades de Rabbitty
          </p>
        </div>
      </div>

      <div className="relative">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar guías: caja, empleados, membresías, CFDI, Bunzy…"
          aria-label="Buscar guías"
          className="w-full rounded-2xl border border-white/10 bg-white/5 py-3 pl-10 pr-4 text-sm text-white placeholder:text-gray-500 focus:border-pink-500/40 focus:outline-none"
        />
      </div>

      <div className="flex flex-wrap gap-2">
        {ROLES.map((r) => (
          <button
            key={r.key}
            onClick={() => { selectGuide(null); setRoleFilter(r.key); }}
            className={`px-4 py-2 rounded-full text-xs font-bold transition-all ${
              roleFilter === r.key
                ? "bg-pink-500/20 text-pink-400 border border-pink-500/30"
                : "bg-white/5 text-gray-400 border border-white/10 hover:border-white/20"
            }`}
          >
            {r.label}
          </button>
        ))}
        {(query.trim() || roleFilter !== "all") && (
          <button
            type="button"
            onClick={() => { setQuery(""); setRoleFilter("all"); }}
            className="px-3 py-2 rounded-full text-xs font-bold text-gray-400 hover:text-white border border-white/10 bg-transparent cursor-pointer"
          >
            Limpiar filtros
          </button>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {filtered.map(({ id, icon: Icon, label, desc, role }) => {
          const badge = ROLE_BADGES[role];
          return (
            <button
              key={id}
              onClick={() => selectGuide(id)}
              className="group text-left"
            >
              <Card className="border border-white/5 bg-white/5 p-5 backdrop-blur-md hover:border-pink-500/30 hover:bg-white/10 transition-all h-full w-full">
                <div className="flex items-center gap-3 mb-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-pink-500/10 text-pink-400">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="font-bold text-white text-sm flex-1">{label}</h3>
                  <ChevronRight className="h-4 w-4 text-gray-500 group-hover:text-pink-400 transition-all group-hover:translate-x-1" />
                </div>
                <p className="text-xs text-gray-400 mb-2">{desc}</p>
                {badge && <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${badge.color}`}>{badge.label}</span>}
              </Card>
            </button>
          );
        })}
      </div>

      {filtered.length === 0 && (
        <div className="text-center py-12 text-gray-500">
          <BookOpen className="h-12 w-12 mx-auto mb-3 opacity-30" />
          <p>Sin guías para esta búsqueda. Prueba con otra palabra o limpia los filtros.</p>
        </div>
      )}
    </div>
  );
}
