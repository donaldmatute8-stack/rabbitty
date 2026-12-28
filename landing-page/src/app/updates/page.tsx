import type { Metadata } from 'next';
import Link from 'next/link';
import Image from 'next/image';
import { UpdatesSubscribeForm } from '@/components/UpdatesSubscribeForm';
import {
  ArrowRight,
  Download,
  Smartphone,
  Sparkles,
  ShieldCheck,
  Newspaper,
  Gift,
  MapPin,
} from 'lucide-react';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Novedades y descargas',
  description:
    'Descarga Rabbitty para iPhone desde el App Store o instala el APK de Android. Novedades, versiones y notas de cada actualización.',
  alternates: { canonical: 'https://www.rabbitty.me/updates' },
};

interface ReleaseInfo {
  version: string | null;
  build: number | null;
  notes: string | null;
  fileSize: number | null;
  publishedAt: string | null;
  downloadUrl?: string;
  appStoreUrl?: string;
  testflightUrl?: string;
}

interface Releases {
  android: ReleaseInfo | null;
  ios: ReleaseInfo | null;
}

interface UpdatePost {
  slug: string;
  version: string | null;
  title: string;
  summary: string;
  category: string;
  tags: string[];
  coverUrl: string | null;
  publishedAt: string;
}

const APP_STORE_URL = 'https://apps.apple.com/mx/app/rabbitty/id6823055031';
const ANDROID_FALLBACK = 'https://admin.rabbitty.me/api/releases/android/latest';
const APP_URL = 'https://app.rabbitty.me';

const CATEGORY_LABEL: Record<string, string> = {
  PRODUCT: 'Producto',
  IMPROVEMENT: 'Mejora',
  FIX: 'Corrección',
  SECURITY: 'Seguridad',
};

function formatDate(value: string | null) {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('es-MX', { day: '2-digit', month: 'long', year: 'numeric' });
}

function formatSize(bytes: number | null) {
  if (!bytes) return null;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

async function loadUpdates(): Promise<{ releases: Releases; posts: UpdatePost[] }> {
  const fallback: Releases = {
    android: null,
    ios: {
      version: '2.5',
      build: 21,
      notes: null,
      fileSize: null,
      publishedAt: null,
      appStoreUrl: APP_STORE_URL,
    },
  };
  try {
    const [releasesRes, postsRes] = await Promise.all([
      fetch(`${APP_URL}/api/updates/releases`, { cache: 'no-store' }),
      fetch(`${APP_URL}/api/updates?limit=12`, { cache: 'no-store' }),
    ]);
    const releasesJson = releasesRes.ok ? await releasesRes.json() : null;
    const postsJson = postsRes.ok ? await postsRes.json() : null;
    return {
      releases: {
        android: releasesJson?.android ?? null,
        ios: releasesJson?.ios ?? fallback.ios,
      },
      posts: Array.isArray(postsJson?.posts) ? postsJson.posts : [],
    };
  } catch {
    return { releases: fallback, posts: [] };
  }
}

export default async function UpdatesLandingPage() {
  const { releases, posts } = await loadUpdates();
  const latestVersion = releases.android?.version || releases.ios?.version || '2.5';
  const android = releases.android;
  const ios = releases.ios;
  const iosUrl = ios?.appStoreUrl || APP_STORE_URL;

  return (
    <div className="min-h-screen bg-[#050308] text-white">
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-40 left-1/2 h-[520px] w-[820px] -translate-x-1/2 rounded-full bg-pink-600/20 blur-[140px]" />
        <div className="absolute bottom-0 right-0 h-[420px] w-[520px] rounded-full bg-violet-600/15 blur-[130px]" />
      </div>

      <header className="relative z-10 mx-auto flex max-w-6xl items-center justify-between px-5 py-6">
        <Link href="/" className="flex items-center gap-3">
          <Image src="/logo_conejo.png" alt="Rabbitty" width={42} height={42} className="rounded-xl" />
          <div>
            <p className="m-0 text-[10px] font-black uppercase tracking-[0.25em] text-pink-400">Rabbitty</p>
            <p className="m-0 text-sm font-black">Novedades y descargas</p>
          </div>
        </Link>
        <Link
          href="/download"
          className="rounded-full border border-white/10 bg-white/5 px-4 py-2 text-[11px] font-black text-white/80 transition hover:bg-white/10"
        >
          Descargar
        </Link>
      </header>

      <main className="relative z-10 mx-auto max-w-6xl px-5 pb-24">
        <section className="grid gap-8 py-10 lg:grid-cols-[1.1fr_0.9fr] lg:items-center">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-pink-500/30 bg-pink-500/10 px-3 py-1 text-[10px] font-black uppercase tracking-[0.2em] text-pink-300">
              <Sparkles className="h-3.5 w-3.5" />
              Versión {latestVersion}
            </span>
            <h1 className="mt-5 text-4xl font-black leading-[1.05] tracking-tight sm:text-6xl">
              Todo lo nuevo de Rabbitty, en un solo lugar.
            </h1>
            <p className="mt-5 max-w-xl text-sm leading-relaxed text-white/60 sm:text-base">
              Descarga la app para tu dispositivo, revisa las notas de cada versión y entérate de lo que
              estamos construyendo: economía Bunz, POS, ofertas y el mapa de Freehands.
            </p>

            <div className="mt-7 grid gap-3 sm:grid-cols-2">
              <a
                href={iosUrl}
                className="group flex items-center justify-between rounded-2xl border border-pink-400/40 bg-gradient-to-r from-pink-600 to-rose-600 px-4 py-4 shadow-xl shadow-pink-600/20 transition hover:scale-[1.01]"
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/20 bg-black/25">
                    <Smartphone className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="m-0 text-[9px] font-black uppercase tracking-[0.18em] text-pink-100/90">iOS / iPhone</p>
                    <p className="m-0 text-sm font-black">Descargar en App Store</p>
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 opacity-80" />
              </a>

              {android ? (
                <a
                  href={android.downloadUrl || ANDROID_FALLBACK}
                  className="group flex items-center justify-between rounded-2xl border border-white/15 bg-white/[0.04] px-4 py-4 transition hover:bg-white/[0.08]"
                >
                  <div className="flex items-center gap-3">
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/10 bg-white/5">
                      <Download className="h-5 w-5 text-pink-300" />
                    </div>
                    <div>
                      <p className="m-0 text-[9px] font-black uppercase tracking-[0.18em] text-white/50">Android</p>
                      <p className="m-0 text-sm font-black">
                        APK {android.version}
                        {android.build ? ` (${android.build})` : ''}
                      </p>
                      {formatSize(android.fileSize) && (
                        <p className="m-0 text-[10px] text-white/40">{formatSize(android.fileSize)} · build de prueba</p>
                      )}
                    </div>
                  </div>
                  <ArrowRight className="h-4 w-4 opacity-60" />
                </a>
              ) : (
                <div className="flex items-center justify-between rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-4 opacity-60">
                  <div className="flex items-center gap-3">
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/10 bg-white/5">
                      <Download className="h-5 w-5" />
                    </div>
                    <div>
                      <p className="m-0 text-[9px] font-black uppercase tracking-[0.18em] text-white/40">Android</p>
                      <p className="m-0 text-sm font-black">Próximamente</p>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-[11px] font-semibold text-white/40">
              <span className="inline-flex items-center gap-1.5"><ShieldCheck className="h-3.5 w-3.5 text-emerald-400" /> Firma oficial</span>
              <span className="inline-flex items-center gap-1.5"><Gift className="h-3.5 w-3.5 text-pink-300" /> Bunz y recompensas</span>
              <span className="inline-flex items-center gap-1.5"><MapPin className="h-3.5 w-3.5 text-violet-300" /> 626 Café y más</span>
            </div>
          </div>

          <div className="relative overflow-hidden rounded-[32px] border border-white/10 bg-gradient-to-b from-white/[0.06] to-white/[0.01] p-4 shadow-2xl">
            <div className="relative aspect-[4/5] overflow-hidden rounded-[24px] bg-[#0A0510]">
              <Image src="/626cafe-hero.jpg" alt="Rabbitty en 626 Café" fill className="object-cover opacity-90" priority />
              <div className="absolute inset-0 bg-gradient-to-t from-black via-black/20 to-transparent" />
              <div className="absolute bottom-0 left-0 right-0 p-5">
                <p className="m-0 text-[10px] font-black uppercase tracking-[0.2em] text-pink-300">En producción</p>
                <p className="m-0 mt-1 text-xl font-black">Economía Bunz + POS</p>
                <p className="m-0 mt-1 text-[11px] text-white/60">Canjea, valida y acumula en el mismo ecosistema.</p>
              </div>
            </div>
          </div>
        </section>

        <section className="mt-8 max-w-2xl">
          <UpdatesSubscribeForm />
        </section>

        <section className="mt-6 grid gap-4 md:grid-cols-3">
          {[
            ['Economía Bunz', 'Canje con código, respaldo por negocio y devolución automática al vencer.'],
            ['POS con cajas', 'Turnos por caja, pedidos desde la app y alerta fullscreen en el local.'],
            ['Freehands v2', 'Mapa minimalista con buscador, GPS, Bunzy y pines de comercios.'],
          ].map(([title, text]) => (
            <div key={title} className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
              <p className="m-0 text-sm font-black">{title}</p>
              <p className="m-0 mt-2 text-[12px] leading-relaxed text-white/50">{text}</p>
            </div>
          ))}
        </section>

        <section className="mt-12">
          <div className="flex items-end justify-between gap-4">
            <div>
              <p className="m-0 text-[10px] font-black uppercase tracking-[0.22em] text-pink-400">Update log</p>
              <h2 className="m-0 mt-1 text-2xl font-black">Novedades</h2>
            </div>
            <Link href={`${APP_URL}/updates`} className="text-[11px] font-black text-pink-300 hover:text-pink-200">
              Ver todas →
            </Link>
          </div>

          {posts.length === 0 ? (
            <div className="mt-6 rounded-2xl border border-white/10 bg-white/[0.03] p-6 text-center">
              <Newspaper className="mx-auto h-6 w-6 text-white/30" />
              <p className="m-0 mt-3 text-sm font-black">Todavía no hay novedades</p>
              <p className="m-0 mt-1 text-[12px] text-white/40">La próxima actualización aparecerá aquí.</p>
            </div>
          ) : (
            <div className="mt-6 grid gap-4 md:grid-cols-2">
              {posts.map((post) => (
                <a
                  key={post.slug}
                  href={`${APP_URL}/updates/${post.slug}`}
                  className="group rounded-2xl border border-white/10 bg-white/[0.03] p-5 transition hover:border-pink-500/30 hover:bg-white/[0.05]"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    {post.version && (
                      <span className="rounded-full border border-pink-500/30 bg-pink-500/10 px-2 py-0.5 text-[9px] font-black text-pink-300">
                        v{post.version}
                      </span>
                    )}
                    <span className="text-[9px] font-black uppercase tracking-[0.16em] text-white/40">
                      {CATEGORY_LABEL[post.category] || 'Producto'}
                    </span>
                    <span className="ml-auto text-[10px] text-white/35">{formatDate(post.publishedAt)}</span>
                  </div>
                  <p className="m-0 mt-3 text-base font-black leading-snug group-hover:text-pink-100">{post.title}</p>
                  <p className="m-0 mt-2 line-clamp-2 text-[12px] leading-relaxed text-white/50">{post.summary}</p>
                  <span className="mt-4 inline-flex items-center gap-1 text-[10px] font-black text-pink-300">
                    Leer novedad <ArrowRight className="h-3 w-3" />
                  </span>
                </a>
              ))}
            </div>
          )}
        </section>

        <footer className="mt-14 flex flex-col items-center justify-between gap-3 border-t border-white/10 pt-6 text-[10px] text-white/35 sm:flex-row">
          <span>Rabbitty · {new Date().getFullYear()}</span>
          <div className="flex gap-4">
            <Link href="/" className="hover:text-white/70">Inicio</Link>
            <Link href="/download" className="hover:text-white/70">Descargar</Link>
            <Link href="/legal" className="hover:text-white/70">Legal</Link>
          </div>
        </footer>
      </main>
    </div>
  );
}
