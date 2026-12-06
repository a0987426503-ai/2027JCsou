import type { APIRoute } from 'astro';
import { buildUrlsetXml, getAllSitemapRecords } from '../lib/xml-builders.ts';

export const GET: APIRoute = () => {
  return new Response(buildUrlsetXml(getAllSitemapRecords()), {
    headers: { 'Content-Type': 'application/xml; charset=utf-8' },
  });
};
