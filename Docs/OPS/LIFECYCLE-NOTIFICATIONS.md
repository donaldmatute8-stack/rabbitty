# Motor de ciclo de vida y notificaciones

**Panel:** `admin.rabbitty.me/god/lifecycle` (God + 2FA)
**Worker:** `GET /api/cron/lifecycle` cada 15 min
**Fuente de verdad:** `lifecycle_journeys`, `lifecycle_steps`, `lifecycle_runs`,
`notifications_outbox`, `notifications`, `notificationDeliveries`.

---

## 1. Reglas del motor

- Cada journey tiene pasos con **offset en horas desde la entrada**:
  - `RABBITTER` → `users.createdAt`
  - `BUSINESS` → `ownedBusinesses.createdAt` aprobado
- Solo usuarios **nuevos desde que se activó el journey** (no backfill de históricos).
- Ventana de envío: **9:00–20:00 America/Mexico_City**.
- Máximo **1 aviso de engagement cada 20 h** (comparte presupuesto con nudges).
- **Dedupe** por `journey + step + user` en `lifecycle_runs` y en el outbox.
- No envía a `sandbox`.
- In-app + push siempre; email solo si el usuario activó **Email** en Configuración
  (ahora incluye novedades, funciones, resúmenes y promociones).
- El push se puede silenciar por categoría `marketing`; el email depende del toggle.
- El worker no duplica: si el run existe, se salta.

---

## 2. Agenda Rabbitter (90 días)

| Día | Paso | Categoría | Ruta |
|---|---|---|---|
| 0 | Bienvenido a Rabbitty | ONBOARDING | `/` |
| 1 | Tu primer Bunz está cerca | ONBOARDING | `/` |
| 3 | Completa tu perfil | PRODUCT | `/profile` |
| 7 | Ofertas cerca de ti | MARKETING | `/updates` |
| 14 | Así se canjea un Bunz | PRODUCT | `/` |
| 30 | Invita y gana | MARKETING | `/referral` |
| 60 | Membresías Rabbitty | PRODUCT | `/memberships` |
| 90 | Te extrañamos | RETENTION | `/updates` |

## 3. Agenda Negocio (60 días)

| Día | Paso | Categoría | Ruta |
|---|---|---|---|
| 0 | Tu negocio ya está en Rabbitty | ONBOARDING | `/business` |
| 1 | Completa tu perfil | PRODUCT | `/business` |
| 3 | Publica tu primera oferta | PRODUCT | `/business/offers` |
| 7 | Abre tu primera caja | PRODUCT | `/pos` |
| 14 | Valida tu primer canje | PRODUCT | `/business/scan` |
| 30 | Revisa cómo va tu negocio | MARKETING | `/business` |
| 60 | Novedades para tu negocio | RETENTION | `/updates` |

Los pasos se pueden **pausar/activar** y **agregar** desde el panel God.

---

## 4. Audiencias (propuesta)

| Audiencia | Quién | Dónde |
|---|---|---|
| `GENERAL` | Todos | `/updates` web/app + releases |
| `BUSINESS` | Dueños/staff | `/god/lifecycle` y portal admin |
| `RABBITTER` | Consumidores | app + push/email |
| `ALL` | Ambos | comunicados globales |

Hoy el motor tiene `RABBITTER` y `BUSINESS`. Para `GENERAL` se usa el release
público y la lista de suscriptores.

---

## 5. Canales y consentimiento

- **In-app/push:** outbox; categoría `marketing` para lifecycle.
- **Email:** `users.emailNotifications` (toggle de Configuración).
- **Suscriptores públicos:** `release_subscribers` con doble opt-in y baja.
- **Releases:** `publish-release.mjs --notify` manda push/in-app general y email
  a suscriptores confirmados.
- **Bajas:** token en cada correo de suscriptor y toggle en Configuración.

---

## 6. Panel God

`/god/lifecycle` muestra:

- Stats: journeys, pasos activos, enviados 24 h, fallidos 7 d, outbox, opt-in.
- Alertas: outbox fallido, runs fallidos, 0 emails opt-in, cola alta.
- Journey cards con pasos, offsets, categoría, ruta y pausa.
- Agregar paso (journey, horas, categoría, título, mensaje, ruta).
- Últimos envíos (usuario, paso, estado, programado, enviado, canal).
- Historial global de notificaciones (título, tipo, ruta, leída, fecha).

---

## 7. Implementado después del MVP

- **Opt-in de email:** checkbox en el alta + aviso para usuarios existentes;
  se guarda en `users.emailNotifications`.
- **Audiencias:** `updatePosts.audience` (`GENERAL/BUSINESS/RABBITTER`) y
  migración 0046. `/api/updates?audience=` filtra GENERAL + la audiencia pedida.
- **App:** pestañas General / Para Rabbitter.
- **Admin:** `/novedades` muestra GENERAL + BUSINESS para el negocio.
- **Notificar noticias:** `scripts/notify-news.mjs --slug ...` encola in-app/push
  para la audiencia y envía email a suscriptores si es GENERAL.
- **Editar/eliminar pasos** desde el panel God (además de agregar/pausar).
- **Métricas:** pixel de apertura, click de CTA y baja por run; el panel muestra
  abiertos, clicks, bajas y métricas por paso/variante.
- **A/B:** asunto B, offset B y % de variante B por paso; asignación estable por
  hash de usuario; métricas por variante.
- **Winback:** journey para consumidores históricos inactivos (30+ días).
- **Bienvenida transaccional:** sale aunque el usuario no haya activado el
  opt-in de marketing; los pasos siguientes sí respetan email.
- **Email independiente del push:** silenciar marketing en push ya no bloquea
  el correo; el email depende del toggle de Email.

## 8. Próximas fases

1. Reglas por evento (`FIRST_BUNZ`, `FIRST_REDEMPTION`, `FIRST_ORDER`) además de
   tiempo desde el alta.
2. A/B de **hora del día** además de offset; medición por franja.
3. Envío segmentado por audiencia con listas de email independientes.
4. Apagar automáticamente pasos que no convierten.
