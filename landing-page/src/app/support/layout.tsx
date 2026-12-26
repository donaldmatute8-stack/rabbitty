import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Soporte y ayuda',
  description:
    'Centro de ayuda de Rabbitty: Bunzy AI 24/7, preguntas frecuentes sobre Bunz, pagos con QR, negocios afiliados, Rabbitty POS y contacto humano.',
  alternates: { canonical: 'https://www.rabbitty.me/support' },
  openGraph: {
    title: 'Soporte y ayuda | Rabbitty',
    description: 'Resuelve dudas sobre Bunz, pagos, negocios y Rabbitty POS con Bunzy AI y nuestro equipo.',
    url: 'https://www.rabbitty.me/support',
    type: 'website',
  },
};

export default function SupportLayout({ children }: { children: React.ReactNode }) {
  return children;
}
