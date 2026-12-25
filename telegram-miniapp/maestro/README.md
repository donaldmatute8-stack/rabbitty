# Flujos Maestro — app iOS Rabbitty

Corren en **staging local** (no producción):

1. Next en localhost con la rama Neon `staging` y Stripe test:
   `.env.staging.local` (ignorado por git) → `npx next build` y `npx next start -p 3100`.
2. App iOS del simulador apuntando a `http://localhost:3100`:
   `CAPACITOR_SERVER_URL=http://localhost:3100 npx cap sync ios` + `xcodebuild` (simulador).
3. Ejecutar:
   ```bash
   maestro -p ios --device <UDID> test maestro/flows/01_login_rabbitter.yaml
   maestro -p ios --device <UDID> test maestro/flows/02_home_smoke.yaml
   ```

Cuentas demo (OTP fijo `123456`): `appreview@rabbitty.me` (Rabbitter) y `tester@rabbitty.me` (negocio).

Estado: `01_login_rabbitter` y `02_home_smoke` pasan. Pendientes: notificaciones/Avisos, negocio/menú y perfil.
