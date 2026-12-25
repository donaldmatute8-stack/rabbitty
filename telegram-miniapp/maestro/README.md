# Flujos Maestro — app iOS Rabbitty

Corren en **staging local** (no producción):

1. Next en localhost con la rama Neon `staging` y Stripe test:
   `.env.staging.local` (ignorado por git) → `npx next build` y `npx next start -p 3100`.
2. Admin local contra la misma rama Neon (`apps/admin`, `:3200`) para las lecturas
   internas del feed Bunz (`PAY_INTERNAL_URL=http://localhost:3200/api/internal/pay`).
   **Importante:** el admin local debe tener `RABBITTY_MINIAPP_URL=http://localhost:3100`
   (nunca la URL de producción) y `OPS_SELF_SCHEDULE=off`.
3. App iOS del simulador apuntando a `http://localhost:3100`:
   `CAPACITOR_SERVER_URL=http://localhost:3100 npx cap sync ios` + `xcodebuild` (simulador).
4. Ejecutar:
   ```bash
   maestro -p ios --device <UDID> test maestro/flows/01_login_rabbitter.yaml
   maestro -p ios --device <UDID> test maestro/flows/02_home_smoke.yaml
   maestro -p ios --device <UDID> test maestro/flows/03_notifications.yaml
   maestro -p ios --device <UDID> test maestro/flows/04_business_menu.yaml
   maestro -p ios --device <UDID> test maestro/flows/05_profile.yaml
   ```

Cuentas demo (OTP fijo `123456`): `appreview@rabbitty.me` (Rabbitter) y `tester@rabbitty.me` (negocio).

## Flujos

| Flujo | Qué verifica | Estado |
|---|---|---|
| `01_login_rabbitter` | Login completo con Rabbitter demo hasta `RABBITTY PASS` (clearState) | pasa |
| `02_home_smoke` | Home logueado: `bunz'in`, Mapa, buscador | pasa |
| `03_notifications` | Bandeja de notificaciones y regreso al home | pasa |
| `04_business_menu` | Detalle de `Café Prueba`, estado, `% BUNZ` y menú | pasa |
| `05_profile` | Perfil: progreso, billetera y accesos de cuenta | pasa |

Los subflujos en `subflows/` descartan diálogos nativos de iOS (ubicación/notificaciones,
cuyo prompt puede encolarse detrás de overlays web), el modal `Rabbitty Mood` y el aviso
de email. `01` usa `clearState: true`; los demás asumen sesión iniciada.

Los negocios `Café Prueba` y `Restaurante Prueba` se siembran solo en la rama Neon
`staging` (APROBADOS, no sandbox, 10 % Bunz, catálogo clonado de 626 y horario abierto).
