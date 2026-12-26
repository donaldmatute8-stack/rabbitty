import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';

const inter = Inter({ subsets: ['latin'], variable: '--font-inter' });

export const metadata: Metadata = {
  metadataBase: new URL('https://www.rabbitty.me'),
  title: {
    default: 'Rabbitty — Gana Bunz en tus lugares favoritos',
    template: '%s | Rabbitty',
  },
  description:
    'Rabbitty es la app de recompensas que te devuelve Bunz por consumir en cafeterías, restaurantes y negocios afiliados. Gana, canjea y descubre lugares cerca de ti.',
  keywords: [
    'Rabbitty',
    'Bunz',
    'app de recompensas México',
    'programa de lealtad',
    'cashback restaurantes',
    'recompensas cafeterías',
    'puntos de lealtad',
    'afiliar mi negocio',
    'Rabbitty POS',
    'Bunzy',
  ],
  alternates: { canonical: '/' },
  openGraph: {
    title: 'Rabbitty — Gana Bunz en tus lugares favoritos',
    description:
      'Gana Bunz por tus consumos en negocios afiliados y canjéalos en la red Rabbitty. Para consumidores y negocios.',
    url: 'https://www.rabbitty.me',
    siteName: 'Rabbitty',
    type: 'website',
    locale: 'es_MX',
    images: [
      {
        url: '/hero-bg.png',
        width: 1200,
        height: 630,
        alt: 'Rabbitty — Gana Bunz',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Rabbitty — Gana Bunz en tus lugares favoritos',
    description: 'App de recompensas con Bunz para consumidores y negocios afiliados.',
    images: ['/hero-bg.png'],
  },
  robots: { index: true, follow: true },
};

const JSON_LD = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'Organization',
      '@id': 'https://www.rabbitty.me/#organization',
      name: 'Rabbitty',
      url: 'https://www.rabbitty.me',
      logo: 'https://www.rabbitty.me/icon_ra.png',
      sameAs: ['https://app.rabbitty.me'],
    },
    {
      '@type': 'WebSite',
      '@id': 'https://www.rabbitty.me/#website',
      url: 'https://www.rabbitty.me',
      name: 'Rabbitty',
      inLanguage: 'es-MX',
      publisher: { '@id': 'https://www.rabbitty.me/#organization' },
    },
    {
      '@type': 'MobileApplication',
      '@id': 'https://www.rabbitty.me/#app',
      name: 'Rabbitty',
      applicationCategory: 'LifestyleApplication',
      operatingSystem: 'iOS, iPadOS, Android, Web',
      description:
        'App de recompensas que devuelve Bunz por consumir en negocios afiliados; los Bunz se canjean en la red Rabbitty.',
      url: 'https://rabbitty.me/download',
      downloadUrl: 'https://apps.apple.com/mx/app/rabbitty/id6823055031',
      publisher: { '@id': 'https://www.rabbitty.me/#organization' },
    },
  ],
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="es" className="dark scroll-smooth overflow-x-hidden">
      <body className={`${inter.variable} antialiased bg-black text-white selection:bg-pink-500 selection:text-white overflow-x-hidden`}>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD) }}
        />
        {children}
      </body>
    </html>
  );
}
