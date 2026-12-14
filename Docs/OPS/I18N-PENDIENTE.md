# Inglés / i18n — pendiente documentado

> Revisión del 14 de diciembre de 2026. **No se implementó nada.** Este documento
> queda como inventario y plan para cuando se decida retomar.

## 1. Veredicto

**No está listo para inglés.** No hay infraestructura de idioma, no hay cadenas
traducidas y el contenido (menús, ofertas, novedades, legal) es de un solo idioma.

Lo único que existe es `users.locale` (default `es`), que **nadie lee**.

## 2. Evidencia

| Pieza | Estado |
|---|---|
| Dependencias i18n (`next-intl`, `i18next`, `react-intl`) | Ninguna |
| `useLocale` / diccionarios | Cero uso |
| `lang` del HTML | `es` en landing, miniapp y admin |
| Rutas por idioma (`/en`) | No existen |
| `hreflang` / `alternates` | No existen |
| Contenido localizado en DB | No: un campo por texto |
| Preferencia de idioma | `users.locale`, sin uso |

## 3. Tamaño del texto

| Superficie | Archivos con español | Total |
|---|---:|---:|
| Landing (`landing-page/src`) | 56 | 63 |
| Admin (`apps/admin/src`) | 245 | 262 |
| Miniapp (`telegram-miniapp/src`) | 432 | 497 |
| Bot (`rabbit-bot`) | — | `dm-server.js` + knowledge |
| Soporte | 75 preguntas | `support-content.ts` |
| Legal | 11 documentos / 114 secciones | `packages/legal` |

Además, **130 archivos** fijan `es-MX` / `America/Mexico_City`.

## 4. Qué falta por superficie

### Landing
Rutas: `/`, `/negocios`, `/contrato`, `/download`, `/legal`, `/privacy`,
`/support`, `/impresos`, `/pay`, `/scan`, `/roadmap`, `/gtm-plan`,
`/re-onboarding`, `/ritual` y `[slug]` (tenant).

- Copy en JSX, sin diccionario.
- `[slug]` y el comodín `*.rabbitty.me` compiten con un futuro `/en`:
  reservar `en` en `RESERVED_SLUGS` (`landing-page/src/lib/affiliateLanding.ts`).
- Sin metadatos alternos ni `hreflang` → contenido duplicado en SEO.

### Miniapp
35 rutas de primer nivel (onboarding, home, chat, perfil, wallet, referidos,
updates, business, citas, scan, soporte, legal…).

- Texto en componentes y en respuestas de API.
- Fechas/moneda en `es-MX`.
- Emails y push en español, dispersos en servicios.
- Bot de Telegram en español.

### `/updates`
- `updatePosts` tiene `title`, `summary` y `body` en un solo idioma
  (`packages/database-core/src/schema/index.ts`).
- Contenido inyectado con `scripts/update-log.mjs`.
- Requiere columnas/tabla de traducciones y publicación por idioma.

### Admin
- Panel completo en español (login, 2FA, POS, reportes, God, tenants,
  conciliación). Es la superficie más grande y la de menor prioridad comercial.

### Legal
- `packages/legal` atado a ley mexicana (LFPC, LFPDPPP, PROFECO, CFDI).
- Traducir exige abogado, versión nueva (`LEGAL_VERSION`), huella y aceptación.
- El CFDI sigue en español por ley.

### Contenido de tenants
- Menús, ofertas y servicios en español, del negocio.
- Traducción automática = riesgo (alérgenos, precios). Debe ser asistida y
  aprobada por el negocio.

## 5. Bloqueos duros

1. **Legal**: sin traducción revisada por abogado no se publica checkout en inglés.
2. **Fiscal**: CFDI/SAT en español.
3. **Soporte**: no hay cobertura en inglés definida.
4. **Contenido de tenants**: sin traducir, el menú sigue en español.
5. **Moneda/tiempo**: MXN y hora de México; un usuario de EE. UU. puede esperar USD.
6. **App stores**: fichas y capturas son otro proyecto.

## 6. Decisiones pendientes

1. ¿Para quién es el inglés? Turistas/expats en México (UI) o mercado de EE. UU.
   (legal, moneda, soporte). Cambia el alcance.
2. ¿Qué se traduce primero? Landing + legal + alta convierten; admin puede esperar.
3. ¿`/en` o `en.rabbitty.me`? `/en` es simple; el subdominio choca menos con las
   landings de tenants.
4. ¿Contenido de tenants se queda en español con aviso, o se traduce con aprobación?
5. ¿Legal en inglés bajo ley mexicana? Sí, pero lo firma un abogado.
6. ¿Soporte en inglés? Sin eso, la experiencia se rompe después del alta.

## 7. Fases propuestas (cuando se retome)

| Fase | Alcance | Estimación |
|---|---|---|
| 0 | Decisiones de arriba y arquitectura de rutas | 2–3 días |
| 1 | Infraestructura: diccionario, `useLocale`, detección, `hreflang`, `lang` | 3–5 días |
| 2 | Landing + legal + download + alta en `/en` | 2–3 semanas + legal |
| 3 | Miniapp consumidor (UI, emails, push, bot) | 4–6 semanas |
| 4 | Contenido: updates, menús y ofertas con traducciones | 2–3 semanas |
| 5 | Admin | 4–6 semanas (deferible) |
| 6 | QA, SEO y tiendas | 2 semanas |

**MVP inglés** (fases 0–2): **3–4 semanas** más revisión legal.
**Producto completo**: **3–4 meses**.

## 8. Criterio de “listo” por fase

- **Landing**: `/en` con `hreflang`, misma información legal, sin promesas nuevas.
- **Legal**: versión inglesa aprobada, registrada y con aceptación propia.
- **Miniapp**: locale del usuario aplicado a UI, fechas, emails y push; fallback a `es`.
- **Contenido**: cada traducción aprobada por el negocio; nunca automática sin revisión.
- **Admin**: opcional; si se hace, primero login y operación diaria.

## 9. Lo que NO se hará por ahora

- No se instala i18n ni se toca `lang`, rutas o textos.
- No se crean versiones legales en inglés.
- No se traduce contenido de tenants.
- No se modifica el admin.

Cuando se retome, el primer entregable es la decisión de alcance (turista vs
mercado de EE. UU.) y la arquitectura de rutas; sin eso, cualquier traducción se
hace dos veces.
