import type { APIRoute } from 'astro';
import { buildUrlsetXml, getCompareSitemapRecords } from '../lib/xml-builders.ts';

export const GET: APIRoute = () => {
  return new Response(buildUrlsetXml(getCompareSitemapRecords()), {
    headers: { 'Content-Type': 'application/xml; charset=utf-8' },
  });
};
