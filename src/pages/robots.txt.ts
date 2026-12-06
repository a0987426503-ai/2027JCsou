import type { APIRoute } from 'astro';
import { getNexusSiteOrigin } from '../lib/site-origin.ts';

export const GET: APIRoute = () => {
  const origin = getNexusSiteOrigin().replace(/\/$/, '');
  const body = `User-agent: *
Allow: /
Disallow: /search/

Sitemap: ${origin}/sitemap-index.xml
Sitemap: ${origin}/sitemap-0.xml
Sitemap: ${origin}/sitemap.xml
`;
  return new Response(body, {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
};
