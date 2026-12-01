'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ChevronRight } from 'lucide-react';
import { PlatformBridge } from '@/lib/platform';
import { UpdatesSubscribeForm } from '@/components/updates/UpdatesSubscribeForm';

interface ReleaseInfo {
  version: string | null;
  build: number | null;
  notes: string | null;
  publishedAt: string | null;
  downloadUrl?: string;
  testflightUrl?: string;
  appStoreUrl?: string;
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

const CATEGORY_LABEL: Record<string, string> = {
  PRODUCT: 'Producto',
  IMPROVEMENT: 'Mejora',
  FIX: 'Corrección',
  SECURITY: 'Seguridad',
};

function formatDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('es-MX', { day: '2-digit', month: 'long', year: 'numeric' });
}

/**
 * Update Log público: el blog de novedades de Rabbitty.
 * Cada entrada tiene URL estable (`/updates/<slug>`) para enlazarla desde un
 * comunicado de Bunzy Connect.
 */
export default function UpdatesPage() {
  const router = useRouter();
  const [posts, setPosts] = useState<UpdatePost[]>([]);
  const [releases, setReleases] = useState<Releases | null>(null);
  // En la app mostramos SOLO la descarga del dispositivo. La web general
  // (rabbitty.me/updates) es la que muestra ambas plataformas.
  const [platform, setPlatform] = useState<'ios' | 'android' | 'other'>('other');
  const [notice, setNotice] = useState<string | null>(null);
  const [audience, setAudience] = useState<'GENERAL' | 'RABBITTER' | 'BUSINESS'>('GENERAL');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const res = await fetch(`/api/updates?limit=50&audience=${audience}`);
        const data = await res.json();
        if (!res.ok || !data?.success) throw new Error(data?.error || 'No se pudieron cargar');
        if (alive) setPosts(Array.isArray(data.posts) ? data.posts : []);
      } catch (err) {
        if (alive) setError(err instanceof Error ? err.message : 'Error al cargar');
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const res = await fetch('/api/updates/releases');
        const data = await res.json();
        if (alive && res.ok && data?.success) {
          setReleases({ android: data.android ?? null, ios: data.ios ?? null });
        }
      } catch {
        /* la sección de descarga es opcional */
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get('subscribed') === '1') setNotice('Correo confirmado. Te avisaremos en la próxima versión.');
      else if (params.get('unsubscribed') === '1') setNotice('Te diste de baja de los avisos por correo.');
      else if (params.get('subscribe') === 'invalid') setNotice('El enlace de confirmación no es válido o ya se usó.');
    } catch {
      /* sin query string */
    }
    const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
    if (/iPad|iPhone|iPod/i.test(ua)) setPlatform('ios');
    else if (/Android/i.test(ua)) setPlatform('android');
    else setPlatform('other');
  }, []);

  const showAndroid = platform !== 'ios';
  const showIos = platform !== 'android';
  const activeRelease =
    platform === 'ios' ? releases?.ios : platform === 'android' ? releases?.android : null;
  const releaseTitle = activeRelease?.version
    ? `${platform === 'ios' ? 'iOS' : 'Android'} ${activeRelease.version}${activeRelease.build ? ` (${activeRelease.build})` : ''}`
    : releases?.android?.version || releases?.ios?.version
      ? `Rabbitty ${releases.android?.version || releases.ios?.version}`
      : 'Última versión';
  const releaseNotes =
    activeRelease?.notes || (platform === 'other' ? releases?.android?.notes || releases?.ios?.notes : null);

  const openExternal = (url: string | undefined | null) => {
    if (!url) return;
    PlatformBridge.hapticFeedback('light');
    try {
      void PlatformBridge.openExternalUrl(url);
    } catch {
      if (typeof window !== 'undefined') window.open(url, '_blank', 'noopener,noreferrer');
    }
  };

  return (
    <div
      style={{
        minHeight: '100dvh',
        background: 'radial-gradient(ellipse at top, rgba(233,30,99,0.10) 0%, #09090D 55%, #050507 100%)',
        color: '#fff',
        paddingBottom: 60,
      }}
    >
      <header
        style={{
          maxWidth: 720,
          margin: '0 auto',
          padding: 'calc(var(--safe-top, 0px) + 20px) 20px 8px',
          display: 'flex',
          alignItems: 'center',
          gap: 12,
        }}
      >
        <div
          style={{
            width: 44,
            height: 44,
            borderRadius: 16,
            overflow: 'hidden',
            background: 'linear-gradient(135deg, #FF2E93, #8B5CF6)',
            flexShrink: 0,
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/bunzy-avatar.png" alt="Rabbitty" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
        </div>
        <div style={{ minWidth: 0 }}>
          <p
            style={{
              margin: 0,
              fontSize: 9.5,
              fontWeight: 900,
              letterSpacing: 1.4,
              textTransform: 'uppercase',
              color: 'rgba(255,143,184,0.85)',
            }}
          >
            Rabbitty
          </p>
          <h1 style={{ margin: '2px 0 0', fontSize: 21, fontWeight: 900, letterSpacing: '-0.4px' }}>
            Novedades
          </h1>
        </div>
      </header>

      <main style={{ maxWidth: 720, margin: '0 auto', padding: '8px 20px 0' }}>
        {notice && (
          <div
            role="status"
            style={{
              border: '1px solid rgba(52,211,153,0.35)',
              background: 'rgba(52,211,153,0.10)',
              color: '#A7F3D0',
              borderRadius: 14,
              padding: '10px 12px',
              marginBottom: 14,
              fontSize: 12,
              fontWeight: 700,
            }}
          >
            {notice}
          </div>
        )}
        <p style={{ margin: '0 0 22px', fontSize: 13, color: 'rgba(255,255,255,0.55)', lineHeight: 1.6 }}>
          Lo que va cambiando en Rabbitty: producto, mejoras y correcciones. Cada novedad tiene un enlace permanente.
        </p>

        {(releases?.android || releases?.ios) && (
          <div
            style={{
              border: '1px solid rgba(233,30,99,0.30)',
              background: 'linear-gradient(180deg, rgba(233,30,99,0.12), rgba(139,92,246,0.06))',
              borderRadius: 20,
              padding: 16,
              marginBottom: 22,
            }}
          >
            <p style={{ margin: 0, fontSize: 10, fontWeight: 900, letterSpacing: 1.2, textTransform: 'uppercase', color: '#FF8FB8' }}>
              Descargar Rabbitty
            </p>
            <p style={{ margin: '4px 0 12px', fontSize: 16, fontWeight: 900 }}>
              {releaseTitle}
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {showAndroid && releases?.android?.downloadUrl && (
                <button
                  type="button"
                  onClick={() => openExternal(releases.android?.downloadUrl)}
                  style={{
                    width: '100%',
                    border: 'none',
                    borderRadius: 14,
                    background: 'linear-gradient(90deg,#E91E63,#8B5CF6)',
                    color: '#fff',
                    fontSize: 13,
                    fontWeight: 900,
                    padding: '12px 14px',
                    cursor: 'pointer',
                  }}
                >
                  Descargar APK Android
                </button>
              )}
              {showIos && (releases?.ios?.appStoreUrl || releases?.ios?.testflightUrl) && (
                <button
                  type="button"
                  onClick={() => openExternal(releases.ios?.appStoreUrl || releases.ios?.testflightUrl)}
                  style={{
                    width: '100%',
                    border: '1px solid rgba(255,255,255,0.16)',
                    borderRadius: 14,
                    background: 'rgba(255,255,255,0.06)',
                    color: '#fff',
                    fontSize: 13,
                    fontWeight: 900,
                    padding: '12px 14px',
                    cursor: 'pointer',
                  }}
                >
                  {releases.ios?.appStoreUrl ? 'Abrir App Store (iOS)' : 'Abrir TestFlight (iOS)'}
                </button>
              )}
            </div>
            {releaseNotes && (
              <p style={{ margin: '10px 0 0', fontSize: 11.5, lineHeight: 1.5, color: 'rgba(255,255,255,0.6)' }}>
                {releaseNotes}
              </p>
            )}
            <p style={{ margin: '8px 0 0', fontSize: 10.5, color: 'rgba(255,255,255,0.4)' }}>
              {platform === 'ios'
                ? 'iOS ya está en el App Store.'
                : platform === 'android'
                  ? 'Android es un build de prueba sin Firebase; el push nativo llegará después.'
                  : 'iOS en el App Store · Android con APK de prueba.'}
            </p>
          </div>
        )}

        <div style={{ display: 'flex', gap: 6, marginBottom: 14 }}>
          {(['GENERAL', 'RABBITTER', 'BUSINESS'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => { setAudience(tab); setLoading(true); }}
              style={{
                flex: 1,
                borderRadius: 12,
                border: audience === tab ? '1px solid rgba(233,30,99,0.45)' : '1px solid rgba(255,255,255,0.10)',
                background: audience === tab ? 'rgba(233,30,99,0.14)' : 'rgba(255,255,255,0.03)',
                color: audience === tab ? '#FF8FB8' : 'rgba(255,255,255,0.55)',
                fontSize: 11,
                fontWeight: 900,
                padding: '9px 10px',
                cursor: 'pointer',
              }}
            >
              {tab === 'GENERAL' ? 'General' : tab === 'RABBITTER' ? 'Para Rabbitter' : 'Para negocios'}
            </button>
          ))}
        </div>

        <UpdatesSubscribeForm />

        {loading && <p style={{ fontSize: 13, color: 'rgba(255,255,255,0.5)' }}>Cargando novedades…</p>}
        {!loading && error && <p style={{ fontSize: 13, color: '#FB7185' }}>{error}</p>}

        {!loading && !error && posts.length === 0 && (
          <div
            style={{
              border: '1px solid rgba(255,255,255,0.10)',
              background: 'rgba(255,255,255,0.03)',
              borderRadius: 18,
              padding: 24,
              textAlign: 'center',
            }}
          >
            <p style={{ margin: 0, fontSize: 14, fontWeight: 800 }}>Todavía no hay novedades</p>
            <p style={{ margin: '6px 0 0', fontSize: 12.5, color: 'rgba(255,255,255,0.5)' }}>
              Las actualizaciones aparecerán aquí y en tu chat de Bunzy.
            </p>
          </div>
        )}

        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {posts.map((post) => (
            <button
              key={post.slug}
              type="button"
              onClick={() => {
                PlatformBridge.hapticFeedback('light');
                router.push(`/updates/${post.slug}`);
              }}
              style={{
                textAlign: 'left',
                cursor: 'pointer',
                border: '1px solid rgba(255,255,255,0.10)',
                borderRadius: 18,
                background: 'linear-gradient(180deg, rgba(255,255,255,0.05), rgba(255,255,255,0.02))',
                padding: '16px 16px 14px',
                color: '#fff',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                {post.version && (
                  <span
                    style={{
                      fontSize: 10,
                      fontWeight: 900,
                      letterSpacing: 0.4,
                      borderRadius: 999,
                      padding: '2px 8px',
                      background: 'rgba(233,30,99,0.18)',
                      border: '1px solid rgba(233,30,99,0.35)',
                      color: '#FF8FB8',
                    }}
                  >
                    v{post.version}
                  </span>
                )}
                <span
                  style={{
                    fontSize: 9.5,
                    fontWeight: 900,
                    letterSpacing: 0.8,
                    textTransform: 'uppercase',
                    color: 'rgba(255,255,255,0.45)',
                  }}
                >
                  {CATEGORY_LABEL[post.category] || 'Producto'}
                </span>
                <span style={{ marginLeft: 'auto', fontSize: 10.5, color: 'rgba(255,255,255,0.4)' }}>
                  {formatDate(post.publishedAt)}
                </span>
              </div>

              <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <p style={{ margin: 0, fontSize: 16, fontWeight: 900, lineHeight: 1.3 }}>{post.title}</p>
                  <p
                    style={{
                      margin: '6px 0 0',
                      fontSize: 13,
                      lineHeight: 1.55,
                      color: 'rgba(255,255,255,0.62)',
                      display: '-webkit-box',
                      WebkitLineClamp: 2,
                      WebkitBoxOrient: 'vertical',
                      overflow: 'hidden',
                    }}
                  >
                    {post.summary}
                  </p>
                  {post.tags?.length > 0 && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 10 }}>
                      {post.tags.slice(0, 5).map((tag) => (
                        <span
                          key={tag}
                          style={{
                            fontSize: 10,
                            fontWeight: 700,
                            padding: '2px 7px',
                            borderRadius: 999,
                            background: 'rgba(255,255,255,0.06)',
                            color: 'rgba(255,255,255,0.55)',
                          }}
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
                <ChevronRight size={18} style={{ marginTop: 4, color: 'rgba(255,255,255,0.3)', flexShrink: 0 }} />
              </div>
            </button>
          ))}
        </div>
      </main>
    </div>
  );
}
