import type { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: ['/api/', '/pay/', '/re-onboarding/', '/ritual', '/scan', '/app'],
      },
      {
        // Motores de respuesta / asistentes LLM: permitir contenido público
        // para citas y descubrimiento (AEO/GEO).
        userAgent: [
          'GPTBot',
          'OAI-SearchBot',
          'ChatGPT-User',
          'PerplexityBot',
          'ClaudeBot',
          'Claude-Web',
          'Google-Extended',
          'Applebot-Extended',
          'CCBot',
        ],
        allow: '/',
        disallow: ['/api/', '/pay/', '/re-onboarding/', '/ritual', '/scan', '/app'],
      },
    ],
    sitemap: 'https://www.rabbitty.me/sitemap.xml',
    host: 'https://www.rabbitty.me',
  };
}
