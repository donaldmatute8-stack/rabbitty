/**
 * Re-export puro de los términos de renovación de turno.
 *
 * Vive en `@rabbitty/legal` (fuente única) y se expone por `@rabbitty/api`
 * para que el admin no tenga que agregar la dependencia legal solo por el
 * texto. No importa código de servidor: es seguro para componentes cliente.
 */
export {
  POS_SHIFT_TERMS_VERSION,
  POS_SHIFT_TERMS_TITLE,
  POS_SHIFT_TERMS_SECTIONS,
  renderPosShiftTermsText,
} from "@rabbitty/legal/posShiftTerms";
