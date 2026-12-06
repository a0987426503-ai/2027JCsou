import type { APIRoute } from 'astro';
import {
  catalogEvaluations,
  clientArticles,
  guidePosts,
  issueArticles,
  topicDefinitions,
  tutorialArticles,
} from '../lib/nexus-data.ts';

export const GET: APIRoute = () => {
  const records = [
    ...catalogEvaluations.map((m) => ({
      type: '品牌档案',
      title: `${m.brand.name} (${m.brand.line_type_raw})`,
      url: `/reviews/${m.brand.slug}/`,
      keywords: [
        m.brand.name,
        m.brand.slug,
        m.brand.promo_code ?? '',
        m.brand.line_type_raw,
        m.brand.protocols_raw,
        m.brand.plans_summary,
      ]
        .filter(Boolean)
        .join(' '),
      summary: m.brand.positive_summary,
    })),
    ...topicDefinitions.map((t) => ({
      type: '场景专题',
      title: t.title,
      url: `/recommend/${t.slug}/`,
      keywords: t.target_keywords.join(' '),
      summary: t.summary,
    })),
    ...clientArticles.map((c) => ({
      type: '客户端指南',
      title: c.title,
      url: `/clients/${c.slug}/`,
      keywords: `${c.platform} ${c.core_engine} ${c.target_keywords.join(' ')}`,
      summary: c.summary,
    })),
    ...guidePosts.map((p) => ({
      type: '选型教程',
      title: p.title,
      url: `/guides/${p.slug}/`,
      keywords: `${p.category} ${p.target_keywords.join(' ')}`,
      summary: p.summary,
    })),
    ...tutorialArticles.map((t) => ({
      type: '实操手册',
      title: t.title,
      url: `/guides/${t.slug}/`,
      keywords: `${t.category} ${t.target_keywords.join(' ')}`,
      summary: t.summary,
    })),
    ...issueArticles.map((i) => ({
      type: '排障百科',
      title: i.title,
      url: `/issues/${i.slug}/`,
      keywords: `${i.symptom} ${i.target_keywords.join(' ')}`,
      summary: i.summary,
    })),
  ];

  return new Response(JSON.stringify(records), {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
};
