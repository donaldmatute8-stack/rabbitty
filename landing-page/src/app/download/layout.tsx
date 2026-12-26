import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Descarga Rabbitty',
  description:
    'Descarga Rabbitty en iPhone, regístrate con tu número y empieza a ganar Bunz en cafeterías, restaurantes y negocios afiliados. También puedes reclamar tu bono de bienvenida.',
  alternates: { canonical: 'https://www.rabbitty.me/download' },
  openGraph: {
    title: 'Descarga Rabbitty | Gana Bunz',
    description: 'Gana Bunz por tus consumos en negocios afiliados y canjéalos en la red Rabbitty.',
    url: 'https://www.rabbitty.me/download',
    type: 'website',
  },
};

export default function DownloadLayout({ children }: { children: React.ReactNode }) {
  return children;
}
