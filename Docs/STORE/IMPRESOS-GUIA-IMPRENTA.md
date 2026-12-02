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
| Rewards · Hablador | `rewards_a5.pdf` | A5 148×210 mm | 2 | 2 | Couché 300 g o PVC 0.5–0.8 mm | Pág. 1 frente blanco; pág. 2 vuelta negra. **Dúplex por el lado largo** |
| Rewards · Señal caja | `rewards_a6.pdf` | A6 105×148 mm | 1 | 1 | Couché 300 g o PVC | Mostrador/caja |
| Rewards · Guía negocio | `rewards_a4.pdf` | A4 210×297 mm | 1 | 1 | Bond 120–150 g | Documento interno |
| Membership · Carpa | `membership_tent.pdf` | A5 148×210 mm | 1 | 1 | Couché 300 g o PVC | **Doblar en montaña a 105 mm**. Mitad inferior rotada 180° |
| Membership · Mostrador | `membership_a6.pdf` | A6 105×148 mm | 1 | 1 | Couché 300 g o PVC | Punto de pago |
| Membership · Flyer | `membership_a4.pdf` | A4 210×297 mm | 1 | 1 | Couché 150–200 g | Comparativo de planes |
| Membership · Sticker | `membership_sticker.pdf` | Ø90 mm | 1 | 1 | Vinil adhesivo o PVC | Corte circular; el arte sangra 3 mm |
| Membership · Tarjeta | `membership_cr80.pdf` | CR80 85.6×54 mm | 1 | 1 | PVC 0.76 mm | Esquinas 3 mm; una cara |

## Frente, vuelta y doblez

- **Rewards A5**: una pieza, dos páginas. Página 1 = frente blanco. Página 2 = vuelta negra. Imprimir dúplex por el lado largo.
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
3. Revisar registro frente/vuelta a contraluz (A5 Rewards).
4. Doblar la carpa y confirmar que ambas caras se leen upright.
5. Confirmar que el negro no tenga filos blancos.
6. Confirmar que el sticker corta circular Ø90 mm.

## Acceso para imprenta

- La página `/impresos` permite generar un **código temporal de 24 h** para el impresor.
- Los PDFs se descargan con ese código; si el código expira, se genera otro.
- El código temporal puede limitarse a un solo negocio.

## Implementación

- Generación: `landing-page/src/lib/impresosPrintPdf.tsx` (`@react-pdf/renderer` + `pdf-lib` + `qrcode`).
- Datos: `landing-page/src/lib/impresosPrintData.ts` (negocio, planes, bono, logo, acceso).
- Endpoint: `landing-page/src/app/api/impresos/pdf/route.ts`.
- UI: `/impresos`, panel “PDFs listos para imprenta”.
