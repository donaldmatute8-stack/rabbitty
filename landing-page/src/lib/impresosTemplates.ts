/**
 * Contenido curado por vertical para el kit de impresos.
 * Fuente compartida por /impresos (UI) y el generador de PDF de imprenta.
 */

export interface NicheTemplate {
  key: string;
  label: string;
  icon: string;
  categoryHint: string;
  // A3 Cartel
  posterTag: string;
  posterHeadlinePrefix: string;
  posterHeadlineHighlight: string;
  posterDescription: string;
  // A5 Habladores Mesa
  tableWaitingCallout: string;
  tableHeadline: string;
  tableStep1: string;
  tableStep3: string;
  tableFooterHint: string;
  // A6 Señal Caja
  cashierTag: string;
  cashierCallout: string;
  // A4 Guía de Operación
  guideStaffTitle: string;
  guideScriptGreeting: string;
  guideScriptExplain: string;
}

export const NICHE_TEMPLATES: Record<string, NicheTemplate> = {
  coffee: {
    key: 'coffee',
    label: 'Cafetería / Café de Especialidad',
    icon: '☕',
    categoryHint: 'Café & Bebidas',
    posterTag: 'Punto de Café Oficial',
    posterHeadlinePrefix: 'TU CAFÉ HOY.',
    posterHeadlineHighlight: 'TUS BENEFICIOS SIEMPRE.',
    posterDescription: 'Escanea el código, activa tu app de Rabbitty y recibe de inmediato tu bienvenida para disfrutar aquí con nosotros.',
    tableWaitingCallout: 'Mientras esperas tu café',
    tableHeadline: '¿YA TIENES TU BONO?',
    tableStep1: 'Pagas tu café habitual y recibes Bunz digitales directo en tu wallet.',
    tableStep3: 'Úsalos como saldo real en este café y comercios de la red local.',
    tableFooterHint: 'Pregunta a nuestro barista por la recomendación del día.',
    cashierTag: 'Al pagar tu café',
    cashierCallout: 'Escanea antes de pagar y recibe tus Bunz de bienvenida.',
    guideStaffTitle: 'Guion para el Barista / Cajero',
    guideScriptGreeting: '“¿Ya tienes Rabbitty? Lo estrenamos hoy aquí. Escanea este código en el mostrador para registrarte y llevarte tu saldo de bienvenida al instante”.',
    guideScriptExplain: '“Es una app de fidelidad digital. Cada visita acumulas Bunz que puedes canjear directamente aquí como recompensa en tus próximos consumos”.'
  },
  seafood: {
    key: 'seafood',
    label: 'Mariscos / Restaurante de Mar',
    icon: '🦞',
    categoryHint: 'Marisquería & Pescados',
    posterTag: 'Sabor de Mar Oficial',
    posterHeadlinePrefix: 'EL MEJOR SABOR DEL MAR.',
    posterHeadlineHighlight: 'RECOMPENSAS EN CADA VISITA.',
    posterDescription: 'El fresco sabor del océano ahora te recompensa. Escanea el código con tu celular y desbloquea saldo de bienvenida hoy mismo.',
    tableWaitingCallout: 'Mientras preparan tu mesa',
    tableHeadline: '¿LISTO PARA DISFRUTAR?',
    tableStep1: 'Disfruta tus platillos favoritos y acumula Bunz digitales en tu cuenta.',
    tableStep3: 'Canjea tu saldo en ceviches, mariscos y tus bebidas preferidas.',
    tableFooterHint: 'Pregunta a tu mesero por el platillo estrella de la casa.',
    cashierTag: 'Al pedir tu cuenta',
    cashierCallout: 'Escanea antes de liquidar tu mesa y recibe tu bono de bienvenida.',
    guideStaffTitle: 'Guion para Mesero / Capitán de Meseros',
    guideScriptGreeting: '“Buenas tardes. En lo que preparamos sus platillos, los invito a escanear este código para activar su cuenta y recibir su saldo de bienvenida de hoy”.',
    guideScriptExplain: '“Con Rabbitty acumulan un porcentaje de su consumo en Bunz para descontar directo en su próxima visita o en negocios aliados”.'
  },
  restaurant: {
    key: 'restaurant',
    label: 'Restaurante / Comida Gourmet',
    icon: '🍽️',
    categoryHint: 'Restaurante & Gastronomía',
    posterTag: 'Experiencia Gastronómica',
    posterHeadlinePrefix: 'BUEN PROVECHO HOY.',
    posterHeadlineHighlight: 'PREMIAMOS TU LEALTAD.',
    posterDescription: 'Cada comida sabe mejor cuando te recompensa. Escanea el código de mesa o mostrador y recibe Bunz directos a tu app.',
    tableWaitingCallout: 'Mientras llega tu platillo',
    tableHeadline: 'PREMIAMOS CADA VISITA',
    tableStep1: 'Ordena a tu gusto y acumula Bunz automáticos en cada consumo.',
    tableStep3: 'Descuenta tu saldo en tus próximas comidas y cenas con amigos.',
    tableFooterHint: 'Válido todos los días en consumo en comedor y terraza.',
    cashierTag: 'Al solicitar tu cuenta',
    cashierCallout: 'Escanea antes de pagar y comienza a acumular en cada visita.',
    guideStaffTitle: 'Guion para Mesero / Hostess',
    guideScriptGreeting: '“Bienvenidos. Les dejamos el menú y este código para que obtengan su bono de bienvenida antes de ordenar sus alimentos”.',
    guideScriptExplain: '“Es nuestro nuevo programa de recompensas digitales: acumulas saldo en cada cuenta para usar en tu próxima visita”.'
  },
  fashion: {
    key: 'fashion',
    label: 'Ropa / Boutique de Moda',
    icon: '✨',
    categoryHint: 'Moda & Accesorios',
    posterTag: 'Boutique Oficial',
    posterHeadlinePrefix: 'TU ESTILO TIENE PREMIO.',
    posterHeadlineHighlight: 'ACUMULA BUNZ EN TUS COMPRAS.',
    posterDescription: 'Estrena tus prendas favoritas y recibe recompensas reales en dinero digital. Escanea el código antes de pasar a caja.',
    tableWaitingCallout: 'Al probarte tus prendas',
    tableHeadline: 'LLEVA TU ESTILO CON BONO',
    tableStep1: 'Elige tu look de hoy y acumula Bunz en cada compra que realices.',
    tableStep3: 'Canjea tu saldo en tus próximas prendas y accesorios de temporada.',
    tableFooterHint: 'Aceptamos Bunz como saldo directo en toda la colección.',
    cashierTag: 'En mostrador de caja',
    cashierCallout: 'Escanea el código antes de cobrarte y recibe tu bienvenida.',
    guideStaffTitle: 'Guion para Asesor de Ventas / Caja',
    guideScriptGreeting: '“¡Hola! Antes de pagar tus prendas, escanea este código en caja para darte tu bono de bienvenida en tu primera compra con nosotros”.',
    guideScriptExplain: '“Con Rabbitty acumulas un porcentaje de tu compra en saldo digital para tus siguientes compras de temporada”.'
  },
  barber: {
    key: 'barber',
    label: 'Barbería / Salón de Belleza',
    icon: '💈',
    categoryHint: 'Cuidado Personal & Estilo',
    posterTag: 'Punto de Cuidado Personal',
    posterHeadlinePrefix: 'CORTE FRESCO HOY.',
    posterHeadlineHighlight: 'BENEFICIOS EN CADA SERVICIO.',
    posterDescription: 'Mantener tu imagen impecable ahora tiene premio. Escanea el código mientras te atienden y recibe tu bono al instante.',
    tableWaitingCallout: 'En la sala de espera o sillón',
    tableHeadline: 'TU CORTE CON RECOMPENSA',
    tableStep1: 'Disfruta tu corte o arreglo y acumula Bunz de forma automática.',
    tableStep3: 'Aplica tu saldo acumulado en cortes, afeitados o productos de cuidado.',
    tableFooterHint: 'Pregunta a tu barbero por los productos oficiales de la barbería.',
    cashierTag: 'Al pagar tu servicio',
    cashierCallout: 'Escanea antes de pagar y recibe tu saldo de bienvenida.',
    guideStaffTitle: 'Guion para Barbero / Estilista',
    guideScriptGreeting: '“Amigo, mientras te preparo el servicio, escanea este QR para darte de alta y regalarte saldo de bienvenida en tu cuenta de Rabbitty”.',
    guideScriptExplain: '“En cada corte vas acumulando Bunz para tener descuentos automáticos o servicios gratis en tus siguientes visitas”.'
  },
  bakery: {
    key: 'bakery',
    label: 'Panadería / Pastelería / Postres',
    icon: '🥐',
    categoryHint: 'Panadería & Repostería',
    posterTag: 'Horneado con Pasión',
    posterHeadlinePrefix: 'DULCES MOMENTOS.',
    posterHeadlineHighlight: 'BUNZ EN CADA ANTOJO.',
    posterDescription: 'El pan recién horneado y tus postres consentidos ahora te devuelven recompensas. Escanea y llévate tu bono de bienvenida.',
    tableWaitingCallout: 'Endulza tu día y ahorra',
    tableHeadline: '¿YA TIENES TU BONO?',
    tableStep1: 'Elige tu pan dulce o pastel y acumula Bunz digitales en tu cuenta.',
    tableStep3: 'Canjea tu saldo en tus próximos antojos y pedidos de cumpleaños.',
    tableFooterHint: 'Pan artesanal horneado todos los días desde temprano.',
    cashierTag: 'Al pagar tus postres',
    cashierCallout: 'Escanea en mostrador antes de pagar y recibe tu bono dulce.',
    guideStaffTitle: 'Guion para Encargado de Mostrador',
    guideScriptGreeting: '“¡Hola! Escanea este código en caja antes de registrar tu pan y te regalamos saldo de bienvenida para esta o tu próxima compra”.',
    guideScriptExplain: '“Cada vez que vengas por tu pan o pastel acumulas Bunz que puedes canjear como recompensa aquí”.'
  }
};

export function detectNicheKey(categoryOrName?: string | null): string {
  if (!categoryOrName) return 'coffee';
  const text = categoryOrName.toLowerCase();

  // 1. Cafetería / Café de Especialidad (prioridad ante nombres con "Café", "Coffee", etc.)
  if (
    text.includes('café') ||
    text.includes('cafe') ||
    text.includes('coffee') ||
    text.includes('cafeter') ||
    text.includes('barista') ||
    text.includes('espresso') ||
    text.includes('cappuccino') ||
    text.includes('latte') ||
    text.includes('tostador')
  ) {
    return 'coffee';
  }

  // 2. Panadería / Pastelería / Repostería
  if (
    text.includes('pan') ||
    text.includes('panader') ||
    text.includes('pastel') ||
    text.includes('postre') ||
    text.includes('bakery') ||
    text.includes('dulc') ||
    text.includes('reposter') ||
    text.includes('croissant') ||
    text.includes('dona') ||
    text.includes('galleta')
  ) {
    return 'bakery';
  }

  // 3. Barbería / Salón de Belleza / Cuidado Personal
  if (
    text.includes('barber') ||
    text.includes('corte') ||
    text.includes('peluquer') ||
    text.includes('salon') ||
    text.includes('salón') ||
    text.includes('belleza') ||
    text.includes('spa') ||
    text.includes('estetica') ||
    text.includes('estética') ||
    text.includes('uñas') ||
    text.includes('nails')
  ) {
    return 'barber';
  }

  // 4. Mariscos / Pescados / Ceviches
  if (
    text.includes('marisco') ||
    text.includes('pescad') ||
    text.includes('cevich') ||
    text.includes('aguachile') ||
    text.includes('ostion') ||
    text.includes('camaron') ||
    text.includes('camarón') ||
    text.includes('mar')
  ) {
    return 'seafood';
  }

  // 5. Ropa / Boutique / Moda
  if (
    text.includes('ropa') ||
    text.includes('boutique') ||
    text.includes('moda') ||
    text.includes('vestid') ||
    text.includes('fashion') ||
    text.includes('calzad') ||
    text.includes('zapater') ||
    text.includes('sneaker') ||
    text.includes('accesorios')
  ) {
    return 'fashion';
  }

  // 6. Restaurante / Gastronomía General
  if (
    text.includes('rest') ||
    text.includes('comida') ||
    text.includes('gourmet') ||
    text.includes('taco') ||
    text.includes('taquer') ||
    text.includes('burger') ||
    text.includes('hamburguesa') ||
    text.includes('pizza') ||
    text.includes('pizzer') ||
    text.includes('sushi') ||
    text.includes('cocina') ||
    text.includes('bar') ||
    text.includes('cantina') ||
    text.includes('bistro') ||
    text.includes('alimento')
  ) {
    return 'restaurant';
  }

  return 'coffee';
}
