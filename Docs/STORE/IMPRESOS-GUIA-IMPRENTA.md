# Guía de imprenta · Kit de materiales Rabbitty

**Actualizado:** 2026-12-02
**Generador:** `/impresos` → PDFs server-side (`/api/impresos/pdf`)
**Alcance:** Rewards + Membership, dinámico por negocio.

## Regla principal

No imprimir desde el navegador. Descargar el PDF de cada pieza desde el panel
**“PDFs listos para imprenta”** de `/impresos`. Cada archivo ya incluye:

- medidas exactas en milímetros,
- 3 mm de sangrado,
- marcas de corte,
- `TrimBox`, `BleedBox` y `ArtBox` reales,
- QR local a 1200 px (ECC H, zona de silencio de 4 módulos),
- fondos y colores incluidos.

## Piezas y especificaciones

| Pieza | Archivo | Medida final | Páginas | Caras | Papel / material | Notas |
|---|---|---|---|---|---|---|
| Guía de imprenta | `guia_imprenta.pdf` | A4 210×297 mm | 2 | 1 | Bond 120 g | Instrucciones y aceptación |
| Rewards · Cartel | `rewards_a3.pdf` | A3 297×420 mm | 1 | 1 | Couché mate 200–300 g | Entrada/cristalera |
| Rewards · Hablador | `rewards_a5.pdf` | A5 148×210 mm | 1 | 1 | Couché 300 g o PVC 0.5–0.8 mm | **Hoja plana doblada a 105 mm**; la vuelta (negra) va rotada 180° en la mitad inferior |
| Rewards · Señal caja | `rewards_a6.pdf` | A6 105×148 mm | 1 | 1 | Couché 300 g o PVC | Mostrador/caja |
| Rewards · Guía negocio | `rewards_a4.pdf` | A4 210×297 mm | 1 | 1 | Bond 120–150 g | Documento interno |
| Membership · Carpa | `membership_tent.pdf` | A5 148×210 mm | 1 | 1 | Couché 300 g o PVC | **Doblar en montaña a 105 mm**. Mitad inferior rotada 180° |
| Membership · Mostrador | `membership_a6.pdf` | A6 105×148 mm | 1 | 1 | Couché 300 g o PVC | Punto de pago |
| Membership · Flyer | `membership_a4.pdf` | A4 210×297 mm | 1 | 1 | Couché 150–200 g | Comparativo de planes |
| Membership · Sticker | `membership_sticker.pdf` | Ø90 mm | 1 | 1 | Vinil adhesivo o PVC | Corte circular; el arte sangra 3 mm |
| Membership · Tarjeta | `membership_cr80.pdf` | CR80 85.6×54 mm | 1 | 1 | PVC 0.76 mm | Esquinas 3 mm; una cara |

## Frente, vuelta y doblez

- **Rewards A5 (Hablador de mesa)**: una sola página con dos paneles de 148×105 mm. Frente blanco arriba, vuelta negra abajo ya rotada 180°. Se imprime a **una cara** y se dobla en montaña a 105 mm; no es dúplex.
- **Membership Carpa A5**: una sola página con dos paneles de 148×105 mm. La mitad inferior ya está rotada 180° para que, al doblar en montaña, ambas caras queden upright. No imprimir las dos caras por separado.
- **Sticker y CR80**: son dos piezas independientes, no frente/vuelta.
- **A3, A6, A4**: una cara.

## Color y materiales

- PDFs en **RGB**. La imprenta debe convertir a CMYK según su perfil; si hay cambio de color, avisar antes de tirar.
- Fondos negros incluidos. No imprimir desde el navegador ni desactivar “gráficos de fondo”.
- PVC: usar el mismo PDF; ajustar temperatura/tinta según la máquina.
- No escalar el arte: el PDF ya está a tamaño final + sangrado.

## Prueba de aceptación

1. Medir el corte con regla: debe coincidir con la medida final.
2. Escanear cada QR con teléfono a 20–30 cm.
3. Doblar el Hablador A5 y confirmar que ambas caras se leen upright (sin registro entre caras: es una sola hoja).
4. Doblar la carpa y confirmar que ambas caras se leen upright.
5. Confirmar que el negro no tenga filos blancos.
6. Confirmar que el sticker corta circular Ø90 mm.

## Acceso para imprenta

- La página `/impresos` permite generar un **código temporal de 24 h** para el impresor.
- Los PDFs se descargan con ese código; si el código expira, se genera otro.
- El código temporal puede limitarse a un solo negocio.

## Marcas dentro del PDF

- Las marcas de corte y la línea de troquel son **magenta** (`#FF00FF`) y viven fuera del área de arte.
- **Sticker**: además de las marcas, el PDF trae la circunferencia de corte Ø90 mm en magenta. No se imprime: es referencia para el troquel.
- El resto de piezas usan corte recto; para CR80 se usa el troquel estándar de tarjeta (esquinas 3 mm).

## Implementación

- Generación: `landing-page/src/lib/impresosPrintChromium.ts`. Abre `/impresos?print=1&piece=…` con Chromium headless y hace `page.pdf()`; así el PDF es el **mismo DOM** que la web.
- Encuadre: `@sparticuz/chromium-min` + `puppeteer-core`. El binario no se empaqueta: se descarga a `/tmp` en el primer render del contenedor (`CHROMIUM_PACK_URL` permite apuntar a otro CDN). En local usa Chrome del sistema (`CHROME_PATH`).
- Post-proceso: `pdf-lib` envuelve la página, añade sangrado 3 mm, fondo por página (`TrimBox`/`BleedBox`/`ArtBox`) y marcas.
- Especificaciones: `landing-page/src/lib/impresosPrintSpecs.ts` (medidas, páginas, materiales).
- Datos: `landing-page/src/lib/impresosPrintData.ts` (negocio, planes, bono, logo, acceso).
- Endpoint: `landing-page/src/app/api/impresos/pdf/route.ts`.
- Guía (`guia_imprenta`): sigue con el generador React-PDF (`impresosPrintPdf.tsx`), es un documento de texto, no una pieza de arte.
- UI: `/impresos`, panel “PDFs listos para imprenta” + diagrama de armado de la carpa.

## Verificación técnica (2026-12-02, producción)

Medido sobre los PDFs servidos por `https://www.rabbitty.me/api/impresos/pdf`:

| Pieza | Media (sangrado) | Trim |
|---|---|---|
| rewards_a3 | 303×426 mm | 297×420 mm |
| rewards_a5 | 154×216 mm · 1 pág. | 148×210 mm |
| rewards_a6 | 111×154 mm | 105×148 mm |
| rewards_a4 | 216×303 mm | 210×297 mm |
| membership_tent | 154×216 mm | 148×210 mm |
| membership_a6 | 111×154 mm | 105×148 mm |
| membership_a4 | 216×303 mm | 210×297 mm |
| membership_sticker | 96×96 mm | Ø90 mm |
| membership_cr80 | 91.6×60 mm | 85.6×54 mm |
| guia_imprenta | 216×303 mm · 2 pág. | 210×297 mm |

Pendiente de verificación física (no ejecutable desde el entorno): impresión real, medición con regla y escaneo de QR a 20–30 cm.
