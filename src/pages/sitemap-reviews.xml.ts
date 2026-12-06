import type { APIRoute } from 'astro';
import { buildUrlsetXml, getReviewSitemapRecords } from '../lib/xml-builders.ts';

export const GET: APIRoute = () => {
  return new Response(buildUrlsetXml(getReviewSitemapRecords()), {
    headers: { 'Content-Type': 'application/xml; charset=utf-8' },
  });
};
