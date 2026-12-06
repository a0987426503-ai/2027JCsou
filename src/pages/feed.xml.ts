import type { APIRoute } from 'astro';
import {
  clientArticles,
  guidePosts,
  issueArticles,
  nexusSite,
  topicDefinitions,
  tutorialArticles,
} from '../lib/nexus-data.ts';
import { escapeXml } from '../lib/xml-builders.ts';

export const GET: APIRoute = () => {
  const base = nexusSite.base_url.replace(/\/$/, '');

  const feedEntries = [
    {
      title: `${nexusSite.site_name}：2027 专线节点核算与首页总览`,
      link: `${base}/`,
      description: nexusSite.site_tagline,
      pubDate: new Date(`${nexusSite.data_updated_at}T00:00:00Z`).toUTCString(),
    },
    ...clientArticles.map((c) => ({
      title: c.title,
      link: `${base}/clients/${c.slug}/`,
      description: c.summary,
      pubDate: new Date(`${c.updated_at}T00:00:00Z`).toUTCString(),
    })),
    ...guidePosts.map((p) => ({
      title: p.title,
      link: `${base}/guides/${p.slug}/`,
      description: p.summary,
      pubDate: new Date(`${p.updated_at}T00:00:00Z`).toUTCString(),
    })),
    ...tutorialArticles.map((t) => ({
      title: t.title,
      link: `${base}/guides/${t.slug}/`,
      description: t.summary,
      pubDate: new Date(`${t.updated_at}T00:00:00Z`).toUTCString(),
    })),
    ...issueArticles.map((i) => ({
      title: i.title,
      link: `${base}/issues/${i.slug}/`,
      description: i.summary,
      pubDate: new Date(`${i.updated_at}T00:00:00Z`).toUTCString(),
    })),
    ...topicDefinitions.map((topic) => ({
      title: topic.title,
      link: `${base}/recommend/${topic.slug}/`,
      description: topic.summary,
      pubDate: new Date(`${topic.updated_at}T00:00:00Z`).toUTCString(),
    })),
  ];

  const itemsXml = feedEntries
    .map(
      (item) => `  <item>
    <title>${escapeXml(item.title)}</title>
    <link>${escapeXml(item.link)}</link>
    <guid isPermaLink="true">${escapeXml(item.link)}</guid>
    <description>${escapeXml(item.description)}</description>
    <pubDate>${escapeXml(item.pubDate)}</pubDate>
  </item>`,
    )
    .join('\n');

  const rss = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
<channel>
  <title>${escapeXml(nexusSite.site_name)}</title>
  <link>${escapeXml(base)}/</link>
  <description>${escapeXml(nexusSite.site_tagline)}</description>
  <language>zh-CN</language>
  <lastBuildDate>${escapeXml(new Date(`${nexusSite.data_updated_at}T00:00:00Z`).toUTCString())}</lastBuildDate>
  <atom:link href="${escapeXml(`${base}/feed.xml`)}" rel="self" type="application/rss+xml" />
${itemsXml}
</channel>
</rss>
`;

  return new Response(rss, {
    headers: { 'Content-Type': 'application/rss+xml; charset=utf-8' },
  });
};
