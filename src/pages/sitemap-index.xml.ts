import type { APIRoute } from 'astro';
import { SUB_SITEMAP_FILES, buildSitemapIndexXml } from '../lib/xml-builders.ts';

export const GET: APIRoute = () => {
  return new Response(buildSitemapIndexXml([...SUB_SITEMAP_FILES]), {
    headers: { 'Content-Type': 'application/xml; charset=utf-8' },
  });
};
