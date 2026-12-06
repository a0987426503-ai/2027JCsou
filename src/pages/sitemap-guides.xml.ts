import type { APIRoute } from 'astro';
import { buildUrlsetXml, getGuideSitemapRecords } from '../lib/xml-builders.ts';

export const GET: APIRoute = () => {
  return new Response(buildUrlsetXml(getGuideSitemapRecords()), {
    headers: { 'Content-Type': 'application/xml; charset=utf-8' },
  });
};
