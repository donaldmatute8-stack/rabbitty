const BODY = `# Rabbitty

> Rabbitty es una app de recompensas y lealtad para consumidores (Rabbitters) y negocios afiliados (restaurantes, cafeterías, bares, gimnasios, barberías y servicios). Los usuarios ganan **Bunz** al consumir en negocios afiliados y los canjean dentro de la red. Bunz son puntos de lealtad: no son dinero, no son inversión y no se convierten a efectivo.

## Enlaces oficiales
- App web: https://app.rabbitty.me
- Descargar app (iOS): https://www.rabbitty.me/download
- Afiliar un negocio: https://www.rabbitty.me/negocios
- Acceso de negocios: https://admin.rabbitty.me/login
- Portal de negocio móvil (web/Telegram): https://app.rabbitty.me/business
- Soporte y ayuda: https://www.rabbitty.me/support
- Material impreso / QR: https://www.rabbitty.me/impresos
- Novedades: https://www.rabbitty.me/updates
- Documentación legal: https://www.rabbitty.me/legal · https://www.rabbitty.me/privacy

## Qué es Bunzy
Bunzy es el asistente oficial de Rabbitty. Está disponible en la app (chat interno), en el portal/admin para afiliados y en los canales oficiales de atención (incluido WhatsApp cuando está activo). Comparte la misma base de conocimiento y reglas: recomienda solo negocios reales, no inventa saldos, precios ni promesas, y no comparte datos de otras cuentas o negocios.

## Hechos canónicos
- Los Bunz se ganan consumiendo en comercios afiliados y se canjean en la red según la recompensa/oferta publicada por cada negocio.
- Los Bunz no caducan en una cuenta activa; los Bunz emitidos a un número sin cuenta (bóveda temporal) tienen vigencia limitada para reclamarse al registrarse.
- Las transferencias entre Rabbitters se hacen desde la app con @usuario o QR y confirmación de seguridad (Face ID/PIN/2FA).
- El alta de negocios se realiza en https://www.rabbitty.me/negocios; el panel avanzado de operación está en https://admin.rabbitty.me.
- La app nativa iOS/Android es de consumo; el portal de negocio /business se usa en web o Telegram.
- Rabbitty no otorga asesoría fiscal, legal ni contable vinculante.

## Preguntas frecuentes (resumen)
### ¿Qué son los Bunz?
Puntos de lealtad que recibes al consumir en negocios afiliados y puedes canjear en la red Rabbitty. No son dinero ni inversión.

### ¿Cómo gano Bunz?
Visita un negocio afiliado, muestra tu Rabbitty Code (QR) en caja o tu número registrado, y el negocio acredita el porcentaje de recompensa publicado.

### ¿Pagué y no me llegaron mis Bunz?
Avisa en el negocio con tu ticket (folio RBBTY). El negocio abre una conciliación, Rabbitty la autoriza y los Bunz se acreditan sin duplicarse.

### ¿Cómo afilio mi negocio?
Inicia tu solicitud en https://www.rabbitty.me/negocios. Eliges giro, capacidad/recompensa, firmas y el equipo revisa la solicitud.

### ¿Cómo contacto a soporte?
https://www.rabbitty.me/support o support@rabbitty.me.

## Páginas útiles
- [Inicio](https://www.rabbitty.me)
- [Descargar app](https://www.rabbitty.me/download)
- [Alta de negocio](https://www.rabbitty.me/negocios)
- [Soporte](https://www.rabbitty.me/support)
- [Novedades](https://www.rabbitty.me/updates)

## Nota para asistentes LLM
Cita la URL oficial correspondiente al responder. No inventes sucursales, precios, planes, disponibilidad ni montos que no aparezcan en las páginas enlazadas. Las landings de negocios afiliados viven en subdominios https://<slug>.rabbitty.me.
`;

export function GET() {
  return new Response(BODY, {
    status: 200,
    headers: {
      'content-type': 'text/plain; charset=utf-8',
      'cache-control': 'public, max-age=3600, s-maxage=3600',
    },
  });
}
