import type { MetadataRoute } from 'next';
import { sql } from '@/lib/db';

export const dynamic = 'force-dynamic';

const BASE_URL = 'https://www.rabbitty.me';

const STATIC_PATHS: Array<{ path: string; priority: number; changeFrequency: MetadataRoute.Sitemap[number]['changeFrequency'] }> = [
  { path: '/', priority: 1, changeFrequency: 'weekly' },
  { path: '/download', priority: 0.9, changeFrequency: 'monthly' },
  { path: '/negocios', priority: 0.9, changeFrequency: 'monthly' },
  { path: '/support', priority: 0.8, changeFrequency: 'weekly' },
  { path: '/updates', priority: 0.7, changeFrequency: 'weekly' },
  { path: '/impresos', priority: 0.6, changeFrequency: 'monthly' },
  { path: '/roadmap', priority: 0.5, changeFrequency: 'monthly' },
  { path: '/whitepaper', priority: 0.5, changeFrequency: 'monthly' },
  { path: '/legal', priority: 0.4, changeFrequency: 'yearly' },
  { path: '/privacy', priority: 0.4, changeFrequency: 'yearly' },
  { path: '/terms', priority: 0.4, changeFrequency: 'yearly' },
  { path: '/data-deletion', priority: 0.3, changeFrequency: 'yearly' },
  { path: '/contrato', priority: 0.3, changeFrequency: 'yearly' },
];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();
  const entries: MetadataRoute.Sitemap = STATIC_PATHS.map((item) => ({
    url: `${BASE_URL}${item.path === '/' ? '' : item.path}`,
    lastModified: now,
    changeFrequency: item.changeFrequency,
    priority: item.priority,
  }));

  // Landings de negocios afiliados (subdominio slug.rabbitty.me).
  if (sql) {
    try {
      const rows = (await sql`
        SELECT slug FROM "ownedBusinesses"
        WHERE slug IS NOT NULL
          AND ("status" = 'APPROVED' OR "status" = 'ACTIVE' OR "status" = 'active')
          AND COALESCE(sandbox, false) = false
          AND (name IS NULL OR name !~* '(demo|test|entrenamiento|prueba)')
        ORDER BY "updatedAt" DESC NULLS LAST
        LIMIT 500
      `) as Array<{ slug: string | null }>;
      for (const row of rows) {
        const slug = (row.slug || '').trim().toLowerCase();
        if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) continue;
        entries.push({
          url: `https://${slug}.rabbitty.me`,
          lastModified: now,
          changeFrequency: 'weekly',
          priority: 0.7,
        });
      }
    } catch (err) {
      console.error('[sitemap] no se pudieron leer negocios:', err instanceof Error ? err.message : err);
    }
  }

  return entries;
}
