import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Material impreso y QR',
  description:
    'Genera y descarga material impreso con QR de Rabbitty para mostrar tu negocio afiliado y que tus clientes ganen Bunz.',
  alternates: { canonical: 'https://www.rabbitty.me/impresos' },
};

export default function ImpresosLayout({ children }: { children: React.ReactNode }) {
  return children;
}
