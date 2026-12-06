import type { APIRoute } from 'astro';
import { buildUrlsetXml, getTopicSitemapRecords } from '../lib/xml-builders.ts';

export const GET: APIRoute = () => {
  return new Response(buildUrlsetXml(getTopicSitemapRecords()), {
    headers: { 'Content-Type': 'application/xml; charset=utf-8' },
  });
};
