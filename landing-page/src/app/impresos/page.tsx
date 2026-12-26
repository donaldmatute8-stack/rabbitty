'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { 
  Sparkles, Smartphone, ArrowRight, CheckCircle2, ShieldCheck, 
  Search, ChevronDown, Check, Building2,
  SlidersHorizontal, Image as ImageIcon,
  Lock, QrCode, X, KeyRound, RefreshCw, LogOut, Ticket, Crown, ExternalLink, Download, FileText
} from 'lucide-react';
import { SimpleQRCode, NeonQRCode } from '@/components/SimpleQRCode';
import { pieceById } from '@/lib/impresosPrintSpecs';
import QRDiscovery from '@/components/QRDiscovery';
import RabbittyLoader from '@/components/RabbittyLoader';
import { useSearchParams } from 'next/navigation';
import { Suspense } from 'react';

interface BenefitRuleItem {
  type: 'INCLUDED_PRODUCT' | 'DISCOUNT_PCT' | 'CREDIT_BALANCE' | 'EVENT_ACCESS' | 'BULK_PACK';
  quotaPerCycle: number;
  cycleResetType: 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'FIXED';
  discountPct?: number;
  creditBalance?: number;
}

interface PublishedMembershipPlan {
  planId: string;
  name: string;
  description?: string | null;
  badgeColor?: string;
  priceFiat: number;
  currency: string;
  billingInterval: 'MONTHLY' | 'QUARTERLY' | 'SEMIANNUAL' | 'ANNUAL' | 'ONE_TIME' | string;
  benefitRules: BenefitRuleItem[];
}

interface BusinessItem {
  id: string;
  name: string;
  category: string;
  rewardPercentage: number;
  address: string;
  refCode: string;
  logoUrl?: string | null;
  welcomeBunz?: number;
  membershipPlans?: PublishedMembershipPlan[];
}

// Plantillas de contenido curadas y protegidas por nicho de mercado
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

const NICHE_TEMPLATES: Record<string, NicheTemplate> = {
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

function detectNicheKey(categoryOrName?: string | null): string {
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

const AUTH_STORAGE_KEY = 'rabbitty_impresos_auth_v1';
const SESSION_STORAGE_KEY = 'rabbitty_impresos_session_id';

const PRINT_DESIGN: Record<string, { w: number; h: number }> = {
  rewards_a3: { w: 600, h: 880 },
  rewards_a5: { w: 448, h: 636 },
  rewards_a6: { w: 384, h: 541 },
  rewards_a4: { w: 768, h: 1086 },
  membership_tent: { w: 448, h: 636 },
  membership_a6: { w: 384, h: 541 },
  membership_a4: { w: 768, h: 1086 },
  membership_sticker: { w: 352, h: 352 },
  membership_cr80: { w: 432, h: 272 },
};

type PdfPieceGroup = 'rewards' | 'membership' | 'guia';

const PRINT_PDF_PIECES: ReadonlyArray<{
  id: string;
  label: string;
  meta: string;
  group: PdfPieceGroup;
}> = [
  { id: 'rewards_a3', label: 'Cartel A3', meta: '297 × 420 mm · 1 cara', group: 'rewards' },
  { id: 'rewards_a5', label: 'Hablador A5', meta: '148 × 210 mm · doblar a 105 mm', group: 'rewards' },
  { id: 'rewards_a6', label: 'Señal A6', meta: '105 × 148 mm · 1 cara', group: 'rewards' },
  { id: 'rewards_a4', label: 'Guía A4 del negocio', meta: '210 × 297 mm · 1 cara', group: 'rewards' },
  { id: 'membership_tent', label: 'Carpa Membership A5', meta: '148 × 210 mm · doblar a 105 mm', group: 'membership' },
  { id: 'membership_a6', label: 'Mostrador Membership A6', meta: '105 × 148 mm · 1 cara', group: 'membership' },
  { id: 'membership_a4', label: 'Flyer Membership A4', meta: '210 × 297 mm · 1 cara', group: 'membership' },
  { id: 'membership_sticker', label: 'Sticker Ø90 mm', meta: '90 × 90 mm · corte circular', group: 'membership' },
  { id: 'membership_cr80', label: 'Tarjeta CR80', meta: '85.6 × 54 mm · 1 cara', group: 'membership' },
  { id: 'guia_imprenta', label: 'Guía de imprenta', meta: 'A4 · 2 páginas de instrucciones', group: 'guia' },
];

function ImpresosContent() {
  const searchParams = useSearchParams();

  // Modo imprenta: Chromium headless abre la misma página con ?print=1&piece=...
  // y hace page.pdf(). La web y el PDF comparten el mismo DOM.
  const printMode =
    searchParams?.get('print') === '1' ||
    (typeof window !== 'undefined' &&
      new URLSearchParams(window.location.search).get('print') === '1');
  const printPiece =
    searchParams?.get('piece') ||
    (typeof window !== 'undefined'
      ? new URLSearchParams(window.location.search).get('piece') || ''
      : '');
  const printSpec = printPiece ? pieceById(printPiece) : null;
  const printLineFromPiece = printPiece.startsWith('membership') ? 'membership' : 'rewards';
  const printTabFromPiece: 'all' | 'poster' | 'table' | 'cashier' | 'guide' =
    printPiece === 'rewards_a3'
      ? 'poster'
      : printPiece === 'rewards_a5'
        ? 'table'
        : printPiece === 'rewards_a6'
          ? 'cashier'
          : printPiece === 'rewards_a4'
            ? 'guide'
            : 'all';
  const printMembershipTabFromPiece: 'all' | 'm_table' | 'm_counter' | 'm_flyer' | 'm_sticker' =
    printPiece === 'membership_tent'
      ? 'm_table'
      : printPiece === 'membership_a6'
        ? 'm_counter'
        : printPiece === 'membership_a4'
          ? 'm_flyer'
          : printPiece === 'membership_sticker' || printPiece === 'membership_cr80'
            ? 'm_sticker'
            : 'all';

  // Permite que CUALQUIER negocio genere su kit dinámicamente pasando ?name=...&bunz=...&ref=...&logo=...&niche=...&businessId=...
  const initialBusinessId = searchParams?.get('businessId') || null;
  const initialName = searchParams?.get('name') || '626 Café';
  const initialBunz = searchParams?.get('bunz') || '25';
  const initialRef = searchParams?.get('ref') || '626cafe';
  const initialLogo = searchParams?.get('logo') || '';
  const initialNicheParam = searchParams?.get('niche') || '';
  const initialUrl = searchParams?.get('url') || `https://rabbitty.me/download?ref=${initialRef}`;

  // Clave admin validada server-side; solo se conserva en este navegador tras verificar.
  const [adminKey, setAdminKey] = useState<string>(() => {
    if (typeof window === 'undefined') return '';
    try {
      const stored = localStorage.getItem(AUTH_STORAGE_KEY) || '';
      return stored.startsWith('admin:') ? stored.slice(6) : '';
    } catch {
      return '';
    }
  });

  // Auth: Permitido para Admin y para Afiliados con token o refCode
  const [isAuthorized, setIsAuthorized] = useState<boolean>(() => {
    if (printMode) return true;
    if (typeof window === 'undefined') return false;
    try {
      const stored = localStorage.getItem(AUTH_STORAGE_KEY) || '';
      if (stored.startsWith('temp:')) {
        const exp = Number(stored.split(':')[2] || 0);
        if (exp > Date.now()) return true;
        localStorage.removeItem(AUTH_STORAGE_KEY);
        return false;
      }
      // `admin:<clave>` se valida contra el servidor en el efecto de abajo.
      return stored.startsWith('admin:') || stored.startsWith('affiliate_');
    } catch {
      return false;
    }
  });

  const [authCodeInput, setAuthCodeInput] = useState('');
  const [authError, setAuthError] = useState('');
  const [showQrModal, setShowQrModal] = useState(false);
  const [authMode, setAuthMode] = useState<'admin' | 'affiliate' | 'temp'>(() => {
    if (typeof window === 'undefined') return 'admin';
    try {
      const stored = localStorage.getItem(AUTH_STORAGE_KEY) || '';
      if (stored.startsWith('temp:')) {
        const exp = Number(stored.split(':')[2] || 0);
        if (exp > Date.now()) return 'temp';
      }
      if (stored.startsWith('affiliate_')) return 'affiliate';
      return 'admin';
    } catch {
      return 'admin';
    }
  });
  const [tempAccessInfo, setTempAccessInfo] = useState<{ label: string; expiresAt: string } | null>(null);
  const [tempScopeBusinessId, setTempScopeBusinessId] = useState<string | null>(null);
  const [tempGenerated, setTempGenerated] = useState<{ code: string; url: string; expiresAt: string; scopeName?: string } | null>(null);
  const [tempLabel, setTempLabel] = useState('Impresor');
  const [showTempForm, setShowTempForm] = useState(false);
  const [tempScopePick, setTempScopePick] = useState<string>('ALL');
  const [authUserName, setAuthUserName] = useState<string>('');


  const [qrSessionId, setQrSessionId] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    try {
      return localStorage.getItem(SESSION_STORAGE_KEY) || null;
    } catch {
      return null;
    }
  });
  const [qrGateCode, setQrGateCode] = useState<string>('');
  const [showAuthLoader, setShowAuthLoader] = useState(false);
  const [qrSessionData, setQrSessionData] = useState<string>('');
  const [qrLoading, setQrLoading] = useState<boolean>(false);
  const [qrStatusMsg, setQrStatusMsg] = useState<string>('');

  // ── Acceso temporal via ?access=CODE (redeem server-side, 24h) ──
  useEffect(() => {
    const accessParam = searchParams?.get('access');
    if (!accessParam || !/^[A-Z0-9]{8}$/i.test(accessParam)) return;
    fetch('/api/auth/qr-impresos', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'REDEEM_TEMP_CODE', code: accessParam.toUpperCase() }),
    })
      .then((r) => r.json())
      .then((d) => {
        if (d?.success) {
          localStorage.setItem(AUTH_STORAGE_KEY, `temp:${accessParam.toUpperCase()}:${new Date(d.expiresAt).getTime()}`);
          setAuthMode('temp');
          setTempAccessInfo({ label: d.label || 'Invitado', expiresAt: d.expiresAt });
          setTempScopeBusinessId(d.scopeBusinessId ?? null);
          setIsAuthorized(true);
          window.history.replaceState({}, '', window.location.pathname);
        }
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [businessName, setBusinessName] = useState(initialName);
  const [welcomeBunz, setWelcomeBunz] = useState(initialBunz);
  // ── Políticas de piezas (regla rectora: permanentes venden hábito/acceso; promocionales venden incentivo) ──
  type PiecePolicy = 'hero' | 'reward' | 'evergreen';
  const PIECE_DEFAULT_POLICY: Record<string, PiecePolicy> = {
    poster: 'evergreen', // A3 vidriera: EVERGREEN default; REWARD opcional
    table: 'hero',       // A5 frontal: HERO
    cashier: 'evergreen', // A6 caja: EVERGREEN default; REWARD opcional
    guide: 'hero',       // A4 comercial: HERO
  };
  const [pieceModeOverrides, setPieceModeOverrides] = useState<Record<string, PiecePolicy>>({});
  const [permanentMode, setPermanentMode] = useState(false);
  const [welcomeBonusActive, setWelcomeBonusActive] = useState(true);
  const [rewardPct, setRewardPct] = useState<number>(() => {
    const value = Number(searchParams?.get('reward'));
    return Number.isFinite(value) ? value : 0;
  });
  const [bunzDirty, setBunzDirty] = useState(false);
  const bunzNum = Math.max(0, Number(welcomeBunz) || 0);
  const effectivePolicy = (piece: string): PiecePolicy =>
    permanentMode ? 'evergreen' : (pieceModeOverrides[piece] ?? PIECE_DEFAULT_POLICY[piece] ?? 'evergreen');
  // hero: renderiza el monto SOLO si la promoción está activa y configurada (>0)
  const showBunz = (piece: string) => effectivePolicy(piece) === 'hero' && welcomeBonusActive && bunzNum >= 5;
  // reward: solo si la pieza es REWARD y hay % real (>0) — nunca 0% ni undefined
  const showPct = (piece: string) => {
    if (effectivePolicy(piece) !== 'reward') return false;
    const pct = Math.round(rewardPct);
    return pct > 0;
  };
  const [appUrl, setAppUrl] = useState(initialUrl);
  const [activeRef, setActiveRef] = useState(initialRef);
  const [selectedBusinessId, setSelectedBusinessId] = useState<string | null>(initialBusinessId);
  const [urlManuallyEdited, setUrlManuallyEdited] = useState(false);
  const clampWelcomeBunz = (raw: string | number): number => {
    const n = Math.round(Number(String(raw).replace(/\D/g, '')) || 0);
    return Math.min(200, Math.max(5, n));
  };
  const buildDownloadUrl = (ref: string, bunz: number) =>
    `https://rabbitty.me/download?ref=${encodeURIComponent(ref)}&bunz=${bunz}`;
  const [businessLogo, setBusinessLogo] = useState(initialLogo);
  const [selectedTemplateKey, setSelectedTemplateKey] = useState<string>(() => {
    return (
      searchParams?.get('template') ||
      detectNicheKey(initialNicheParam || initialName)
    );
  });
  const initialLine = printPiece
    ? printLineFromPiece
    : searchParams?.get('line') === 'membership'
      ? 'membership'
      : 'rewards';
  const [printLine, setPrintLine] = useState<'rewards' | 'membership'>(initialLine);
  const [membershipMode, setMembershipMode] = useState<'discover' | 'acquire'>(() =>
    searchParams?.get('mode') === 'acquire' ? 'acquire' : 'discover',
  );
  const [activeTab, setActiveTab] = useState<'all' | 'poster' | 'table' | 'cashier' | 'guide'>(
    printPiece ? printTabFromPiece : 'all',
  );
  const [membershipTab, setMembershipTab] = useState<'all' | 'm_table' | 'm_counter' | 'm_flyer' | 'm_sticker'>(
    printPiece ? printMembershipTabFromPiece : 'all',
  );
  // Modo imprenta: fuerza la pieza y evita que un estado de UI cambie el PDF.
  useEffect(() => {
    if (!printMode) return;
    const timer = setTimeout(() => {
      const params = new URLSearchParams(window.location.search);
      const piece = params.get('piece') || '';
      setIsAuthorized(true);
      setPrintLine(piece.startsWith('membership') ? 'membership' : 'rewards');
      const at: 'all' | 'poster' | 'table' | 'cashier' | 'guide' =
        piece === 'rewards_a3'
          ? 'poster'
          : piece === 'rewards_a5'
            ? 'table'
            : piece === 'rewards_a6'
              ? 'cashier'
              : piece === 'rewards_a4'
                ? 'guide'
                : 'all';
      setActiveTab(at);
      const mt: 'all' | 'm_table' | 'm_counter' | 'm_flyer' | 'm_sticker' =
        piece === 'membership_tent'
          ? 'm_table'
          : piece === 'membership_a6'
            ? 'm_counter'
            : piece === 'membership_a4'
              ? 'm_flyer'
              : piece === 'membership_sticker' || piece === 'membership_cr80'
                ? 'm_sticker'
                : 'all';
      setMembershipTab(mt);
      const reward = Number(params.get('reward'));
      if (Number.isFinite(reward)) setRewardPct(reward);
      const mode = params.get('mode');
      setMembershipMode(mode === 'acquire' ? 'acquire' : 'discover');
      const template = params.get('template');
      if (template) setSelectedTemplateKey(template);
      const businessId = params.get('businessId');
      if (businessId) setSelectedBusinessId(businessId);
      const ref = params.get('ref');
      if (ref) setActiveRef(ref);
      const bunz = params.get('bunz');
      if (bunz) setWelcomeBunz(bunz);
    }, 0);
    return () => clearTimeout(timer);
  }, [printMode]);


  // Selector inteligente de negocios de la BD
  const [businesses, setBusinesses] = useState<BusinessItem[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [loadingBusinesses, setLoadingBusinesses] = useState(true);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const currentTemplate = NICHE_TEMPLATES[selectedTemplateKey] || NICHE_TEMPLATES.coffee;

  // ── Datos dinámicos para Rabbitty Membership (leídos de los planes publicados del negocio) ──
  const selectedBusinessObj = businesses.find(
    (b) => (selectedBusinessId && b.id === selectedBusinessId) || b.name.toLowerCase() === businessName.toLowerCase()
  );
  const publishedPlans: PublishedMembershipPlan[] = selectedBusinessObj?.membershipPlans || [];
  const hasRealPublishedPlans = publishedPlans.length > 0;

  // Planes efectivos para renderizar en los impresos (reales de la BD o vista previa adaptada al negocio)
  const effectiveMembershipPlans: PublishedMembershipPlan[] = hasRealPublishedPlans
    ? publishedPlans
    : [
        {
          planId: 'preview-monthly',
          name: 'Miembro Mensual',
          description: `Tu rutina favorita en ${businessName} con beneficios diarios garantizados.`,
          badgeColor: '#E91E63',
          priceFiat: 299,
          currency: 'MXN',
          billingInterval: 'MONTHLY',
          benefitRules: [
            { type: 'INCLUDED_PRODUCT', quotaPerCycle: 1, cycleResetType: 'DAILY' },
            { type: 'DISCOUNT_PCT', quotaPerCycle: 30, cycleResetType: 'MONTHLY', discountPct: 10 },
          ],
        },
        {
          planId: 'preview-quarterly',
          name: 'Club Trimestral',
          description: `Más ahorro y beneficios recurrentes para clientes frecuentes de ${businessName}.`,
          badgeColor: '#A855F7',
          priceFiat: 799,
          currency: 'MXN',
          billingInterval: 'QUARTERLY',
          benefitRules: [
            { type: 'INCLUDED_PRODUCT', quotaPerCycle: 1, cycleResetType: 'DAILY' },
            { type: 'DISCOUNT_PCT', quotaPerCycle: 90, cycleResetType: 'MONTHLY', discountPct: 15 },
          ],
        },
        {
          planId: 'preview-annual',
          name: 'Círculo Anual VIP',
          description: `Acceso total, experiencias exclusivas y prioridad todo el año en ${businessName}.`,
          badgeColor: '#F59E0B',
          priceFiat: 2799,
          currency: 'MXN',
          billingInterval: 'ANNUAL',
          benefitRules: [
            { type: 'INCLUDED_PRODUCT', quotaPerCycle: 1, cycleResetType: 'DAILY' },
            { type: 'DISCOUNT_PCT', quotaPerCycle: 365, cycleResetType: 'MONTHLY', discountPct: 20 },
            { type: 'EVENT_ACCESS', quotaPerCycle: 4, cycleResetType: 'FIXED' },
          ],
        },
      ];

  const INTERVAL_LABELS: Record<string, string> = {
    MONTHLY: '/ mes',
    QUARTERLY: '/ trimestre',
    SEMIANNUAL: '/ semestre',
    ANNUAL: '/ año',
    ONE_TIME: 'pago único',
  };

  const formatBenefitRule = (r: BenefitRuleItem): string => {
    const cycleMap: Record<string, string> = {
      DAILY: 'por día',
      WEEKLY: 'por semana',
      MONTHLY: 'por mes',
      FIXED: 'en tu vigencia',
    };
    const cycle = cycleMap[r.cycleResetType] || 'por ciclo';
    if (r.type === 'INCLUDED_PRODUCT') return `${r.quotaPerCycle} producto${r.quotaPerCycle > 1 ? 's' : ''} incluido${r.quotaPerCycle > 1 ? 's' : ''} ${cycle}`;
    if (r.type === 'DISCOUNT_PCT') return `${r.discountPct ?? 15}% de descuento en consumos elegibles`;
    if (r.type === 'CREDIT_BALANCE') return `$${r.creditBalance ?? r.quotaPerCycle} MXN en saldo promocional ${cycle}`;
    if (r.type === 'EVENT_ACCESS') return `${r.quotaPerCycle} acceso${r.quotaPerCycle > 1 ? 's' : ''} a experiencias y eventos exclusivos`;
    if (r.type === 'BULK_PACK') return `Bolsa de ${r.quotaPerCycle} consumos disponibles ${cycle}`;
    return `Beneficio exclusivo de miembro (${r.quotaPerCycle} ${cycle})`;
  };

  // URL dinámica del QR de membresías (apunta al perfil vivo del negocio, nunca queda obsoleto)
  const membershipQrUrl = `https://app.rabbitty.me/affiliate/${encodeURIComponent(selectedBusinessId || activeRef)}?tab=memberships&mode=${membershipMode}`;

  const generateNeonQrSession = async () => {
    setQrLoading(true);
    setQrStatusMsg('');
    try {
      const res = await fetch('/api/auth/qr-impresos', { method: 'POST' });
      const data = await res.json();
      if (data?.success && data.sessionId && data.qrData) {
        setQrSessionId(data.sessionId);
        try { localStorage.setItem(SESSION_STORAGE_KEY, data.sessionId); } catch {}
        setQrSessionData(data.qrData);
        setQrGateCode(data.gateCode || '');
      } else {
        setQrStatusMsg(data?.error || 'No se pudo generar el QR Neón');
      }
    } catch {
      setQrStatusMsg('Error de red al generar sesión QR Neón');
    } finally {
      setQrLoading(false);
    }
  };

  useEffect(() => {
    if (isAuthorized) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/auth/qr-impresos', { method: 'POST' });
        const data = await res.json();
        if (cancelled) return;
        if (data?.success && data.sessionId && data.qrData) {
          setQrSessionId(data.sessionId);
          try { localStorage.setItem(SESSION_STORAGE_KEY, data.sessionId); } catch {}
          setQrSessionData(data.qrData);
          setQrStatusMsg('');
        } else {
          setQrStatusMsg(data?.error || 'No se pudo generar el QR Neón');
        }
      } catch {
        if (!cancelled) {
          setQrStatusMsg('Error de red al generar sesión QR Neón');
        }
      } finally {
        if (!cancelled) {
          setQrLoading(false);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isAuthorized]);

  // Valida la clave admin guardada contra el servidor (si fue rotada o es vieja, se cierra la sesión).
  useEffect(() => {
    if (printMode) return;
    let stored = '';
    try {
      stored = localStorage.getItem(AUTH_STORAGE_KEY) || '';
    } catch {
      return;
    }
    if (!stored.startsWith('admin:')) return;
    const key = stored.slice(6);
    let cancelled = false;
    fetch('/api/auth/qr-impresos', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'VERIFY_ADMIN_KEY', adminSecret: key }),
    })
      .then((r) => r.json().then((d) => ({ ok: r.ok, d })))
      .then(({ ok, d }) => {
        if (cancelled) return;
        if (!ok || !d?.success) {
          try { localStorage.removeItem(AUTH_STORAGE_KEY); } catch {}
          setAdminKey('');
          setIsAuthorized(false);
          setAuthMode('admin');
        }
      })
      .catch(() => {
        /* sin red: mantener solo si el servidor no respondió; evita logout por error transitorio */
      });
    return () => { cancelled = true; };
  }, [printMode]);

  useEffect(() => {
    if (isAuthorized || !qrSessionId) return;
    const interval = setInterval(async () => {
      try {
        const res = await fetch(`/api/auth/qr-impresos?sessionId=${encodeURIComponent(qrSessionId)}`);
        const data = await res.json();
        if (!data?.success) return;

        if (data.expired) {
          void generateNeonQrSession();
          return;
        }

        if (data.authenticated) {
          if (data.authorized && (data.mode === 'admin' || data.mode === 'affiliate')) {
            const resolvedMode = data.mode as 'admin' | 'affiliate';
            setAuthMode(resolvedMode);
            setAuthUserName(data.user?.name || (resolvedMode === 'admin' ? 'Admin Rabbitty' : 'Afiliado'));
            setShowAuthLoader(true);
            setTimeout(() => setShowAuthLoader(false), 900);

            if (resolvedMode === 'affiliate' && data.business) {
              const b = data.business as BusinessItem;
              setBusinessName(b.name);
              const bunzVal = clampWelcomeBunz(b.welcomeBunz ?? 25);
              setWelcomeBunz(String(bunzVal));
              setActiveRef(b.refCode);
              setSelectedBusinessId(b.id);
              setUrlManuallyEdited(false);
              setAppUrl(buildDownloadUrl(b.refCode, bunzVal));
              setBusinessLogo(b.logoUrl || '/icon_ra.png');
              setRewardPct(b.rewardPercentage || 0);
              setSelectedTemplateKey(detectNicheKey(`${b.category} ${b.name}`));
              try {
                localStorage.setItem(AUTH_STORAGE_KEY, `affiliate_${b.refCode}`);
              } catch {}
            } else {
              // Admin por sesión QR: no guardamos una clave; al recargar se re-valida la sesión QR.
              try {
                localStorage.removeItem(AUTH_STORAGE_KEY);
              } catch {}
            }

            setIsAuthorized(true);
            setShowQrModal(false);
            setAuthError('');
          } else {
            // Es un Rabbitter (cliente regular): denegar acceso y regenerar QR
            setAuthError(
              data.message ||
                '🚫 Tu cuenta es de Rabbitter (Cliente). Este generador es exclusivo para Comercios Afiliados y Administradores.'
            );
            setQrStatusMsg(
              data.message ||
                '🚫 Acceso exclusivo para Afiliados y Administradores (Rabbitters no autorizados).'
            );
            void generateNeonQrSession();
          }
        }
      } catch {
        // continuar sondeando
      }
    }, 2200);

    return () => clearInterval(interval);
  }, [isAuthorized, qrSessionId]);

  useEffect(() => {
    fetch('/api/affiliates')
      .then((res) => res.json())
      .then((data) => {
        if (data?.success && Array.isArray(data.businesses)) {
          setBusinesses(data.businesses);
          if (typeof data.welcomeBonusActive === 'boolean') setWelcomeBonusActive(data.welcomeBonusActive);
          // Si vino businessId en URL, o estamos con el negocio inicial, auto-asignar los datos del negocio registrado
          const match = data.businesses.find((b: BusinessItem) => 
            (initialBusinessId && b.id === initialBusinessId) ||
            b.name.toLowerCase() === initialName.toLowerCase() || 
            b.refCode?.toLowerCase() === initialRef.toLowerCase()
          );
          if (match) {
            setSelectedBusinessId(match.id);
            setBusinessName(match.name);
            setActiveRef(match.refCode);
            if (!initialLogo && match.logoUrl) {
              setBusinessLogo(match.logoUrl);
            }
            if (!initialNicheParam) {
              setSelectedTemplateKey(detectNicheKey(`${match.category || ''} ${match.name}`));
            }
          }
        }
      })
      .catch((err) => console.error('Error cargando afiliados:', err))
      .finally(() => setLoadingBusinesses(false));
  }, [initialBusinessId, initialLogo, initialName, initialRef, initialNicheParam]);

  // 🔒 Temp con scope: fijar SU negocio cuando la lista carga
  useEffect(() => {
    if (authMode !== 'temp' || businesses.length === 0) return;

    if (tempScopeBusinessId) {
      const mine = businesses.find((b) => b.id === tempScopeBusinessId);
      if (mine && selectedBusinessId !== mine.id) {
        const t = setTimeout(() => {
          setBusinessName(mine.name);
          setActiveRef(mine.refCode);
          setSelectedBusinessId(mine.id);
          setUrlManuallyEdited(false);
          const bunzVal = clampWelcomeBunz(mine.welcomeBunz ?? 25);
          setWelcomeBunz(String(bunzVal));
          setAppUrl(buildDownloadUrl(mine.refCode, bunzVal));
          setBusinessLogo(mine.logoUrl || '/icon_ra.png');
          setSelectedTemplateKey(detectNicheKey(`${mine.category || ''} ${mine.name}`));
        }, 0);
        return () => clearTimeout(t);
      }
    } else if (!selectedBusinessId) {
      // Temp global (sin scope de un solo negocio): inicializar con el que haga match o el primer afiliado
      const target = businesses.find((b) => 
        b.name.toLowerCase() === initialName.toLowerCase() || 
        b.refCode?.toLowerCase() === initialRef.toLowerCase()
      ) || businesses[0];
      if (target) {
        const t = setTimeout(() => {
          setBusinessName(target.name);
          setActiveRef(target.refCode);
          setSelectedBusinessId(target.id);
          setUrlManuallyEdited(false);
          const bunzVal = clampWelcomeBunz(target.welcomeBunz ?? 25);
          setWelcomeBunz(String(bunzVal));
          setAppUrl(buildDownloadUrl(target.refCode, bunzVal));
          setBusinessLogo(target.logoUrl || '/icon_ra.png');
          setSelectedTemplateKey(detectNicheKey(`${target.category || ''} ${target.name}`));
        }, 0);
        return () => clearTimeout(t);
      }
    }
  }, [authMode, tempScopeBusinessId, businesses, selectedBusinessId, initialName, initialRef]);

  // Cerrar dropdown al hacer click fuera
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsDropdownOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSelectBusiness = (b: BusinessItem) => {
    setBusinessName(b.name);
    const bunzVal = clampWelcomeBunz(b.welcomeBunz ?? 25);
    setWelcomeBunz(String(bunzVal));
    setActiveRef(b.refCode);
    setSelectedBusinessId(b.id);
    setUrlManuallyEdited(false);
    setAppUrl(buildDownloadUrl(b.refCode, bunzVal));
    setBusinessLogo(b.logoUrl || '/icon_ra.png');
    setRewardPct(b.rewardPercentage || 0);
    const detected = detectNicheKey(`${b.category} ${b.name}`);
    setSelectedTemplateKey(detected);
    setIsDropdownOpen(false);
    setSearchQuery('');
  };

  // ── Sincronización Bono de Bienvenida ↔ URL del QR (y persistencia por tenant) ──
  const persistTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (urlManuallyEdited) return;
    const bunz = clampWelcomeBunz(welcomeBunz);
    const t = setTimeout(() => {
      setAppUrl((prev) => {
        // Solo regenerar si la URL actual es la autogenerada (el usuario no la editó a mano)
        if (prev.startsWith('https://rabbitty.me/download?ref=')) {
          return buildDownloadUrl(activeRef, bunz);
        }
        return prev;
      });
    }, 0);
    return () => clearTimeout(t);
  }, [welcomeBunz, activeRef, urlManuallyEdited]);

  useEffect(() => {
    if (!selectedBusinessId) return;
    if (!isAuthorized) return; // no intentar persistir antes de autenticar
    if (authMode === 'temp') return; // acceso temporal: solo vista/impresión
    if (authMode === 'admin' && !adminKey && !qrSessionId) return;
    const bunz = clampWelcomeBunz(welcomeBunz);
    if (persistTimer.current) clearTimeout(persistTimer.current);
    persistTimer.current = setTimeout(() => {
      fetch('/api/auth/qr-impresos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'SET_WELCOME_BUNZ',
          sessionId: qrSessionId || '',
          businessId: selectedBusinessId,
          bunz,
          ...(authMode === 'admin' && adminKey ? { adminSecret: adminKey } : {}),
        }),
      })
        .then((r) => r.json())
        .then((d) => {
          if (!d?.success) console.warn('[impresos] bono no persistido:', d?.error);
        })
        .catch(() => {});
    }, 900);
    return () => { if (persistTimer.current) clearTimeout(persistTimer.current); };
  }, [welcomeBunz, selectedBusinessId, isAuthorized, authMode, adminKey, qrSessionId]);

  // 🔒 Lock del selector: afiliados y accesos temporales con scope solo ven SU negocio
  const selectorLocked = authMode === 'affiliate' || (authMode === 'temp' && Boolean(tempScopeBusinessId));
  const filteredBusinesses = businesses.filter((b) =>
    b.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    b.category.toLowerCase().includes(searchQuery.toLowerCase()) ||
    b.address.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const printAccessCode = (() => {
    if (authMode === 'admin') return adminKey;
    if (authMode === 'temp') {
      try {
        const stored = localStorage.getItem(AUTH_STORAGE_KEY) || '';
        if (stored.startsWith('temp:')) {
          const parts = stored.split(':');
          // La expiración la valida el servidor; aquí solo se reenvía el código.
          return parts[1] || '';
        }
      } catch {}
    }
    return '';
  })();

  const buildPdfHref = (piece: string) => {
    const params = new URLSearchParams({
      piece,
      businessId: selectedBusinessId || activeRef || businessName,
      bunz: String(welcomeBunz),
      reward: String(Math.round(rewardPct)),
      template: selectedTemplateKey,
      mode: membershipMode,
    });
    if (printAccessCode) params.set('access', printAccessCode);
    else if (activeRef) params.set('ref', activeRef);
    return `/api/impresos/pdf?${params.toString()}`;
  };

  // Botones de descarga dentro del header de cada pieza: solo su PDF + la guía.
  const renderPieceDownloads = (
    pieces: ReadonlyArray<{ id: string; label: string }>,
  ) => (
    <div className="flex flex-wrap items-center justify-end gap-1.5">
      {pieces.map((piece) => (
        <a
          key={piece.id}
          href={buildPdfHref(piece.id)}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-400/40 bg-emerald-400/10 px-2.5 py-1 text-[10px] font-black uppercase tracking-wide text-emerald-200 no-underline transition-colors hover:border-emerald-300/70 hover:bg-emerald-400/20"
        >
          <Download className="h-3 w-3" />
          {piece.label}
        </a>
      ))}
      <a
        href={buildPdfHref('guia_imprenta')}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900/80 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-zinc-300 no-underline transition-colors hover:border-zinc-500 hover:text-white"
      >
        <FileText className="h-3 w-3" />
        Guía
      </a>
    </div>
  );

  // Helper para renderizar insignia o logo del afiliado con fallback elegante al logo de Ra
  const renderAffiliateBadge = (size: 'sm' | 'md' | 'lg' = 'md', dark = true) => {
    const sizeClasses = {
      sm: 'h-8 px-3 text-xs gap-2',
      md: 'h-11 px-3.5 text-sm gap-2.5',
      lg: 'h-14 px-4 text-base gap-3'
    };

    const logoSizes = {
      sm: 'w-6 h-6 max-h-6',
      md: 'w-8 h-8 max-h-8',
      lg: 'w-10 h-10 max-h-10'
    };

    const effectiveLogo = businessLogo || '/icon_ra.png';

    return (
      <div 
        className={`flex items-center rounded-2xl border transition-all ${
          dark 
            ? 'bg-zinc-900/95 border-zinc-700/80 text-white shadow-lg shadow-black/40' 
            : 'bg-white border-zinc-200 text-black shadow-sm'
        } ${sizeClasses[size]}`}
      >
        {/* Contenedor del logo con fondo contrastante para logos transparentes u oscuros */}
        <div className={`rounded-xl flex items-center justify-center p-0.5 shrink-0 overflow-hidden ${dark ? 'bg-white/10' : 'bg-zinc-100'} ${logoSizes[size]}`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img 
            src={effectiveLogo} 
            alt={businessName} 
            className="w-full h-full object-contain rounded-lg"
            onError={(e) => {
              // Si falla la imagen externa, hacer fallback inmediato al Ra de Rabbitty
              if (e.currentTarget.src !== window.location.origin + '/icon_ra.png') {
                e.currentTarget.src = '/icon_ra.png';
              }
            }}
          />
        </div>
        <span className="font-black whitespace-nowrap tracking-tight">{businessName}</span>
      </div>
    );
  };

  const handleUnlock = async (e: React.FormEvent) => {
      e.preventDefault();
      const clean = authCodeInput.trim();

      // Código temporal (24h) — validado server-side
      if (/^[A-Z0-9]{8}$/i.test(clean)) {
        try {
          const res = await fetch('/api/auth/qr-impresos', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'REDEEM_TEMP_CODE', code: clean.toUpperCase() }),
          });
          const d = await res.json();
          if (d?.success) {
            localStorage.setItem(AUTH_STORAGE_KEY, `temp:${clean.toUpperCase()}:${new Date(d.expiresAt).getTime()}`);
            setAuthMode('temp');
            setTempAccessInfo({ label: d.label || 'Invitado', expiresAt: d.expiresAt });
            setTempScopeBusinessId(d.scopeBusinessId ?? null);
            setIsAuthorized(true);
            setAuthError('');
            return;
          }
          setAuthError(d?.error || 'Código inválido o expirado');
          return;
        } catch {
          setAuthError('Error de red al validar el código');
          return;
        }
      }

      // Clave de Admin validada server-side (sin secreto en el bundle)
      try {
        const res = await fetch('/api/auth/qr-impresos', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'VERIFY_ADMIN_KEY', adminSecret: clean }),
        });
        const d = await res.json();
        if (res.ok && d?.success) {
          setAdminKey(clean);
          try {
            localStorage.setItem(AUTH_STORAGE_KEY, `admin:${clean}`);
          } catch {}
          setAuthMode('admin');
          setIsAuthorized(true);
          setAuthError('');
          return;
        }
      } catch {
        setAuthError('Error de red al validar la clave de Admin');
        return;
      }

      // Afiliados: SOLO vía escaneo QR con prueba de propiedad (sin atajos)
      setAuthError('Clave incorrecta. Usa tu clave de Admin, un código de acceso temporal, o escanea el QR con la App Rabbitty.');
    };

    if (!isAuthorized) {
    if (showAuthLoader) {
      return (
        <div className="min-h-screen bg-[#09090B] text-zinc-100 flex flex-col items-center justify-center p-6 relative overflow-hidden">
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-96 h-96 bg-pink-500/10 rounded-full blur-3xl pointer-events-none" />
          <RabbittyLoader message="Acceso confirmado — abriendo…" codeData={qrSessionData} />
        </div>
      );
    }
      return (
        <div className="min-h-screen bg-[#09090B] text-zinc-100 flex flex-col items-center justify-center p-6 relative overflow-hidden">
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-96 h-96 bg-pink-500/10 rounded-full blur-3xl pointer-events-none" />

          <div className="relative z-10 w-full max-w-2xl bg-zinc-900/90 border border-zinc-800 rounded-3xl p-8 backdrop-blur-xl shadow-2xl grid grid-cols-1 md:grid-cols-2 gap-8 items-center">
            {/* COLUMNA IZQUIERDA: ESCANEO QR NEÓN CON APP RABBITTY */}
            <div className="flex flex-col items-center text-center border-b md:border-b-0 md:border-r border-zinc-800 pb-6 md:pb-0 md:pr-6">
              <span className="text-[10px] font-black uppercase tracking-widest text-pink-400 px-3 py-1 rounded-full bg-pink-500/10 border border-pink-500/20 inline-flex items-center gap-1.5 mb-3">
                <Sparkles className="w-3 h-3" /> QR Neón · Afiliados
              </span>
              <h2 className="text-lg font-black text-white">Escanea con tu App Rabbitty</h2>
              <p className="text-[11px] text-zinc-400 mt-1 mb-4 leading-relaxed">
                Abre tu App de <strong className="text-white">Rabbitty</strong> (Escáner o Cámara). Acceso exclusivo para <strong className="text-pink-400">Negocios Afiliados</strong>.
              </p>

              <div className="relative flex items-center justify-center my-1">
                {qrSessionData && !qrLoading ? (
                  <div className="flex flex-col items-center gap-2">
                    <QRDiscovery
                      value={qrSessionData}
                      variant="affiliate"
                      size={230}
                      revealMode="discovery"
                      surfaceKey="impresos-gate"
                    />
                    {qrGateCode && (
                      <p className="text-xs text-zinc-400 text-center leading-snug">
                        Escanea el <b className="text-white">QR cuadrado</b> con la cámara del iPhone → se abre la App y autoriza.<br />
                        ¿Ya dentro de la App? <b className="text-white">Escáner → código manual</b>:{' '}
                        <b className="text-pink-400 font-mono tracking-[2px]">{qrGateCode}</b>
                      </p>
                    )}
                  </div>
                ) : (
                  <div className="w-56 h-56 rounded-4xl bg-[#110520] border-2 border-pink-500/40 flex flex-col items-center justify-center gap-3 p-4">
                    <RefreshCw className="w-7 h-7 text-pink-400 animate-spin" />
                    <span className="text-xs font-bold text-zinc-300">Generando QR Neón...</span>
                  </div>
                )}
              </div>

              <div className="mt-3 flex items-center gap-2 text-[11px] text-emerald-400 font-mono">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                <span>Esperando escaneo en vivo...</span>
                <button
                  type="button"
                  onClick={() => void generateNeonQrSession()}
                  className="text-zinc-400 hover:text-white ml-1 cursor-pointer"
                  title="Regenerar código QR Neón"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                </button>
              </div>

              {qrStatusMsg && (
                <p className="text-[11px] text-rose-400 font-semibold mt-2 bg-rose-500/10 border border-rose-500/20 rounded-xl px-3 py-2">
                  {qrStatusMsg}
                </p>
              )}
            </div>

            {/* COLUMNA DERECHA: ACCESO POR CLAVE O REFCODE */}
            <div className="flex flex-col justify-center">
              <div className="flex items-center gap-3 mb-4">
                <div className="flex items-center justify-center w-11 h-11 rounded-2xl bg-pink-500/10 border border-pink-500/20 text-pink-400 shrink-0">
                  <Lock className="w-5 h-5" />
                </div>
                <div>
                  <h1 className="text-xl font-black tracking-tight text-white">
                    Kit de Materiales Impresos
                  </h1>
                  <p className="text-[11px] text-zinc-400">
                    Habladores de mesa, carteles A3 y señalética POS
                  </p>
                </div>
              </div>

              <form onSubmit={handleUnlock} className="space-y-4">
                <div>
                  <label className="block text-[11px] font-bold text-zinc-400 mb-1.5 uppercase tracking-wider">
                    Clave Admin o Código de Acceso (24h)
                  </label>
                  <div className="relative">
                    <KeyRound className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500" />
                    <input
                      type="password"
                      placeholder="Código temporal (8 caracteres) o Clave Admin"
                      value={authCodeInput}
                      onChange={(e) => setAuthCodeInput(e.target.value)}
                      className="w-full bg-black/60 border border-zinc-800 focus:border-pink-500 focus:ring-1 focus:ring-pink-500 rounded-xl pl-10 pr-4 py-3 text-sm text-white placeholder-zinc-600 outline-none transition-all"
                    />
                  </div>
                  {authError && (
                    <p className="text-xs text-rose-400 mt-2 font-medium">{authError}</p>
                  )}
                </div>

                <button
                  type="submit"
                  className="w-full bg-linear-to-r from-pink-500 to-rose-600 hover:from-pink-600 hover:to-rose-700 text-white font-black text-sm py-3 rounded-xl shadow-lg shadow-pink-500/20 active:scale-[0.98] transition-all cursor-pointer"
                >
                  Acceder con Clave
                </button>
              </form>

              <div className="mt-6 pt-5 border-t border-zinc-800/80 flex items-center justify-between text-xs text-zinc-500">
                <Link href="/" className="hover:text-zinc-300 transition-colors">
                  ← Volver al inicio
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    setShowQrModal(true);
                    if (!qrSessionData) void generateNeonQrSession();
                  }}
                  className="flex items-center gap-1.5 text-pink-400 hover:text-pink-300 font-bold transition-colors cursor-pointer"
                >
                  <QrCode className="w-3.5 h-3.5" /> Ampliar QR Neón
                </button>
              </div>
            </div>
          </div>

          {/* Modal de QR Neón Ampliado */}
          {showQrModal && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
              <div className="bg-zinc-900 border border-zinc-800 rounded-3xl p-6 max-w-sm w-full text-center relative shadow-2xl">
                <button
                  type="button"
                  onClick={() => setShowQrModal(false)}
                  className="absolute top-4 right-4 text-zinc-400 hover:text-white cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
                <div className="w-12 h-12 rounded-2xl bg-pink-500/10 border border-pink-500/20 text-pink-400 flex items-center justify-center mx-auto mb-3">
                  <QrCode className="w-6 h-6" />
                </div>
                <h3 className="text-lg font-black text-white">Acceso QR Neón Rabbitty</h3>
                <p className="text-xs text-zinc-400 mt-1 mb-4">
                  Escanea con el lector de tu App Rabbitty. Válido únicamente para <strong className="text-white">Afiliados</strong>.
                </p>
                <div className="inline-block mb-4 pt-6">
                  {qrSessionData && !qrLoading ? (
                    <QRDiscovery
                      value={qrSessionData}
                      variant="affiliate"
                      size={210}
                      revealMode="discovery"
                      surfaceKey="impresos-gate-modal"
                    />
                  ) : (
                    <div className="w-60 h-60 rounded-4xl bg-[#110520] border-2 border-pink-500/40 flex flex-col items-center justify-center gap-3 p-4">
                      <RefreshCw className="w-7 h-7 text-pink-400 animate-spin" />
                      <span className="text-xs font-bold text-zinc-300">Sincronizando QR Neón...</span>
                    </div>
                  )}
                </div>
                {qrStatusMsg && (
                  <p className="text-xs text-rose-400 mb-3 font-medium">{qrStatusMsg}</p>
                )}
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => void generateNeonQrSession()}
                    className="w-full py-2.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" /> Actualizar Código QR
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      );
    }

  // Carpa: precio y beneficio del primer plan publicado (sin inventar $0).
  const tentPlan = effectiveMembershipPlans[0];
  const tentPriceLabel = tentPlan
    ? tentPlan.priceFiat > 0
      ? `Desde $${tentPlan.priceFiat.toLocaleString()} ${tentPlan.currency} · ${
          INTERVAL_LABELS[tentPlan.billingInterval || 'MONTHLY']
        }`
      : `Plan ${tentPlan.name}`
    : 'Consulta los planes vigentes';
  const tentBenefitLabel = formatBenefitRule(
    tentPlan?.benefitRules?.[0] || {
      type: 'INCLUDED_PRODUCT',
      quotaPerCycle: 1,
      cycleResetType: 'MONTHLY',
    },
  );

  const printPage = printSpec ? { width: printSpec.trimW, height: printSpec.trimH } : null;
  const printDesign = printSpec ? PRINT_DESIGN[printSpec.id] : null;
  const printZoom =
    printSpec && printDesign
      ? Math.min(
          (printSpec.trimW * 96) / 25.4 / printDesign.w,
          (printSpec.trimH * 96) / 25.4 / printDesign.h,
        )
      : 1;

  return (
    <div
      className={`min-h-screen bg-[#09090B] text-zinc-100 selection:bg-pink-500 selection:text-white ${printMode ? 'print-mode' : ''}`}
      data-print-ready={printMode && !loadingBusinesses ? '1' : undefined}
    >
      {/* BARRA SUPERIOR DE CONTROL (No imprimible) */}
      <header className="print:hidden sticky top-0 z-40 backdrop-blur-xl bg-black/85 border-b border-zinc-800 px-6 py-2.5">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
          {/* LADO IZQUIERDO: Marca + Kit en Fila 1; Pills compactas en Fila 2 */}
          <div className="flex flex-col gap-1 min-w-0">
            <div className="flex items-center gap-2">
              <Link href="/" className="flex items-center gap-2 group shrink-0">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/logo_conejo.png" alt="Rabbitty" className="w-7 h-7 object-contain transition-transform group-hover:scale-110" />
                <span className="font-black text-lg tracking-tight text-white">RABBITTY</span>
              </Link>
              <span className="text-zinc-600 font-mono text-xs">/</span>
              <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-pink-500/10 text-pink-400 border border-pink-500/20 flex items-center gap-1.5 shrink-0">
                <Sparkles className="w-3.5 h-3.5 text-pink-400" /> Kit Impresos Piloto Oficial
              </span>
            </div>

            {/* Fila 2: Pills secundarias más pequeñas */}
            <div className="flex items-center gap-1.5 pl-0.5">
              <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-zinc-900 border border-zinc-700 text-zinc-300 shrink-0">
                {authMode === 'admin' ? `✅ Acceso autorizado${authUserName ? ` · ${authUserName}` : ''}` : authMode === 'temp' ? `⏳ Acceso temporal · ${tempAccessInfo?.label ?? 'Invitado'}` : `🏪 Afiliado · ${businessName}`}
              </span>

              {/* Si es invitado temporal, mostrar el negocio activo y switcher si tiene acceso global */}
              {authMode === 'temp' && (
                !tempScopeBusinessId && businesses.length > 1 ? (
                  <div className="relative inline-flex items-center shrink-0">
                    <select
                      value={selectedBusinessId || ''}
                      onChange={(e) => {
                        const found = businesses.find((b) => b.id === e.target.value);
                        if (found) handleSelectBusiness(found);
                      }}
                      className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-pink-500/10 text-pink-300 border border-pink-500/25 hover:bg-pink-500/20 transition-all cursor-pointer appearance-none pr-5 focus:outline-none"
                      title="Cambiar negocio a imprimir"
                    >
                      {businesses.map((b) => (
                        <option key={b.id} value={b.id} className="bg-zinc-900 text-white">
                          🏪 {b.name}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="w-2.5 h-2.5 text-pink-400 absolute right-1.5 pointer-events-none" />
                  </div>
                ) : (
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-pink-500/10 border border-pink-500/20 text-pink-300 shrink-0">
                    🏪 {businessName}
                  </span>
                )
              )}

              {(authMode === 'admin' || authMode === 'affiliate') && (
                <button
                  type="button"
                  onClick={() => setShowTempForm(true)}
                  className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-sky-500/10 text-sky-400 border border-sky-500/25 hover:bg-sky-500/20 transition-all cursor-pointer flex items-center gap-1 shrink-0"
                  title="Generar acceso temporal de 24 horas"
                >
                  <KeyRound className="w-2.5 h-2.5" />
                  <span>🔑 Acceso temporal (24h)</span>
                </button>
              )}
            </div>
          </div>

          {/* LADO DERECHO: Tabs de formato + Imprimir + Salir alineados a la derecha */}
          <div className="flex items-center gap-2.5 shrink-0 ml-auto flex-wrap justify-end">
            {printLine === 'rewards' ? (
              <div className="flex items-center bg-zinc-900 border border-zinc-800 rounded-xl p-1 text-xs font-medium">
                <button 
                  type="button"
                  onClick={() => setActiveTab('all')}
                  className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${activeTab === 'all' ? 'bg-zinc-800 text-white font-bold' : 'text-zinc-400 hover:text-white'}`}
                >
                  Todos
                </button>
                <button 
                  type="button"
                  onClick={() => setActiveTab('poster')}
                  className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${activeTab === 'poster' ? 'bg-zinc-800 text-white font-bold' : 'text-zinc-400 hover:text-white'}`}
                >
                  A3 Cartel
                </button>
                <button 
                  type="button"
                  onClick={() => setActiveTab('table')}
                  className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${activeTab === 'table' ? 'bg-zinc-800 text-white font-bold' : 'text-zinc-400 hover:text-white'}`}
                >
                  A5 Mesas
                </button>
                <button 
                  type="button"
                  onClick={() => setActiveTab('cashier')}
                  className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${activeTab === 'cashier' ? 'bg-zinc-800 text-white font-bold' : 'text-zinc-400 hover:text-white'}`}
                >
                  A6 Caja
                </button>
                <button 
                  type="button"
                  onClick={() => setActiveTab('guide')}
                  className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${activeTab === 'guide' ? 'bg-zinc-800 text-white font-bold' : 'text-zinc-400 hover:text-white'}`}
                >
                  Hoja Afiliado
                </button>
              </div>
            ) : (
              <div className="flex items-center bg-zinc-900 border border-zinc-800 rounded-xl p-1 text-xs font-medium">
                <button
                  type="button"
                  onClick={() => setMembershipTab('all')}
                  className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${membershipTab === 'all' ? 'bg-zinc-800 text-white font-bold' : 'text-zinc-400 hover:text-white'}`}
                >
                  Todos
                </button>
                <button
                  type="button"
                  onClick={() => setMembershipTab('m_table')}
                  className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${membershipTab === 'm_table' ? 'bg-zinc-800 text-white font-bold' : 'text-zinc-400 hover:text-white'}`}
                >
                  A5 Mesa
                </button>
                <button
                  type="button"
                  onClick={() => setMembershipTab('m_counter')}
                  className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${membershipTab === 'm_counter' ? 'bg-zinc-800 text-white font-bold' : 'text-zinc-400 hover:text-white'}`}
                >
                  A6 Mostrador
                </button>
                <button
                  type="button"
                  onClick={() => setMembershipTab('m_flyer')}
                  className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${membershipTab === 'm_flyer' ? 'bg-zinc-800 text-white font-bold' : 'text-zinc-400 hover:text-white'}`}
                >
                  A4 Flyer Planes
                </button>
                <button
                  type="button"
                  onClick={() => setMembershipTab('m_sticker')}
                  className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${membershipTab === 'm_sticker' ? 'bg-zinc-800 text-white font-bold' : 'text-zinc-400 hover:text-white'}`}
                >
                  Sticker & Tarjeta
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => document.getElementById('pdfs-imprenta')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
              className="flex items-center gap-2 bg-linear-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 text-white font-black text-xs sm:text-sm px-4 py-2 rounded-xl shadow-lg shadow-emerald-500/25 transition-all active:scale-95 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>Descargar PDFs</span>
            </button>

            <button
              type="button"
              onClick={() => {
                try {
                  localStorage.removeItem(AUTH_STORAGE_KEY);
                } catch {}
                setIsAuthorized(false);
              }}
              className="flex items-center gap-1.5 bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-300 hover:text-white font-bold text-xs px-3 py-2 rounded-xl transition-colors cursor-pointer"
              title="Cerrar sesión / Probar escaneo QR Neón"
            >
              <LogOut className="w-3.5 h-3.5 text-pink-400" />
              <span className="hidden sm:inline">Salir</span>
            </button>
          </div>
        </div>
      </header>

      {/* MODAL DE ACCESO TEMPORAL (24H) */}
      {showTempForm && (authMode === 'admin' || authMode === 'affiliate') && (
        <div 
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200"
          onClick={() => setShowTempForm(false)}
        >
          <div 
            className="bg-zinc-950 border border-zinc-800 rounded-3xl p-6 max-w-lg w-full relative shadow-2xl shadow-sky-950/40 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-zinc-800/80 pb-3">
              <div className="flex items-center gap-2.5">
                <span className="p-2 rounded-xl bg-sky-500/10 text-sky-400 border border-sky-500/20">
                  <KeyRound className="w-4 h-4" />
                </span>
                <div>
                  <h3 className="text-sm font-black text-white">Generar Acceso Temporal (24h)</h3>
                  <p className="text-[11px] text-zinc-400">
                    {authMode === 'affiliate' ? `Acceso limitado a ${businessName}` : 'Crea un pase temporal de 24 horas para impresores o marketing'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowTempForm(false)}
                className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 pt-1">
              <div>
                <label className="block text-[11px] font-bold text-zinc-400 uppercase tracking-wider mb-1">
                  Nombre o Destinatario
                </label>
                <input
                  value={tempLabel}
                  onChange={(e) => setTempLabel(e.target.value)}
                  placeholder="Ej: Imprenta Rápida, Diseñador, Juan Pérez..."
                  className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-sky-500"
                  autoFocus
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-zinc-400 uppercase tracking-wider mb-1">
                  Alcance / Negocio visible
                </label>
                {authMode === 'admin' ? (
                  <select
                    value={tempScopePick}
                    onChange={(e) => setTempScopePick(e.target.value)}
                    className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-sky-500 cursor-pointer"
                  >
                    <option value="ALL">👁️ Ver todos los negocios (Full Access)</option>
                    {businesses.map((b) => (
                      <option key={b.id} value={b.id}>🏪 Solo {b.name}</option>
                    ))}
                  </select>
                ) : (
                  <div className="bg-zinc-900/60 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-xs text-zinc-300 flex items-center justify-between">
                    <span>🏪 {businessName}</span>
                    <span className="text-[10px] text-zinc-500 font-mono">(fijo)</span>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={async () => {
                  if (!tempLabel.trim()) { window.alert('Pon para quién es el acceso'); return; }
                  try {
                    const res = await fetch('/api/auth/qr-impresos', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({
                        action: 'GENERATE_TEMP_CODE',
                        sessionId: qrSessionId || '',
                        label: tempLabel.trim(),
                        ...(authMode === 'admin' && adminKey ? { adminSecret: adminKey } : {}),
                        ...(authMode === 'admin' && tempScopePick !== 'ALL' ? { businessId: tempScopePick } : {}),
                      }),
                    });
                    const d = await res.json();
                    if (d?.success) {
                      setTempGenerated({ code: d.code, url: d.url, expiresAt: d.expiresAt, scopeName: d.scopeName });
                      navigator.clipboard.writeText(d.url).catch(() => {});
                    } else {
                      window.alert(d?.error || 'No se pudo generar el acceso');
                    }
                  } catch {
                    window.alert('Error de red al generar el acceso');
                  }
                }}
                className="w-full py-2.5 rounded-xl bg-linear-to-r from-sky-500 to-indigo-600 hover:from-sky-400 hover:to-indigo-500 text-white text-xs font-black cursor-pointer shadow-lg shadow-sky-500/20 transition-all active:scale-[0.99] flex items-center justify-center gap-2"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>⚡ Generar Código de 24 Horas</span>
              </button>

              {tempGenerated && (
                <div className="p-3.5 rounded-2xl bg-sky-500/10 border border-sky-500/30 space-y-2 mt-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-sky-400">Código de Acceso Activo</span>
                    <span className="text-[10px] text-zinc-400">Válido 24 horas</span>
                  </div>
                  <div className="flex items-center justify-between bg-black/60 rounded-xl px-3 py-2 border border-sky-500/20">
                    <span className="text-base font-mono font-black text-emerald-400 tracking-[3px]">{tempGenerated.code}</span>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(tempGenerated.url || tempGenerated.code).catch(() => {});
                        window.alert('¡Enlace y código copiados al portapapeles!');
                      }}
                      className="text-[10px] font-bold px-2.5 py-1 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 text-sky-300 transition-colors cursor-pointer"
                    >
                      Copiar Enlace
                    </button>
                  </div>
                  <p className="text-[10px] text-zinc-400 break-all">
                    {tempGenerated.url} · {tempGenerated.scopeName ? `Alcance: ${tempGenerated.scopeName}` : 'Todos los negocios'}
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* PANEL DE PERSONALIZACIÓN Y SELECCIÓN DE TEMPLATE (Solo visible para Admin y Afiliados; oculto para Invitados) */}
      {authMode !== 'temp' && (
        <section className="print:hidden border-b border-zinc-900 bg-zinc-950/70 py-6 px-6">
        <div className="max-w-7xl mx-auto space-y-4">
          <div className="bg-zinc-900/80 border border-zinc-800/80 rounded-2xl p-5 shadow-2xl backdrop-blur-md">
            <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 mb-4">
              <div>
                <h1 className="text-lg font-black tracking-tight text-white flex items-center gap-2">
                  <Sparkles className="w-5 h-5 text-pink-500" />
                  Generador de Materiales Físicos en Punto de Venta
                </h1>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Elige tu negocio afiliado, la plantilla de copy curada para tu nicho de mercado y posiciona tu logotipo estratégico.
                </p>
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-3 pb-4 border-b border-zinc-800/60">
                <button
                  type="button"
                  onClick={() => setPermanentMode((v) => !v)}
                  className={`text-[11px] font-bold px-3 py-1.5 rounded-full border transition-all cursor-pointer ${
                    permanentMode
                      ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                      : 'bg-white/5 text-zinc-400 border-zinc-700 hover:bg-white/10'
                  }`}
                  title="Fuerza TODAS las piezas en versión evergreen (sin cifras) — señalética de larga duración"
                >
                  {permanentMode ? '🌿 Modo permanente activo' : '🌿 Modo permanente (sin cifras)'}
                </button>

                {/* A3/A6: elegir REWARD (con %) o EVERGREEN */}
                <div className="flex items-center gap-2 text-[11px] text-zinc-400">
                  <span className="font-bold uppercase tracking-wider">A3 Vidriera:</span>
                  <select
                    value={pieceModeOverrides.poster ?? 'evergreen'}
                    onChange={(e) => setPieceModeOverrides((p) => ({ ...p, poster: e.target.value as PiecePolicy }))}
                    className="bg-black border border-zinc-800 rounded-lg px-2 py-1 text-[10px] text-white cursor-pointer focus:outline-none"
                  >
                    <option value="evergreen">🌿 Sin cifras (durable)</option>
                    <option value="reward">📊 Con %{Math.round(rewardPct)} (garantizado)</option>
                  </select>
                </div>
                <div className="flex items-center gap-2 text-[11px] text-zinc-400">
                  <span className="font-bold uppercase tracking-wider">A6 Caja:</span>
                  <select
                    value={pieceModeOverrides.cashier ?? 'evergreen'}
                    onChange={(e) => setPieceModeOverrides((p) => ({ ...p, cashier: e.target.value as PiecePolicy }))}
                    className="bg-black border border-zinc-800 rounded-lg px-2 py-1 text-[10px] text-white cursor-pointer focus:outline-none"
                  >
                    <option value="evergreen">🌿 Sin cifras (durable)</option>
                    <option value="reward">📊 Con %{Math.round(rewardPct)} (garantizado)</option>
                  </select>
                </div>

                {bunzDirty && (
                  <span className="text-[11px] font-bold text-amber-400 bg-amber-500/10 border border-amber-500/30 px-2.5 py-1 rounded-full">
                    ⚠️ Cambiar el bono obsoleta: A5 frontal + A4 — reimprímelas o activa Modo permanente
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-mono text-zinc-400 bg-zinc-800/60 px-2.5 py-1 rounded-md border border-zinc-700/50">
                  Piloto Rabbitty 2026
                </span>
              </div>
            </div>

            {/* Smart Business Selector */}
            <div className="mb-4 pt-2 border-t border-zinc-800 relative" ref={dropdownRef}>
              <label className="text-[11px] font-bold text-pink-400 uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
                <Building2 className="w-3.5 h-3.5" /> {selectorLocked ? 'Tu Negocio Afiliado' : '1. Seleccionar Negocio Afiliado de la Red'}
              </label>
              <div className="relative">
                <button
                  type="button"
                  onClick={() => { if (!selectorLocked) setIsDropdownOpen(!isDropdownOpen); }}
                  disabled={selectorLocked}
                  className={`w-full bg-black border border-zinc-800 rounded-xl px-4 py-2.5 text-sm text-left flex items-center justify-between text-white transition-colors ${selectorLocked ? 'opacity-70 cursor-not-allowed' : 'hover:border-pink-500/50 cursor-pointer'}`}
                >
                  <div className="flex items-center gap-3">
                    {businessLogo ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img src={businessLogo} alt={businessName} className="w-6 h-6 rounded-md object-contain bg-zinc-900 border border-zinc-800" />
                    ) : (
                      <span className="w-2.5 h-2.5 rounded-full bg-pink-500" />
                    )}
                    <span className="font-bold text-white">{businessName}</span>
                    <span className="text-xs text-zinc-500 font-mono">({currentTemplate.label})</span>
                  </div>
                  <div className="flex items-center gap-2 text-zinc-400 text-xs">
                    <span>{loadingBusinesses ? 'Cargando red...' : `${businesses.length} afiliados`}</span>
                    <ChevronDown className="w-4 h-4" />
                  </div>
                </button>

                {isDropdownOpen && !selectorLocked && (
                  <div className="absolute left-0 right-0 top-full mt-2 z-50 bg-[#121216] border border-zinc-800 rounded-2xl shadow-2xl overflow-hidden backdrop-blur-2xl">
                    <div className="p-3 border-b border-zinc-800 flex items-center gap-2 bg-zinc-950/60">
                      <Search className="w-4 h-4 text-zinc-500" />
                      <input
                        type="text"
                        placeholder="Buscar por nombre, categoría o dirección..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        autoFocus
                        className="bg-transparent border-none text-white text-xs w-full focus:outline-none placeholder:text-zinc-600"
                      />
                    </div>
                    <div className="max-h-60 overflow-y-auto divide-y divide-zinc-800/50">
                      {filteredBusinesses.length === 0 ? (
                        <div className="p-4 text-center text-xs text-zinc-500">
                          No se encontraron negocios con ese término.
                        </div>
                      ) : (
                        filteredBusinesses.map((b) => (
                          <button
                            key={b.id}
                            type="button"
                            onClick={() => handleSelectBusiness(b)}
                            className="w-full px-4 py-3 text-left hover:bg-pink-500/10 flex items-center justify-between transition-colors group cursor-pointer"
                          >
                            <div className="flex items-center gap-3">
                              {b.logoUrl ? (
                                /* eslint-disable-next-line @next/next/no-img-element */
                                <img src={b.logoUrl} alt={b.name} className="w-7 h-7 rounded-md object-contain bg-zinc-900 border border-zinc-800 shrink-0" />
                              ) : (
                                <div className="w-7 h-7 rounded-md bg-zinc-800 text-[10px] font-bold text-zinc-400 flex items-center justify-center shrink-0">
                                  {b.name.slice(0, 2).toUpperCase()}
                                </div>
                              )}
                              <div>
                                <div className="text-sm font-bold text-white group-hover:text-pink-400 flex items-center gap-2">
                                  {b.name}
                                  {b.name === businessName && <Check className="w-3.5 h-3.5 text-pink-500" />}
                                </div>
                                <div className="text-[11px] text-zinc-400 flex items-center gap-2 mt-0.5">
                                  <span className="text-zinc-500">{b.category}</span>
                                  {b.address && <span>· {b.address}</span>}
                                </div>
                              </div>
                            </div>
                            <div className="text-right">
                              <span className="text-xs font-mono font-bold text-pink-400">+{b.rewardPercentage}% Bunz</span>
                              <span className="block text-[9px] font-mono text-zinc-500">ref: {b.refCode}</span>
                            </div>
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Selector de Plantilla por Nicho de Mercado (Control de Marca e Identidad) */}
            <div className="mb-4 pt-3 border-t border-zinc-800">
              <div className="flex items-center justify-between mb-2">
                <label className="text-[11px] font-bold text-pink-400 uppercase tracking-wider flex items-center gap-1.5">
                  <SlidersHorizontal className="w-3.5 h-3.5" /> 2. Plantilla de Copy por Nicho de Mercado (Preserva Nuestra Identidad)
                </label>
                <span className="text-[10px] text-zinc-400 italic">
                  Frases curadas y de alta conversión
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2">
                {Object.values(NICHE_TEMPLATES).map((template) => {
                  const isSelected = template.key === selectedTemplateKey;
                  return (
                    <button
                      key={template.key}
                      type="button"
                      onClick={() => setSelectedTemplateKey(template.key)}
                      className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                        isSelected 
                          ? 'bg-pink-500/15 border-pink-500 text-white shadow-md shadow-pink-500/10 ring-1 ring-pink-500' 
                          : 'bg-black/60 border-zinc-800 hover:border-zinc-700 text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      <div className="text-lg mb-1">{template.icon}</div>
                      <div>
                        <span className={`block text-xs font-bold leading-tight ${isSelected ? 'text-pink-300' : 'text-zinc-300'}`}>
                          {template.label.split('/')[0].trim()}
                        </span>
                        <span className="text-[10px] text-zinc-500 line-clamp-1 mt-0.5">
                          {template.categoryHint}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Campos de Ajuste Rápido y URL de Logo */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-3 border-t border-zinc-800/60">
              <div>
                <label className="block text-[11px] font-bold text-zinc-400 uppercase tracking-wider mb-1">
                  Nombre en Carteles
                </label>
                <input
                  type="text"
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                  className="w-full bg-black border border-zinc-800 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-pink-500 font-medium"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-zinc-400 uppercase tracking-wider mb-1">
                  Bono de Bienvenida ($ MXN)
                </label>
                <input
                  type="text"
                  value={welcomeBunz}
                  onChange={(e) => { setBunzDirty(true); setWelcomeBunz(e.target.value); }}
                  className="w-full bg-black border border-zinc-800 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-pink-500 font-medium"
                />
              </div>

              <div>
                <label className="flex items-center justify-between text-[11px] font-bold text-zinc-400 uppercase tracking-wider mb-1">
                  <span>Logo del Afiliado (URL)</span>
                  {businessLogo && <span className="text-[10px] text-pink-400 font-mono">Cargado</span>}
                </label>
                <div className="relative">
                  <input
                    type="text"
                    value={businessLogo}
                    onChange={(e) => setBusinessLogo(e.target.value)}
                    placeholder="https://.../logo.png"
                    className="w-full bg-black border border-zinc-800 rounded-xl pl-8 pr-3 py-2 text-xs text-zinc-300 font-mono focus:outline-none focus:border-pink-500"
                  />
                  <ImageIcon className="w-3.5 h-3.5 text-zinc-500 absolute left-2.5 top-3" />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-zinc-400 uppercase tracking-wider mb-1">
                  URL Destino del QR (Referido)
                </label>
                <input
                  type="text"
                  value={appUrl}
                  onChange={(e) => { setUrlManuallyEdited(true); setAppUrl(e.target.value); }}
                  placeholder="https://rabbitty.me/download?ref=..."
                  className="w-full bg-black border border-zinc-800 rounded-xl px-3 py-2 text-xs text-pink-400 font-mono focus:outline-none focus:border-pink-500"
                />
              </div>
            </div>

            {/* Selector de Línea de Impresos (Rewards & Bunz vs Memberships) */}
            <div className="pt-4 border-t border-zinc-800/80 flex items-center justify-center">
              <div className="inline-flex items-center bg-zinc-950/80 border border-zinc-800 rounded-2xl p-1.5 shadow-xl">
                <button
                  type="button"
                  onClick={() => setPrintLine('rewards')}
                  className={`px-5 py-2 rounded-xl text-xs font-black transition-all cursor-pointer flex items-center gap-2 ${
                    printLine === 'rewards'
                      ? 'bg-linear-to-r from-pink-500 to-rose-600 text-white shadow-lg shadow-pink-500/25 scale-[1.02]'
                      : 'text-zinc-400 hover:text-white hover:bg-zinc-900/60'
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Rewards & Bunz</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPrintLine('membership')}
                  className={`px-5 py-2 rounded-xl text-xs font-black transition-all cursor-pointer flex items-center gap-2 ${
                    printLine === 'membership'
                      ? 'bg-linear-to-r from-amber-500 to-orange-600 text-white shadow-lg shadow-amber-500/25 scale-[1.02]'
                      : 'text-zinc-400 hover:text-white hover:bg-zinc-900/60'
                  }`}
                >
                  <Ticket className="w-3.5 h-3.5" />
                  <span>Memberships</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>
      )}

      {/* ÁREA DE CONTENIDO IMPRESO / RENDERIZADO */}
      <main className="max-w-7xl mx-auto p-6 md:p-12 space-y-16 print:p-0 print:space-y-0 print:m-0">
        <section id="pdfs-imprenta" className="print:hidden scroll-mt-24 rounded-2xl border border-emerald-500/25 bg-emerald-500/5 p-5">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
            <div>
              <p className="flex items-center gap-2 text-[10px] font-black uppercase tracking-[0.18em] text-emerald-300">
                <FileText className="h-3.5 w-3.5" /> PDFs listos para imprenta
              </p>
              <h3 className="mt-1 text-lg font-black text-white">Un archivo por pieza</h3>
              <p className="mt-1 max-w-2xl text-[11px] leading-relaxed text-zinc-400">
                Sangrado de 3 mm, marcas de corte, TrimBox/BleedBox y QR a 1200 px. Cada diseño tiene su
                propia descarga en el encabezado; aquí están todos. Descarga el PDF, no imprimas desde el navegador.
              </p>
            </div>

            <details className="group relative shrink-0">
              <summary className="flex cursor-pointer list-none items-center gap-2 rounded-xl border border-emerald-400/40 bg-emerald-400/10 px-3.5 py-2 text-xs font-black text-emerald-200 [&::-webkit-details-marker]:hidden">
                <Download className="h-3.5 w-3.5" />
                Descargar PDF
                <span className="rounded-full bg-emerald-400/15 px-1.5 py-0.5 font-mono text-[9px] text-emerald-200">
                  {PRINT_PDF_PIECES.length}
                </span>
                <ChevronDown className="h-3.5 w-3.5 transition-transform group-open:rotate-180" />
              </summary>
              <div className="absolute right-0 z-50 mt-2 w-[min(92vw,24rem)] overflow-hidden rounded-2xl border border-zinc-700 bg-[#121216] shadow-2xl">
                <div className="max-h-80 overflow-y-auto p-2">
                  {([
                    ['rewards', 'Rewards & Bunz'],
                    ['membership', 'Rabbitty Membership'],
                    ['guia', 'Instrucciones'],
                  ] as const).map(([group, title]) => (
                    <div key={group} className="mb-1 last:mb-0">
                      <p className="px-2 py-1 text-[9px] font-black uppercase tracking-[0.16em] text-zinc-500">
                        {title}
                      </p>
                      {PRINT_PDF_PIECES.filter((piece) => piece.group === group).map((piece) => (
                        <a
                          key={piece.id}
                          href={buildPdfHref(piece.id)}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(event) => {
                            event.currentTarget.closest('details')?.removeAttribute('open');
                          }}
                          className="flex items-center justify-between gap-3 rounded-lg px-2 py-1.5 no-underline transition-colors hover:bg-emerald-400/10"
                        >
                          <span className="min-w-0">
                            <span className="block truncate text-xs font-bold text-white">{piece.label}</span>
                            <span className="block text-[9px] text-zinc-500">{piece.meta}</span>
                          </span>
                          <Download className="h-3.5 w-3.5 shrink-0 text-emerald-300" />
                        </a>
                      ))}
                    </div>
                  ))}
                </div>
                <p className="border-t border-zinc-800 px-3 py-2 text-[10px] leading-relaxed text-zinc-500">
                  Mismo arte que ves abajo, con sangrado y marcas. Un archivo por pieza.
                </p>
              </div>
            </details>
          </div>
        </section>


        {/* BARRA CONTEXTUAL DE MEMBRESÍAS (No imprimible, cuando está activa la línea Membership) */}
        {printLine === 'membership' && (
          <div className="print:hidden rounded-2xl border border-amber-500/30 bg-linear-to-r from-amber-500/10 via-pink-500/10 to-zinc-900 p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Crown className="w-4 h-4 text-amber-400" />
                <span className="text-xs font-black uppercase tracking-wider text-amber-300">
                  Línea Rabbitty Membership · «Tu lugar especial en {businessName}»
                </span>
                <span className={`text-[10px] font-mono px-2 py-0.5 rounded-full border ${hasRealPublishedPlans ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300' : 'bg-amber-500/15 border-amber-500/30 text-amber-300'}`}>
                  {hasRealPublishedPlans ? `${publishedPlans.length} planes publicados en vivo` : 'Modo vista previa (planes ilustrativos)'}
                </span>
              </div>
              <p className="text-xs text-zinc-300">
                Los planes, precios y beneficios se leen automáticamente desde <strong className="text-white">Affiliates Admin → Membresías</strong>. El QR conduce a la página dinámica de membresías de <strong className="text-white">{businessName}</strong> para que nunca quede obsoleto.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <div className="flex items-center bg-black/60 border border-zinc-800 rounded-xl p-1 text-xs font-bold">
                <button
                  type="button"
                  onClick={() => setMembershipMode('discover')}
                  className={`px-3 py-1.5 rounded-lg cursor-pointer transition-all ${
                    membershipMode === 'discover' ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30' : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  ✨ Promocionar planes
                </button>
                <button
                  type="button"
                  onClick={() => setMembershipMode('acquire')}
                  className={`px-3 py-1.5 rounded-lg cursor-pointer transition-all ${
                    membershipMode === 'acquire' ? 'bg-pink-500/20 text-pink-300 border border-pink-500/30' : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  🎟️ Captar miembros
                </button>
              </div>

              <a
                href="https://admin.rabbitty.me/memberships"
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-xs font-bold text-zinc-200 flex items-center gap-1.5 no-underline"
              >
                <span>Configurar planes en Admin</span>
                <ExternalLink className="w-3.5 h-3.5 text-amber-400" />
              </a>
            </div>
          </div>
        )}

        {/* PIEZA 1: CARTEL PRINCIPAL A3 */}
        {printLine === 'rewards' && (activeTab === 'all' || activeTab === 'poster') && (
          <section data-print-piece="rewards_a3" className="print:break-after-page flex flex-col items-center">
            <div className="print:hidden w-full flex flex-wrap items-center justify-between gap-2 pb-3 mb-4 border-b border-zinc-800 text-xs text-zinc-400 font-mono">
              <span className="font-bold text-white uppercase tracking-wider">Pieza 1 · Cartel Principal para Entrada / Cristalera (Formato A3)</span>
              <div className="flex flex-wrap items-center gap-2">
                <span className="hidden text-[10px] text-zinc-500 md:inline">297 × 420 mm · Plantilla: {currentTemplate.label}</span>
                {renderPieceDownloads([{ id: 'rewards_a3', label: 'A3' }])}
              </div>
            </div>

            {/* Canvas Cartel A3 (Fondo negro minimalista Rabbitty + Co-branding estratégico) */}
            <div className="print-card w-95 sm:w-120 md:w-150 min-h-212.5 bg-black text-white border border-zinc-800 rounded-3xl p-10 md:p-12 flex flex-col justify-between shadow-2xl relative overflow-hidden print:w-full print:min-h-screen print:rounded-none print:border-none">
              
              {/* Marca de agua sutil de Rabbitty */}
              <div className="absolute -right-20 -bottom-20 w-96 h-96 opacity-10 pointer-events-none">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/logo_conejo.png" alt="" className="w-full h-full object-contain filter invert" />
              </div>

              {/* Cabecera Cartel con Posición Estratégica del Logo del Afiliado */}
              <div>
                <div className="flex items-center justify-between border-b border-zinc-800/80 pb-6 gap-4">
                  <div className="flex items-center gap-3">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src="/logo_conejo.png" alt="Rabbitty" className="w-12 h-12 object-contain" />
                    <div>
                      <h2 className="font-black text-2xl tracking-tighter text-white">RABBITTY</h2>
                      <p className="text-[10px] uppercase tracking-widest text-pink-400 font-bold">The Real-World Loyalty Network</p>
                    </div>
                  </div>

                  {/* Co-Branding Estratégico en Cartel Principal */}
                  <div className="flex items-center gap-3">
                    <div className="text-right hidden sm:block">
                      <span className="block text-[10px] font-mono uppercase tracking-wider text-zinc-500 font-bold">En alianza con</span>
                    </div>
                    {renderAffiliateBadge('lg', true)}
                  </div>
                </div>

                {/* Titular Impactante según Nicho */}
                <div className="mt-10 space-y-4">
                  <div className="flex items-center gap-2">
                    <div className="inline-flex items-center gap-2 text-xs font-mono font-bold tracking-widest text-pink-400 uppercase px-3 py-1.5 bg-pink-500/10 rounded-xl border border-pink-500/25 shadow-xs">
                      {businessLogo && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={businessLogo}
                          alt={businessName}
                          className="w-5 h-5 object-contain rounded-md bg-white/10 p-0.5"
                          onError={(e) => {
                            e.currentTarget.style.display = 'none';
                          }}
                        />
                      )}
                      <span>{currentTemplate.posterTag} · {businessName}</span>
                    </div>
                  </div>
                  <h1 className="text-4xl md:text-5xl font-black tracking-tight leading-[1.08] text-white">
                    {currentTemplate.posterHeadlinePrefix} <br />
                    <span className="text-transparent bg-clip-text bg-linear-to-r from-pink-400 via-rose-500 to-pink-500">
                      {currentTemplate.posterHeadlineHighlight}
                    </span>
                  </h1>
                  <p className="text-sm md:text-base text-zinc-400 font-normal leading-relaxed max-w-md pt-2">
                    {currentTemplate.posterDescription}
                  </p>
                </div>
              </div>

              {/* Centro: Oferta + QR Gigante */}
              <div className="my-8 bg-zinc-950/80 border border-zinc-800 rounded-3xl p-8 flex flex-col md:flex-row items-center justify-between gap-8 relative z-10">
                <div className="flex-1 space-y-3 text-center md:text-left">
                  <span className="text-[10px] font-mono uppercase tracking-widest text-zinc-400 font-bold">
                    {showPct('poster') ? 'Beneficio Permanente' : 'Únete a la Red'}
                  </span>
                  {showPct('poster') ? (
                    <>
                      <div className="flex items-baseline justify-center md:justify-start gap-1">
                        <span className="text-5xl md:text-6xl font-black tracking-tighter text-white">+{Math.round(rewardPct)}%</span>
                        <span className="text-xl md:text-2xl font-black text-pink-500 tracking-tight">BUNZ</span>
                      </div>
                      <p className="text-xs text-zinc-300 font-medium">
                        En cada consumo en <strong className="text-white">{businessName}</strong>. Acumula y canjea cuando quieras.
                      </p>
                    </>
                  ) : (
                    <>
                      <div className="flex items-baseline justify-center md:justify-start gap-1">
                        <span className="text-4xl md:text-5xl font-black tracking-tighter text-white">GANA BUNZ</span>
                      </div>
                      <p className="text-xs text-zinc-300 font-medium">
                        En cada visita a <strong className="text-white">{businessName}</strong>. Únete a la red y descubre tu red de beneficios.
                      </p>
                    </>
                  )}
                  <div className="pt-2 flex items-center justify-center md:justify-start gap-2 text-[11px] text-zinc-400">
                    <CheckCircle2 className="w-3.5 h-3.5 text-pink-500" /> Sin trámites engorrosos · Registro en 30s
                  </div>
                </div>

                {/* QR Container */}
                <div className="flex flex-col items-center">
                  <SimpleQRCode value={appUrl} size={190} />
                  <span className="text-[11px] font-mono text-zinc-400 mt-2 font-bold tracking-wider">ESCANEA CON TU CÁMARA</span>
                </div>
              </div>

              {/* Pie Cartel A3 con Co-Firma */}
              <div className="pt-6 border-t border-zinc-800/80 flex flex-col sm:flex-row items-center justify-between gap-4 text-center sm:text-left text-xs text-zinc-400">
                <div className="flex items-center gap-3">
                  <Smartphone className="w-4 h-4 text-pink-500" />
                  <span>Disponible para iOS & Android · Rabbitty Network</span>
                </div>
                <div className="flex items-center gap-2">
                  <p className="text-[10px] text-zinc-400 font-mono">
                    Punto oficial verificado en {businessName}
                  </p>
                </div>
              </div>

            </div>
          </section>
        )}

        {/* PIEZA 2: HABLADOR DE MESA / CARPA A5 (hoja plana doblada a 105 mm) */}
        {printLine === 'rewards' && (activeTab === 'all' || activeTab === 'table') && (
          <section data-print-piece="rewards_a5" className="print:break-after-page flex flex-col items-center">
            <div className="print:hidden w-full flex flex-wrap items-center justify-between gap-2 pb-3 mb-4 border-b border-zinc-800 text-xs text-zinc-400 font-mono">
              <span className="font-bold text-white uppercase tracking-wider">Pieza 2 · Hablador de Mesa / Carpa A5 (plana · doblada a 105 mm)</span>
              <div className="flex flex-wrap items-center gap-2">
                <span className="hidden text-[10px] text-zinc-500 md:inline">148 × 210 mm · doblar a 105 mm · {currentTemplate.label}</span>
                {renderPieceDownloads([{ id: 'rewards_a5', label: 'A5' }])}
              </div>
            </div>

            <div className="print-grid w-full max-w-md mx-auto">
              <div
                className="tent-sheet print-card relative w-full overflow-hidden rounded-2xl border border-zinc-700 bg-white shadow-2xl"
                style={{ aspectRatio: "148 / 210" }}
              >
                {/* Panel superior: frente (blanco) */}
                <div className="absolute inset-x-0 top-0 flex h-1/2 flex-col justify-between overflow-hidden bg-white p-4 text-zinc-900">
                  <div className="flex items-center justify-between gap-2 border-b border-zinc-200 pb-2">
                    <div className="flex items-center gap-2">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src="/logo_conejo_blk.png" alt="Rabbitty" className="w-6 h-6 object-contain" />
                      <span className="text-[13px] font-black tracking-tight text-black">RABBITTY</span>
                    </div>
                    {renderAffiliateBadge('sm', false)}
                  </div>

                  <div>
                    <span className="block text-[7px] font-mono font-black uppercase tracking-widest text-pink-600">
                      {currentTemplate.tableWaitingCallout}
                    </span>
                    <h3 className="mt-1 text-[15px] font-black leading-tight text-black">
                      {currentTemplate.tableHeadline}{' '}
                      {showBunz('table') ? (
                        <>DE <span className="text-pink-600">${welcomeBunz} BUNZ</span> DE BIENVENIDA</>
                      ) : (
                        <>GANA <span className="text-pink-600">BUNZ</span> EN CADA VISITA</>
                      )}
                    </h3>
                    <div className="mt-1.5 space-y-0.5 text-[8px] leading-snug text-zinc-600">
                      <p>1. Escanea el código con tu celular.</p>
                      <p>2. Instala y regístrate en 30 segundos.</p>
                      <p>3. Descubre tu saldo disponible al instante.</p>
                    </div>
                  </div>

                  <div className="flex items-end justify-between gap-2">
                    <p className="text-[7px] font-mono uppercase leading-snug tracking-wider text-zinc-500">
                      1 BUNZ = $1 MXN<br />{businessName}
                    </p>
                    <div className="flex flex-col items-end">
                      <SimpleQRCode value={appUrl} size={82} color="#000000" bgColor="#FFFFFF" />
                      <span className="mt-1 text-[6px] font-mono font-bold text-zinc-500">
                        CÁMARA DEL CELULAR · iOS & ANDROID
                      </span>
                    </div>
                  </div>
                </div>

                {/* Panel inferior: vuelta (negra), rotada 180° para doblar en montaña */}
                <div
                  className="absolute inset-x-0 bottom-0 flex h-1/2 flex-col justify-between overflow-hidden bg-black p-4 text-white"
                  style={{ transform: 'rotate(180deg)' }}
                >
                  <div className="flex items-center justify-between gap-2 border-b border-zinc-800 pb-2">
                    <div className="flex items-center gap-2">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src="/logo_conejo.png" alt="Rabbitty" className="w-6 h-6 object-contain" />
                      <span className="text-[13px] font-black tracking-tight text-white">RABBITTY</span>
                    </div>
                    {renderAffiliateBadge('sm', true)}
                  </div>

                  <div>
                    <h4 className="text-[12px] font-black leading-tight text-white">
                      Tus Bunz, siempre contigo
                    </h4>
                    <div className="mt-1.5 space-y-1">
                      {[
                        ['1', 'Acumula en cada visita', currentTemplate.tableStep1],
                        ['2', 'Sin tarjetas de plástico', 'Todo vive en tu app de Rabbitty, siempre accesible y seguro.'],
                        ['3', 'Canjea en tus compras', currentTemplate.tableStep3],
                      ].map(([n, title, text]) => (
                        <div key={n} className="flex items-start gap-1.5">
                          <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-pink-500 text-[8px] font-black text-white">
                            {n}
                          </span>
                          <span>
                            <span className="block text-[8px] font-bold text-white">{title}</span>
                            <span className="block text-[7px] leading-snug text-zinc-400">{text}</span>
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-end justify-between gap-2 border-t border-zinc-800 pt-1.5">
                    <p className="text-[7px] font-mono uppercase leading-snug tracking-wider text-zinc-500">
                      {currentTemplate.tableFooterHint}
                    </p>
                    <SimpleQRCode value={appUrl} size={56} />
                  </div>
                </div>

                <div className="pointer-events-none absolute inset-x-0 top-1/2 border-t border-dashed border-pink-400/80" />
              </div>

              {/* Diagrama de armado (solo web) */}
              <div className="print:hidden mt-4 grid grid-cols-3 items-end gap-3 rounded-2xl border border-zinc-800 bg-zinc-950/60 p-3">
                <div className="flex flex-col items-center gap-1.5">
                  <div
                    className="relative w-full overflow-hidden rounded-sm border border-zinc-700 bg-white"
                    style={{ aspectRatio: '148 / 210' }}
                  >
                    <div className="absolute inset-x-0 bottom-0 h-1/2 bg-black" />
                    <div className="absolute inset-x-0 top-1/2 border-t border-dashed border-pink-400/80" />
                  </div>
                  <span className="text-[9px] font-mono uppercase tracking-wider text-zinc-500">1 · Hoja A5</span>
                </div>
                <div className="flex flex-col items-center gap-1.5">
                  <div
                    className="w-full bg-linear-to-t from-zinc-700 to-zinc-500"
                    style={{
                      aspectRatio: '148 / 105',
                      clipPath: 'polygon(50% 0%, 100% 100%, 0% 100%)',
                    }}
                  />
                  <span className="text-[9px] font-mono uppercase tracking-wider text-zinc-500">2 · Doblez</span>
                </div>
                <div className="flex flex-col items-center gap-1.5">
                  <div
                    className="relative w-full overflow-hidden rounded-sm border border-zinc-700 bg-white"
                    style={{ aspectRatio: '148 / 105' }}
                  >
                    <div className="absolute inset-0 flex flex-col justify-between p-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[6px] font-black tracking-tight text-black">{businessName}</span>
                        <span className="h-1 w-1 rounded-full bg-pink-500" />
                      </div>
                      <div className="flex items-end justify-between gap-1">
                        <span className="text-[6px] font-bold leading-tight text-pink-600">$BUNZ</span>
                        <span className="h-5 w-5 rounded-[2px] bg-white p-[2px] ring-1 ring-black/20">
                          <span className="block h-full w-full bg-[repeating-linear-gradient(45deg,#000_0_1px,#fff_1px_2px)]" />
                        </span>
                      </div>
                    </div>
                  </div>
                  <span className="text-[9px] font-mono uppercase tracking-wider text-zinc-500">3 · De pie</span>
                </div>
              </div>


              <figure className="print:hidden mt-4 overflow-hidden rounded-2xl border border-zinc-800 bg-black/40">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/impresos/mesa-rabbitty.jpeg"
                  alt={`Hablador A5 doblado sobre una mesa de café en ${businessName}`}
                  className="h-auto w-full object-cover"
                />
                <figcaption className="px-3 py-2 text-[10px] font-mono leading-relaxed text-zinc-500">
                  Referencia real en mesa: así queda la hoja A5 doblada (626 Café). Una cara, doblez a
                  105 mm y vuelta ya rotada 180° en el PDF.
                </figcaption>
              </figure>
              <p className="print:hidden mt-3 text-center text-[10px] font-mono leading-relaxed text-zinc-500">
                Imprimir a una cara (no dúplex) y doblar en montaña por la línea punteada. El PDF trae el
                frente arriba y la vuelta abajo, ya rotada 180°.
              </p>
            </div>
          </section>
        )}

        {/* PIEZA 3: SEÑAL DE CAJA (A6) */}
        {printLine === 'rewards' && (activeTab === 'all' || activeTab === 'cashier') && (
          <section data-print-piece="rewards_a6" className="print:break-after-page flex flex-col items-center">
            <div className="print:hidden w-full flex flex-wrap items-center justify-between gap-2 pb-3 mb-4 border-b border-zinc-800 text-xs text-zinc-400 font-mono">
              <span className="font-bold text-white uppercase tracking-wider">Pieza 3 · Señal de Mostrador / Caja Registradora (Formato A6)</span>
              <div className="flex flex-wrap items-center gap-2">
                <span className="hidden text-[10px] text-zinc-500 md:inline">105 × 148 mm · junto al POS</span>
                {renderPieceDownloads([{ id: 'rewards_a6', label: 'A6' }])}
              </div>
            </div>

            <div className="print-card w-full max-w-sm bg-linear-to-b from-zinc-950 to-black text-white border-2 border-pink-500 rounded-3xl p-6 shadow-2xl flex flex-col items-center text-center justify-between min-h-95"
              style={{ aspectRatio: "105 / 148" }}>
              <div className="w-full flex items-center justify-between pb-2 border-b border-zinc-800/80">
                <div className="flex items-center gap-2">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src="/logo_conejo.png" alt="Rabbitty" className="w-6 h-6 object-contain" />
                  <span className="font-black text-xs tracking-tight">RABBITTY POINT</span>
                </div>
                {renderAffiliateBadge('md', true)}
              </div>

              <div className="my-2">
                <span className="text-[10px] font-mono uppercase tracking-widest text-pink-400 font-bold bg-pink-500/10 px-2.5 py-0.5 rounded-full border border-pink-500/20">
                  {currentTemplate.cashierTag}
                </span>
                <h3 className="text-xl font-black tracking-tight mt-1">
                  ¿YA TIENES TU CUENTA?
                </h3>
                <p className="text-xs text-zinc-400 mt-1 max-w-xs">
                  {showBunz('guide')
                    ? `${currentTemplate.cashierCallout} (${welcomeBunz} Bunz de bienvenida para nuevos Rabbitters).`
                    : `${currentTemplate.cashierCallout} — presenta tu Mi Código y acumula Bunz en cada visita.`}
                </p>
              </div>

              <SimpleQRCode value={appUrl} size={140} />

              <div className="w-full pt-3 border-t border-zinc-800 flex items-center justify-between text-[10px] text-zinc-400 font-mono">
                <span className="truncate max-w-32">{businessName}</span>
                <span className="text-pink-400 font-bold">1 Bunz = $1 MXN</span>
              </div>
            </div>
          </section>
        )}

        {/* PIEZA 4: HOJA COMERCIAL Y GUION PARA EL NEGOCIO (A4) */}
        {printLine === 'rewards' && (activeTab === 'all' || activeTab === 'guide') && (
          <section data-print-piece="rewards_a4" className="print:break-after-page flex flex-col items-center">
            <div className="print:hidden w-full flex flex-wrap items-center justify-between gap-2 pb-3 mb-4 border-b border-zinc-800 text-xs text-zinc-400 font-mono">
              <span className="font-bold text-white uppercase tracking-wider">Pieza 4 · Hoja de Operación & Argumentario para el Dueño / Personal (Formato A4)</span>
              <div className="flex flex-wrap items-center gap-2">
                <span className="hidden text-[10px] text-zinc-500 md:inline">210 × 297 mm · documento interno</span>
                {renderPieceDownloads([{ id: 'rewards_a4', label: 'A4' }])}
              </div>
            </div>

            <div className="print-card w-full max-w-3xl bg-white text-zinc-900 rounded-3xl p-10 md:p-12 border border-zinc-200 shadow-xl print:border-none"
              style={{ aspectRatio: "210 / 297" }}>
              
              {/* Header Hoja con Co-Branding de Afiliado */}
              <div className="flex items-center justify-between pb-6 border-b border-zinc-200 gap-4">
                <div className="flex items-center gap-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src="/logo_conejo_blk.png" alt="Rabbitty" className="w-10 h-10 object-contain" />
                  <div>
                    <h2 className="text-xl font-black text-black tracking-tight">RABBITTY FOR BUSINESS</h2>
                    <p className="text-xs text-zinc-500 font-mono">Guía de Lanzamiento Piloto · {businessName}</p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  {renderAffiliateBadge('md', false)}
                  <span className="text-xs font-bold text-pink-600 bg-pink-50 px-3 py-1 rounded-full border border-pink-200 shrink-0">
                    Diciembre 2026
                  </span>
                </div>
              </div>

              {/* Guion Adaptado al Nicho para el Personal */}
              <div className="mt-8">
                <h3 className="text-sm font-black uppercase tracking-wider text-pink-600 flex items-center gap-2 mb-3">
                  <CheckCircle2 className="w-4 h-4" /> {currentTemplate.guideStaffTitle}
                </h3>
                <div className="bg-zinc-50 border border-zinc-200 rounded-2xl p-5 space-y-3 text-sm">
                  <p className="text-zinc-800 font-medium">
                    <strong className="text-black">Al cobrar o entregar el servicio / producto:</strong> <br />
                    <em>{currentTemplate.guideScriptGreeting}</em>
                  </p>
                  <p className="text-zinc-800 font-medium">
                    <strong className="text-black">Si el cliente pregunta cómo funciona:</strong> <br />
                    <em>{currentTemplate.guideScriptExplain}</em>
                  </p>
                </div>
              </div>

              {/* Parámetros Acordados del Piloto */}
              <div className="mt-8">
                <h3 className="text-sm font-black uppercase tracking-wider text-zinc-900 flex items-center gap-2 mb-3">
                  <ShieldCheck className="w-4 h-4 text-emerald-600" /> Parámetros del Piloto Controlado
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="p-4 rounded-xl border border-zinc-200 bg-zinc-50/50">
                    <span className="text-[10px] font-mono text-zinc-500 font-bold uppercase block">Bono Bienvenida</span>
                    <span className="text-xl font-black text-black">{welcomeBonusActive && bunzNum >= 5 ? `$${welcomeBunz} Bunz` : '—'}</span>
                    <span className="text-[11px] text-zinc-500 block mt-0.5">{welcomeBonusActive && bunzNum >= 5 ? `(= $${welcomeBunz} MXN)` : 'Promoción inactiva'}</span>
                  </div>
                  <div className="p-4 rounded-xl border border-zinc-200 bg-zinc-50/50">
                    <span className="text-[10px] font-mono text-zinc-500 font-bold uppercase block">Nicho Seleccionado</span>
                    <span className="text-base font-black text-black">{currentTemplate.label.split('/')[0]}</span>
                    <span className="text-[11px] text-zinc-500 block mt-0.5">Identidad protegida</span>
                  </div>
                  <div className="p-4 rounded-xl border border-zinc-200 bg-zinc-50/50">
                    <span className="text-[10px] font-mono text-zinc-500 font-bold uppercase block">Integridad Financiera</span>
                    <span className="text-base font-black text-emerald-700">Ledger Inmutable</span>
                    <span className="text-[11px] text-zinc-500 block mt-0.5">Anti-doble canje criptográfico</span>
                  </div>
                </div>
              </div>

              {/* Qué Métricas Recibirá el Dueño */}
              <div className="mt-8">
                <h3 className="text-sm font-black uppercase tracking-wider text-zinc-900 mb-3">
                  Métricas de Retorno que Rabbitty Entregará a {businessName}
                </h3>
                <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-zinc-700">
                  <li className="flex items-center gap-2 p-2 rounded-lg bg-zinc-50 border border-zinc-100">
                    <ArrowRight className="w-3.5 h-3.5 text-pink-500 shrink-0" />
                    <span>Total de escaneos únicos captados en mesa y caja.</span>
                  </li>
                  <li className="flex items-center gap-2 p-2 rounded-lg bg-zinc-50 border border-zinc-100">
                    <ArrowRight className="w-3.5 h-3.5 text-pink-500 shrink-0" />
                    <span>Clientes nuevos registrados y activados en el local.</span>
                  </li>
                  <li className="flex items-center gap-2 p-2 rounded-lg bg-zinc-50 border border-zinc-100">
                    <ArrowRight className="w-3.5 h-3.5 text-pink-500 shrink-0" />
                    <span>Bunz emitidos vs Bunz efectivamente canjeados.</span>
                  </li>
                  <li className="flex items-center gap-2 p-2 rounded-lg bg-zinc-50 border border-zinc-100">
                    <ArrowRight className="w-3.5 h-3.5 text-pink-500 shrink-0" />
                    <span>Tasa de retorno de clientes durante las siguientes semanas.</span>
                  </li>
                </ul>
              </div>

              {/* Firma y Contacto */}
              <div className="mt-8 pt-6 border-t border-zinc-200 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-zinc-500">
                <span>Rabbitty Network · Soporte en Vivo: contacto@rabbitty.me</span>
                <span className="font-mono text-[11px]">Identidad de Marca Oficial Rabbitty © 2026</span>
              </div>

            </div>
          </section>
        )}

        {/* ═══════════════════════════════════════════════════════════════════════════
            LÍNEA 2: RABBITTY MEMBERSHIP — «TU LUGAR ESPECIAL EN ESTE NEGOCIO»
           ═══════════════════════════════════════════════════════════════════════════ */}

        {/* PIEZA M1: TENT CARD / DISPLAY DE MESA (A5) */}
        {printLine === 'membership' && (membershipTab === 'all' || membershipTab === 'm_table') && (
          <section data-print-piece="membership_tent" className="print:break-after-page flex flex-col items-center">
            <div className="print:hidden w-full flex flex-wrap items-center justify-between gap-2 pb-3 mb-4 border-b border-zinc-800 text-xs text-zinc-400 font-mono">
              <span className="font-bold text-white uppercase tracking-wider">Membership 1 · Carpa de Mesa (A5 plana · doblada a 105 mm)</span>
              <div className="flex flex-wrap items-center gap-2">
                <span className="hidden text-[10px] text-zinc-500 md:inline">148 × 210 mm · doblar a 105 mm</span>
                {renderPieceDownloads([{ id: 'membership_tent', label: 'Carpa A5' }])}
              </div>
            </div>

                        <div className="w-full max-w-md mx-auto">
              <div
                className="tent-sheet print-card relative w-full overflow-hidden rounded-2xl border border-zinc-700 bg-white shadow-2xl"
                style={{ aspectRatio: "148 / 210" }}
              >
                {/* Panel superior: frente */}
                <div className="absolute inset-x-0 top-0 flex h-1/2 flex-col justify-between overflow-hidden bg-linear-to-b from-zinc-950 via-black to-zinc-950 p-4 text-white">
                  <div className="flex items-center justify-between gap-2 border-b border-zinc-800/80 pb-2">
                    {renderAffiliateBadge('sm', true)}
                    <span className="rounded-full border border-amber-500/30 bg-amber-500/15 px-2 py-0.5 text-[7px] font-mono font-bold uppercase tracking-wider text-amber-300">
                      Club
                    </span>
                  </div>
                  <div>
                    <span className="block text-[7px] font-mono font-bold uppercase tracking-widest text-amber-400">
                      Tu lugar especial en {businessName}
                    </span>
                    <h3 className="mt-1 text-[15px] font-black leading-tight text-white">
                      {membershipMode === 'acquire' ? (
                        <>HAZTE MIEMBRO DE <span className="text-amber-400">{businessName.toUpperCase()}</span></>
                      ) : (
                        <>CONOCE NUESTRAS <span className="text-amber-400">MEMBRESÍAS</span></>
                      )}
                    </h3>
                    <p className="mt-1 text-[9px] leading-snug text-zinc-300">
                      Productos incluidos, beneficios recurrentes y experiencias.
                    </p>
                    <p className="mt-1.5 text-[9px] font-bold text-amber-300">{tentPriceLabel}</p>
                    <p className="mt-0.5 text-[7px] leading-snug text-zinc-400">{tentBenefitLabel}</p>
                    {tentPlan && tentPlan.benefitRules.length > 1 && (
                      <ul className="mt-1.5 space-y-0.5">
                        {tentPlan.benefitRules.slice(1, 3).map((rule, idx) => (
                          <li
                            key={`tent-benefit-${idx}`}
                            className="flex items-start gap-1 text-[7px] leading-snug text-zinc-400"
                          >
                            <span className="mt-[3px] h-1 w-1 shrink-0 rounded-full bg-amber-400" />
                            <span>{formatBenefitRule(rule)}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                  <div className="flex items-end justify-between gap-2">
                    <p className="text-[7px] font-mono uppercase leading-snug tracking-wider text-zinc-500">
                      Escanea y descubre<br />Membresías de {businessName}
                    </p>
                    <SimpleQRCode value={membershipQrUrl} size={76} color="#000000" bgColor="#FFFFFF" />
                  </div>
                </div>

                {/* Panel inferior: vuelta, rotada 180° para doblar en montaña */}
                <div
                  className="absolute inset-x-0 bottom-0 flex h-1/2 flex-col justify-between overflow-hidden bg-white p-4 text-zinc-900"
                  style={{ transform: 'rotate(180deg)' }}
                >
                  <div className="flex items-center justify-between gap-2 border-b border-zinc-200 pb-2">
                    {renderAffiliateBadge('sm', false)}
                    <span className="rounded-full border border-zinc-300 bg-zinc-100 px-2 py-0.5 text-[7px] font-mono font-bold uppercase tracking-wider text-zinc-700">
                      Cómo funciona
                    </span>
                  </div>
                  <div>
                    <h4 className="text-[12px] font-black leading-tight text-black">
                      Tus beneficios siempre contigo, sin tarjetas de plástico
                    </h4>
                    <div className="mt-2 space-y-1.5">
                      {[
                        ['1', 'Elige tu plan ideal', `Consulta los planes de ${businessName}.`],
                        ['2', 'Activa tu Membership Pass', 'Tu credencial vive en tu celular.'],
                        ['3', 'Muestra tu QR en cada visita', 'El equipo aplica tus beneficios.'],
                      ].map(([n, title, text]) => (
                        <div key={n} className="flex items-start gap-1.5">
                          <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-black text-[8px] font-black text-white">{n}</span>
                          <span>
                            <span className="block text-[9px] font-bold text-black">{title}</span>
                            <span className="block text-[8px] leading-snug text-zinc-600">{text}</span>
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="flex items-end justify-between gap-2 border-t border-zinc-200 pt-1.5">
                    <p className="text-[7px] font-mono uppercase tracking-wider text-zinc-500">
                      {businessName}<br />Powered by Rabbitty
                    </p>
                    <SimpleQRCode value={membershipQrUrl} size={58} color="#000000" bgColor="#FFFFFF" />
                  </div>
                </div>

                <div className="pointer-events-none absolute inset-x-0 top-1/2 border-t border-dashed border-pink-400/80" />
              </div>

              {/* Diagrama de armado (solo web): hoja plana → montaña → de pie */}
              <div className="print:hidden mt-4 grid grid-cols-3 items-end gap-3 rounded-2xl border border-zinc-800 bg-zinc-950/60 p-3">
                <div className="flex flex-col items-center gap-1.5">
                  <div
                    className="relative w-full overflow-hidden rounded-sm border border-zinc-700 bg-linear-to-b from-zinc-950 via-black to-zinc-950"
                    style={{ aspectRatio: '148 / 210' }}
                  >
                    <div className="absolute inset-x-0 bottom-0 h-1/2 bg-white" />
                    <div className="absolute inset-x-0 top-1/2 border-t border-dashed border-pink-400/80" />
                  </div>
                  <span className="text-[9px] font-mono uppercase tracking-wider text-zinc-500">1 · Hoja A5</span>
                </div>
                <div className="flex flex-col items-center gap-1.5">
                  <div
                    className="w-full bg-linear-to-t from-zinc-800 to-zinc-600"
                    style={{
                      aspectRatio: '148 / 105',
                      clipPath: 'polygon(50% 0%, 100% 100%, 0% 100%)',
                    }}
                  />
                  <span className="text-[9px] font-mono uppercase tracking-wider text-zinc-500">2 · Doblez</span>
                </div>
                <div className="flex flex-col items-center gap-1.5">
                  <div
                    className="relative w-full overflow-hidden rounded-sm border border-zinc-700 bg-black"
                    style={{ aspectRatio: '148 / 105' }}
                  >
                    <div className="absolute inset-0 flex flex-col justify-between p-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[6px] font-black tracking-tight text-white">{businessName}</span>
                        <span className="h-1 w-1 rounded-full bg-amber-400" />
                      </div>
                      <div className="flex items-end justify-between gap-1">
                        <span className="text-[6px] font-bold leading-tight text-amber-300">Memberships</span>
                        <span className="h-5 w-5 rounded-[2px] bg-white p-[2px]">
                          <span className="block h-full w-full bg-[repeating-linear-gradient(45deg,#000_0_1px,#fff_1px_2px)]" />
                        </span>
                      </div>
                    </div>
                  </div>
                  <span className="text-[9px] font-mono uppercase tracking-wider text-zinc-500">3 · De pie</span>
                </div>
              </div>
              <p className="print:hidden mt-3 text-center text-[10px] font-mono leading-relaxed text-zinc-500">
                Hoja A5 plana. Imprimir a una cara y doblar en montaña por la línea punteada (105 mm).
                La mitad inferior ya está rotada 180° para que ambas caras queden upright. Misma mecánica
                que el Hablador A5 (ver foto real en Pieza 2).
              </p>
            </div>
          </section>
        )}

        {/* PIEZA M2: DISPLAY DE MOSTRADOR / CAJA (A6) */}
        {printLine === 'membership' && (membershipTab === 'all' || membershipTab === 'm_counter') && (
          <section data-print-piece="membership_a6" className="print:break-after-page flex flex-col items-center">
            <div className="print:hidden w-full flex flex-wrap items-center justify-between gap-2 pb-3 mb-4 border-b border-zinc-800 text-xs text-zinc-400 font-mono">
              <span className="font-bold text-white uppercase tracking-wider">Membership 2 · Display de Mostrador / Caja (Formato A6)</span>
              <div className="flex flex-wrap items-center gap-2">
                <span className="hidden text-[10px] text-zinc-500 md:inline">105 × 148 mm · punto de pago</span>
                {renderPieceDownloads([{ id: 'membership_a6', label: 'A6' }])}
              </div>
            </div>

            <div className="print-card w-full max-w-sm bg-linear-to-b from-zinc-950 to-black text-white border-2 border-amber-400/70 rounded-3xl p-6 shadow-2xl flex flex-col items-center text-center justify-between min-h-100"
              style={{ aspectRatio: "105 / 148" }}>
              <div className="w-full flex items-center justify-between pb-3 border-b border-zinc-800/80">
                {renderAffiliateBadge('sm', true)}
                <span className="text-[9px] font-mono uppercase tracking-widest text-amber-300 font-bold bg-amber-500/10 px-2.5 py-1 rounded-full border border-amber-500/30">
                  Membership Club
                </span>
              </div>

              <div className="my-3 space-y-1.5">
                <span className="text-[10px] font-mono uppercase tracking-widest text-amber-400 font-bold">
                  Tu lugar especial aquí
                </span>
                <h3 className="text-2xl font-black tracking-tight text-white">
                  ¿YA ERES MIEMBRO?
                </h3>
                <p className="text-xs text-zinc-300 max-w-xs leading-relaxed">
                  Únete al club de <strong className="text-white">{businessName}</strong> y disfruta productos incluidos, descuentos y beneficios exclusivos en cada visita.
                </p>
              </div>

              <div className="my-2 flex flex-col items-center">
                <SimpleQRCode value={membershipQrUrl} size={145} />
                <span className="text-[10px] font-mono font-bold text-amber-300 mt-2 uppercase tracking-wider">
                  {membershipMode === 'acquire' ? 'Escanea para unirte hoy' : 'Escanea y conoce los planes'}
                </span>
              </div>

              <div className="w-full pt-3 border-t border-zinc-800 flex items-center justify-between text-[9px] text-zinc-500 font-mono">
                <span className="truncate max-w-40">Membresías de {businessName}</span>
                <span>Powered by Rabbitty</span>
              </div>
            </div>
          </section>
        )}

        {/* PIEZA M3: FLYER COMPARATIVO DE PLANES (A4) */}
        {printLine === 'membership' && (membershipTab === 'all' || membershipTab === 'm_flyer') && (
          <section data-print-piece="membership_a4" className="print:break-after-page flex flex-col items-center">
            <div className="print:hidden w-full flex flex-wrap items-center justify-between gap-2 pb-3 mb-4 border-b border-zinc-800 text-xs text-zinc-400 font-mono">
              <span className="font-bold text-white uppercase tracking-wider">Membership 3 · Flyer Comparativo de Planes de Membresía (Formato A4)</span>
              <div className="flex flex-wrap items-center gap-2">
                <span className="hidden text-[10px] text-zinc-500 md:inline">210 × 297 mm · planes en vivo</span>
                {renderPieceDownloads([{ id: 'membership_a4', label: 'A4' }])}
              </div>
            </div>

            <div className="print-card w-full max-w-3xl bg-zinc-950 text-white rounded-3xl p-10 md:p-12 border border-zinc-800 shadow-2xl print:border-none flex flex-col justify-between"
              style={{ aspectRatio: "210 / 297" }}>
              {/* Cabecera */}
              <div>
                <div className="flex items-center justify-between pb-6 border-b border-zinc-800 gap-4">
                  <div className="flex items-center gap-3">
                    {renderAffiliateBadge('lg', true)}
                  </div>
                  <div className="text-right">
                    <span className="text-[10px] font-mono uppercase tracking-widest text-amber-400 font-bold block">
                      Programa Oficial de Membresías
                    </span>
                    <span className="text-xs text-zinc-400">
                      Tu lugar especial en {businessName}
                    </span>
                  </div>
                </div>

                {/* Título */}
                <div className="mt-8 mb-6">
                  <h2 className="text-3xl md:text-4xl font-black tracking-tight text-white">
                    Elige tu Membresía en <span className="text-amber-400">{businessName}</span>
                  </h2>
                  <p className="text-sm text-zinc-400 mt-1.5 max-w-2xl">
                    Convierte tus visitas habituales en beneficios garantizados, productos incluidos y experiencias exclusivas directo en tu celular.
                  </p>
                </div>

                {/* Grid dinámico de planes */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 my-6">
                  {effectiveMembershipPlans.slice(0, 3).map((plan, idx) => (
                    <div
                      key={plan.planId || idx}
                      className={`rounded-2xl p-5 border flex flex-col justify-between ${
                        idx === 1
                          ? 'bg-linear-to-b from-amber-500/15 to-zinc-900/90 border-amber-400/50'
                          : 'bg-zinc-900/80 border-zinc-800'
                      }`}
                    >
                      <div className="space-y-3">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-amber-400">
                            Plan 0{idx + 1}
                          </span>
                          {idx === 1 && (
                            <span className="text-[9px] font-black uppercase px-2 py-0.5 rounded-full bg-amber-400 text-black">
                              Destacado
                            </span>
                          )}
                        </div>
                        <div>
                          <h3 className="text-lg font-black text-white">{plan.name}</h3>
                          {plan.description && (
                            <p className="text-[11px] text-zinc-400 mt-0.5 leading-snug">{plan.description}</p>
                          )}
                        </div>
                        <div className="pt-2 border-t border-zinc-800">
                          <span className="text-2xl font-black text-white">
                            ${plan.priceFiat.toLocaleString()}
                          </span>
                          <span className="text-xs text-zinc-400 ml-1">
                            {plan.currency} {INTERVAL_LABELS[plan.billingInterval] || plan.billingInterval}
                          </span>
                        </div>
                        <ul className="space-y-2 pt-2">
                          {(plan.benefitRules || []).map((rule, rIdx) => (
                            <li key={rIdx} className="flex items-start gap-2 text-xs text-zinc-200 leading-snug">
                              <CheckCircle2 className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                              <span>{formatBenefitRule(rule)}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Bloque inferior QR + CTA */}
              <div className="mt-6 bg-black/80 border border-zinc-800 rounded-2xl p-6 flex flex-col sm:flex-row items-center justify-between gap-6">
                <div className="space-y-1.5 text-center sm:text-left">
                  <span className="text-[10px] font-mono font-bold uppercase tracking-widest text-amber-400">
                    Activación digital inmediata
                  </span>
                  <h4 className="text-lg font-black text-white">
                    Escanea el código para consultar condiciones o adquirir tu membresía
                  </h4>
                  <p className="text-xs text-zinc-400 max-w-md">
                    Tu Membership Pass se activa al instante en tu teléfono. Muéstralo en caja en cada visita para canjear tus beneficios.
                  </p>
                </div>
                <div className="flex flex-col items-center shrink-0">
                  <SimpleQRCode value={membershipQrUrl} size={125} />
                  <span className="text-[9px] font-mono text-amber-300 mt-1.5 font-bold uppercase">
                    Membresías en vivo
                  </span>
                </div>
              </div>

              {/* Pie discreto Powered by Rabbitty */}
              <div className="mt-6 pt-4 border-t border-zinc-800/80 flex items-center justify-between text-[10px] text-zinc-500 font-mono">
                <span>Membresías sujetas a disponibilidad y términos vigentes de {businessName}.</span>
                <span>Powered by Rabbitty</span>
              </div>
            </div>
          </section>
        )}

        {/* PIEZA M4: STICKER DE PUERTA/VENTANA (Ø90 mm) */}
        {printLine === 'membership' && (membershipTab === 'all' || membershipTab === 'm_sticker') && (
          <section data-print-piece="membership_sticker" className="print:break-after-page flex flex-col items-center">
            <div className="print:hidden w-full flex flex-wrap items-center justify-between gap-2 pb-3 mb-4 border-b border-zinc-800 text-xs text-zinc-400 font-mono">
              <span className="font-bold text-white uppercase tracking-wider">Membership 4 · Sticker de Puerta/Ventana (Ø90 mm · corte circular)</span>
              <div className="flex flex-wrap items-center gap-2">
                <span className="hidden text-[10px] text-zinc-500 md:inline">90 × 90 mm · vinil o PVC</span>
                {renderPieceDownloads([{ id: 'membership_sticker', label: 'Sticker' }])}
              </div>
            </div>

            <div className="print-grid w-full max-w-sm">
              <div className="m4-sticker print-card bg-black text-white rounded-full aspect-square max-w-88 mx-auto p-8 border-4 border-amber-400/80 shadow-2xl flex flex-col items-center justify-between text-center">
                <div className="pt-2">
                  {renderAffiliateBadge('sm', true)}
                </div>

                <div className="space-y-1.5 px-2">
                  <span className="text-[10px] font-mono uppercase tracking-widest text-amber-400 font-bold block">
                    Establecimiento Oficial
                  </span>
                  <h3 className="text-xl font-black tracking-tight text-white leading-tight">
                    AQUÍ HAY BENEFICIOS PARA MIEMBROS
                  </h3>
                  <p className="text-[11px] text-zinc-400">
                    Escanea y conoce tu lugar especial en <strong className="text-white">{businessName}</strong>
                  </p>
                </div>

                <SimpleQRCode value={membershipQrUrl} size={105} />

                <span className="text-[9px] font-mono text-zinc-500 pb-1">
                  Powered by Rabbitty
                </span>
              </div>
              <p className="print:hidden mt-3 text-center text-[10px] font-mono leading-relaxed text-zinc-500">
                Corte circular Ø90 mm. El arte sangra 3 mm y el PDF incluye el troquel en magenta.
              </p>
            </div>
          </section>
        )}

        {/* PIEZA M5: TARJETA FÍSICA SIMBÓLICA DE MIEMBRO (CR80) */}
        {printLine === 'membership' && (membershipTab === 'all' || membershipTab === 'm_sticker') && (
          <section data-print-piece="membership_cr80" className="print:break-after-page flex flex-col items-center">
            <div className="print:hidden w-full flex flex-wrap items-center justify-between gap-2 pb-3 mb-4 border-b border-zinc-800 text-xs text-zinc-400 font-mono">
              <span className="font-bold text-white uppercase tracking-wider">Membership 5 · Tarjeta Física de Miembro (CR80 85.6 × 54 mm)</span>
              <div className="flex flex-wrap items-center gap-2">
                <span className="hidden text-[10px] text-zinc-500 md:inline">PVC 0.76 mm · una cara</span>
                {renderPieceDownloads([{ id: 'membership_cr80', label: 'Tarjeta' }])}
              </div>
            </div>

            <div className="print-grid w-full max-w-md">
              <div className="m4-card print-card bg-linear-to-br from-zinc-900 via-black to-zinc-950 text-white rounded-3xl p-6 border border-amber-500/40 shadow-2xl aspect-[1.586/1] flex flex-col justify-between relative overflow-hidden">
                <div className="absolute -right-10 -top-10 w-40 h-40 rounded-full bg-amber-500/10 blur-2xl pointer-events-none" />

                <div className="flex items-center justify-between">
                  {renderAffiliateBadge('sm', true)}
                  <span className="text-[10px] font-mono font-black uppercase tracking-widest text-amber-300 flex items-center gap-1">
                    <Crown className="w-3.5 h-3.5 text-amber-400" /> Member Pass
                  </span>
                </div>

                <div className="flex items-center justify-between gap-4 my-auto">
                  <div className="space-y-1">
                    <span className="text-[9px] font-mono uppercase tracking-widest text-zinc-400 block">
                      Credencial de Acceso
                    </span>
                    <h4 className="text-lg font-black text-white tracking-tight">
                      {effectiveMembershipPlans[0]?.name || `Miembro ${businessName}`}
                    </h4>
                    <p className="text-[11px] text-zinc-400">
                      Escanea para abrir o activar tu membresía digital en segundos.
                    </p>
                  </div>
                  <div className="shrink-0">
                    <SimpleQRCode value={membershipQrUrl} size={92} />
                  </div>
                </div>

                <div className="flex items-center justify-between text-[9px] font-mono text-zinc-500 pt-2 border-t border-zinc-800/80">
                  <span>Tu lugar especial en {businessName}</span>
                  <span>Powered by Rabbitty</span>
                </div>
              </div>
              <p className="print:hidden mt-3 text-center text-[10px] font-mono leading-relaxed text-zinc-500">
                Tarjeta simbólica / invitación VIP (85.6 × 54 mm) para clientes frecuentes o eventos.
              </p>
            </div>
          </section>
        )}

      </main>

      {/* CSS de imprenta: mismo DOM, página exacta */}
      {printMode && printSpec && printPage && (
        <style
          dangerouslySetInnerHTML={{
            __html: `
          @media print {
            @page {
              size: ${printPage.width}mm ${printPage.height}mm;
              margin: 0;
            }
            html,
            body {
              background: #ffffff !important;
              print-color-adjust: exact;
              -webkit-print-color-adjust: exact;
            }
            header,
            .print-hide,
            main > section:not([data-print-piece="${printSpec.id}"]) {
              display: none !important;
            }
            main {
              padding: 0 !important;
              margin: 0 !important;
              max-width: none !important;
              gap: 0 !important;
            }
            [data-print-piece="${printSpec.id}"] {
              display: block !important;
              width: ${printPage.width}mm !important;
              margin: 0 !important;
              padding: 0 !important;
              break-after: auto !important;
              page-break-after: auto !important;
            }
            [data-print-piece="${printSpec.id}"] .print-grid {
              display: block !important;
              width: 100% !important;
              max-width: none !important;
              gap: 0 !important;
            }
            ${
              printSpec.id === "membership_tent" || printSpec.id === "rewards_a5"
                ? `[data-print-piece="${printSpec.id}"] > div:not(.print-hide) {
                     width: 100% !important;
                     max-width: none !important;
                     margin: 0 !important;
                   }`
                : ""
            }
            [data-print-piece="${printSpec.id}"] .print-card {
              width: ${printDesign?.w ?? 600}px !important;
              height: ${printDesign?.h ?? 850}px !important;
              min-height: 0 !important;
              max-width: none !important;
              border: 0 !important;
              border-radius: 0 !important;
              box-shadow: none !important;
              zoom: ${printZoom} !important;
              break-after: auto !important;
              page-break-after: auto !important;
              break-inside: avoid !important;
              page-break-inside: avoid !important;
            }
            [data-print-piece="${printSpec.id}"] .bg-clip-text {
              background: none !important;
              color: #E91E63 !important;
              -webkit-text-fill-color: #E91E63 !important;
            }
            ${
              printSpec.id === "membership_sticker"
                ? `[data-print-piece="membership_sticker"] .m4-sticker { border-radius: 50% !important; }`
                : ""
            }
            ${
              printSpec.id === "membership_cr80"
                ? `[data-print-piece="membership_cr80"] .m4-card { border-radius: 3mm !important; }`
                : ""
            }
          }
        `,
          }}
        />
      )}

      {/* ESTILOS DE IMPRESIÓN DEDICADOS */}
      <style jsx global>{`
        @media print {
          @page {
            margin: 0;
            size: auto;
          }
          body {
            background-color: #ffffff !important;
            color: #000000 !important;
            print-color-adjust: exact;
            -webkit-print-color-adjust: exact;
          }
        }
      `}</style>
    </div>
  );
}

export default function ImpresosPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#09090B] text-white flex items-center justify-center font-mono text-sm">Cargando kit de impresión...</div>}>
      <ImpresosContent />
    </Suspense>
  );
}
