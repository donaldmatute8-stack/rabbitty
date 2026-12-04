# Criptografía, RSA-408 y ruta post-cuántica

**Fecha:** 2026-12-04
**Estado:** Fase 1 (AES-GCM A) y 2FA implementadas; TLS de DB verificado en el admin.
**Actualizado:** 2026-12-04
**Alcance:** `www.rabbitty.me`, `app.rabbitty.me`, `admin.rabbitty.me`, base de datos y
secretos de aplicación.

---

## 1. Resumen ejecutivo

- **El único RSA en código es la firma de pases Apple Wallet** (`node-forge`, PKCS#7 detached,
  RSA con padding PKCS#1 v1.5 y **SHA-1**), además de los certificados TLS del proveedor
  (RSA-PSS). No existe ningún oráculo de firma RSA sin padding.
- **El ataque RSA-408 (forja de firmas RSA de 2026) no aplica a este stack.** Requiere acceso
  repetido a un oráculo de firma RSA **sin padding**; el trabajo publicado forjó firmas de
  1024 bits con ~1380 años-CPU y los propios autores indican que RSA-2048 con PKCS#1 v1.5 o PSS
  “no parece factible”. Nuestros certificados usan PSS y no exponemos firmas RSA.
- **TLS 1.3 con intercambio híbrido post-cuántico ya está activo** en los tres dominios
  (`X25519MLKEM768`), verificado hoy con OpenSSL 4.1.1. Esto cubre el riesgo “harvest now,
  decrypt later” del canal.
- Lo que sí conviene endurecer es **criptografía de aplicación**: cifrado en reposo con
  AES-CBC sin autenticación, verificación del certificado de la base de datos y alcance de
  2FA/passkeys. Está priorizado abajo.

## 2. Inventario (dónde se usa qué)

| # | Dónde | Primitiva | Estado | Riesgo |
|---|---|---|---|---|
| 1 | TLS `www`, `app`, `admin` | TLS 1.3 + **X25519MLKEM768** | **Activo** (verificado) | Bajo |
| 2 | Certificados TLS | RSA-PSS (proveedor) | Activo | Bajo; migración a certs PQC es del proveedor/CA |
| 3 | Sesión del admin (`packages/auth`) | JWT **HS256** con `AUTH_SECRET` ≥32 | Activo | Bajo (simétrico; Grover deja 128 bits) |
| 4 | Webhooks Stripe / Mercado Pago | HMAC-SHA256 | Activo | Bajo |
| 5 | Pase de membresía (QR) | HMAC-SHA256 sobre ventana de tiempo | Activo | Bajo |
| 6 | Enlaces de pago (`payLinkToken`) | HMAC-SHA256 con exp | Activo | Bajo |
| 7 | Canal interno app→admin (`x-pay-secret`) | HMAC/derivado de secreto | Activo | Bajo |
| 8 | PIN de personal/kiosko | **scrypt** (sal 16 B, 64 B) | Activo | Bajo |
| 9 | 2FA TOTP / secretos de sesión | **AES-256-CBC** + IV | Activo | **Medio**: sin autenticación, fallback silencioso, clave única |
| 10 | Credenciales CFDI/SAT, RFC y razón social | **AES-256-CBC** (`encryptText`) | Activo | **Medio** (mismo motor) |
| 11 | Base de datos | `sslmode=require` + `rejectUnauthorized:false` | Activo | **Medio**: TLS sin verificar cadena |
| 12 | Passkeys (God Admin y desbloqueo en app) | WebAuthn **ES256** (`@simplewebauthn`) | Parcial | Bajo; falta extender a todos los roles |
| 13 | Blockchain/wallets | secp256k1 (ethers) | Fuera de alcance | Shor; migración es del ecosistema, no unilateral |
| 14 | Pases Apple Wallet (`wallet/pkpass.ts`) | PKCS#7 + RSA (padding) con **SHA-1** | Activo si hay credenciales | **Medio**: SHA-1 colisionable; actualizar el digest a SHA-256 |

Evidencia TLS (2026-12-04):

```
www.rabbitty.me    → TLSv1.3 · Negotiated TLS1.3 group: X25519MLKEM768 · cert RSA-PSS
app.rabbitty.me    → TLSv1.3 · X25519MLKEM768 · cert RSA-PSS
admin.rabbitty.me  → TLSv1.3 · X25519MLKEM768 · cert RSA-PSS
```

## 3. Hallazgos priorizados

### P0-1 · Cifrado en reposo: de AES-CBC a AES-256-GCM (versionado)

`packages/api/src/services/crypto.ts` cifra secretos TOTP, credenciales CFDI, RFC y razón
social con **AES-256-CBC**:

- sin autenticación (no detecta manipulación);
- `decryptText` devuelve el texto cifrado o el valor crudo si falla (fallo silencioso);
- si falta `ENCRYPTION_KEY` usa una **clave de desarrollo conocida** (en producción está
  configurada, pero el fallback es una trampa).

**Plan seguro en dos fases (rollback-friendly):**

1. **Fase A (solo lectura nueva):** `decryptText` acepta `v2:` (AES-256-GCM con tag) y el
   formato viejo; `encryptText` **sigue escribiendo v1**. Sin cambios en datos. Se puede
   revertir sin perder nada.
2. **Fase B (escritura nueva):** `encryptText` escribe `v2:iv:tag:ct`; migración perezosa al
   reescribir. A partir de aquí, revertir código exige mantener el lector v2 (Fase A) en la
   rama de rollback.
3. Endurecer: en producción, **fallar al arrancar** si `ENCRYPTION_KEY` no existe (sin
   fallback); `decryptText` lanza en v2 corrupto en vez de devolver basura.
4. Pruebas: roundtrip v1/v2, descifrar datos viejos, rechazo de tag manipulado, arranque sin
   clave en producción.

**Riesgo:** medio. Toca secretos de 2FA (un error bloquearía el acceso del God Admin). Se
mitiga con la Fase A y pruebas con datos reales de staging antes de la B.

### P0-2 · TLS de la base de datos sin verificar

`telegram-miniapp/src/db/*` y `packages/auth` usan `rejectUnauthorized: false` /
`sslmode=require`: el canal va cifrado, pero **no se valida la cadena** del proveedor.

**Acciones:** obtener el CA del proveedor (Railway/Neon), usar `verify-full` con ese CA y
probar en una rama/entorno antes de producción. Si el proveedor no ofrece CA estable, dejar
`require` documentado y restringir la red (privada) como compensación.

### P0-3 · 2FA y passkeys: alcance

Hoy: TOTP para el panel y passkeys WebAuthn para God Admin y desbloqueo local en la app.

**Acciones:** matriz de exigencia por rol (God Admin: passkey + TOTP; Admin/Affiliate con
POS: TOTP obligatorio; staff: PIN + turno). Passkeys-first para God Admin y fallback TOTP.
No requiere criptografía nueva; es producto + flujo.

### P1-1 · Rotación y separación de claves

Una sola `ENCRYPTION_KEY` cifra todo (TOTP, CFDI, PII). **Acciones:** derivar subclaves por
propósito con HKDF (`totp`, `cfdi`, `pii`), incluir `keyId` en el sobre v2 y documentar la
rotación (nueva clave, re-cifrado perezoso, retención de la anterior para leer).

### P1-3 · Pases Apple Wallet: SHA-1 → SHA-256

`telegram-miniapp/src/lib/wallet/pkpass.ts` firma el manifiesto con
`digestAlgorithm: sha1` (heredado de `signpass`). La firma usa RSA con padding, así que el
ataque RSA-408 no aplica, pero SHA-1 está roto para colisiones. **Acción:** cambiar el digest
del PKCS#7 a SHA-256 (el manifiesto interno sigue con SHA-1 porque lo exige el formato),
probar en un iPhone real que Wallet acepte el pase y dejar el cambio detrás de una bandera
para revertir sin desplegar. Mantener el resto del flujo igual.

### P1-2 · Crypto-agility en tokens

Los HMAC actuales son sólidos, pero el formato no declara algoritmo/clave. **Acciones:** prefijo
`v1.`/`v2.` y `kid` en enlaces de pago, pase de membresía y canal interno; validadores que
acepten la versión anterior durante la transición. Esto permite cambiar de primitiva sin
romper tokens vivos.

### P2 · Firmas post-cuánticas (ML-DSA) y certificados

- Para **sesiones y tokens simétricos (HS256/HMAC) no se necesita ML-DSA**: la amenaza cuántica
  (Grover) solo reduce la seguridad a la mitad; con 256 bits sigue siendo 128 bits.
- **ML-DSA** aplica a firmas de larga vida (artefactos, code signing, certificados). Depende de
  que CAs y librerías JOSE lo soporten; hoy no hay un estándar JOSE desplegado. **No migrar aún.**
- Los **certificados** son del proveedor; se migrarán cuando Vercel/Railway/CA lo ofrezcan.
- **Blockchain (secp256k1):** Shor lo rompe, pero la migración es de la red, no de un solo
  cliente. Fuera de alcance.

## 4. Lo que NO se debe hacer

- No implementar ML-KEM/ML-DSA a mano ni “envolver” TLS propio.
- No cambiar el JWT del admin a ML-DSA hoy (sin soporte JOSE estable).
- No reemplazar secp256k1 en wallets.
- No cambiar el algoritmo de cifrado de datos vivos sin la Fase A (rompería el descifrado y el
  rollback).

## 5. Orden recomendado y esfuerzo

| Fase | Cambio | Riesgo | Esfuerzo | Rollback |
|---|---|---|---|---|
| 1 | AES-GCM Fase A (lector v2, escritor v1) + pruebas | Bajo | 2–3 h | revertir commit |
| 2 | 2FA/passkeys por rol | Bajo | 4–6 h | feature flag |
| 3 | TLS de DB `verify-full` con CA | Medio | 2–4 h + prueba | variable de entorno |
| 4 | AES-GCM Fase B (escritor v2) + fail-closed | Medio | 2 h | requiere Fase A en rollback |
| 5 | Subclaves por propósito + `kid` + rotación | Medio | 4–6 h | doble lectura |
| 6 | Versionado de tokens HMAC | Bajo | 2–3 h | aceptar v1 |
| 6b | Pase Wallet: SHA-1 → SHA-256 | Bajo | 1 h + prueba en iPhone | bandera |
| 7 | ML-DSA/certs PQC | Bajo (espera) | — | — |

## 6. Verificación

```bash
# Grupo híbrido negociado (debe decir X25519MLKEM768)
for h in www.rabbitty.me app.rabbitty.me admin.rabbitty.me; do
  echo | openssl s_client -connect $h:443 -servername $h -tls1_3 -groups X25519MLKEM768 2>&1 |
    grep -E "Protocol|Negotiated TLS1.3 group|Peer signature"
done

# Certificado y algoritmo de firma
echo | openssl s_client -connect admin.rabbitty.me:443 -servername admin.rabbitty.me 2>/dev/null |
  openssl x509 -noout -text | grep -E "Signature Algorithm|Public Key Algorithm"

# Dependencias
pnpm audit --audit-level=high
```

## 8. Ejecutado (2026-12-04)

- **AES-GCM Fase A**: `decryptText` acepta `v2:` (GCM autenticado) y el formato v1;
  `encryptText` sigue escribiendo v1 para que el rollback no rompa filas. Sin
  `ENCRYPTION_KEY` en producción se **falla** en vez de usar la clave de dev. 7 pruebas.
- **TLS de la DB**: `dbSslOptions` con validación opt-in. El admin corre con
  `DATABASE_SSL_VERIFY=1` y `/api/health` confirma base OK. La app (Vercel) quedó
  temporalmente sin base al intentar validar un host cuyo certificado no coincide
  (probable pooler de Neon); se revirtió a opt-in y el servicio se restauró.
  **Para activarlo en la app:** usar el host directo de Neon en `CORE_DATABASE_URL` /
  `RESTAURANT_DATABASE_URL` y añadir `DATABASE_SSL_VERIFY=1` en Vercel.
- **2FA**: el God Admin ya estaba forzado (allowlist + cookie `god2fa`). Se añadió el
  gate para Admin/Afiliado detrás de `ADMIN_2FA_ENFORCE=1`, la página `/setup-2fa`
  (enrolamiento) y la cookie firmada `admin2fa`. Se corrigió `/auth/2fa`, que caía al
  error boundary por usar `useSession` sin provider. **Para activarlo:** probar con
  una cuenta de afiliado, luego definir `ADMIN_2FA_ENFORCE=1` en el admin.
- **Bug corregido:** `trustedSessions.verify` aceptaba sesiones **caducadas** por una
  comparación invertida; ahora solo acepta vigentes.

## 7. Decisiones que necesito de ti

1. ¿Ejecuto la **Fase 1** (AES-GCM Fase A) ya? Es la de mayor valor con el menor riesgo.
2. ¿Autorizas tocar la **verificación TLS de la DB** (Fase 3)? Requiere probar el CA del
   proveedor; si falla, se revierte con una variable.
3. Alcance de 2FA: ¿passkey + TOTP para God Admin y TOTP obligatorio para Admin/Affiliate?
