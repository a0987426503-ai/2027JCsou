import type { APIRoute } from 'astro';
import {
  clientArticles,
  compareMatchups,
  guidePosts,
  issueArticles,
  nexusSite,
  rawBrands,
  topicDefinitions,
  tutorialArticles,
} from '../lib/nexus-data.ts';
import { escapeXml } from '../lib/xml-builders.ts';

export const GET: APIRoute = () => {
  const base = nexusSite.base_url.replace(/\/$/, '');
  const sitePubDate = new Date(`${nexusSite.data_updated_at}T00:00:00Z`).toUTCString();

  const corePages = [
    {
      title: `${nexusSite.site_name}：2027 专线节点核算与首页总览`,
      path: '/',
      description: nexusSite.site_tagline,
    },
    {
      title: `2027 六维参数排行榜与综合指数榜 - ${nexusSite.site_name}`,
      path: '/ranking/',
      description: '依据 2027 公开套餐定价、年付折合月均、每 GB 成本与稳健年限生成的六维参数榜单。',
    },
    {
      title: `2027 20 家收录服务商索引总览 - ${nexusSite.site_name}`,
      path: '/providers/',
      description: '全库 20 家机场服务商月付门槛、年付月均、专线架构与传输协议横向检索目录。',
    },
    {
      title: `2027 三梯队稳健评级矩阵 - ${nexusSite.site_name}`,
      path: '/tier-list/',
      description: '按运营年限、专线架构与资费结构划分的 2027 稳健梯队总览。',
    },
    {
      title: `2027 全库 57 档套餐原始参数总表 - ${nexusSite.site_name}`,
      path: '/database/',
      description: '20 家服务商、57 档公开套餐的周期、流量额度、每 GB 单价与折合月均全量明细表。',
    },
    {
      title: `2027 服务商 1v1 参数对比中心 - ${nexusSite.site_name}`,
      path: '/compare/',
      description: '66 组主流服务商 1v1 资费、专线协议与套餐性价比横向对比入口。',
    },
    {
      title: `2027 八大场景选型专题枢纽 - ${nexusSite.site_name}`,
      path: '/recommend/',
      description: '覆盖低价入门、年付高性价比、不限时流量、IEPL 专线、大流量与老牌稳定等八大选型专题。',
    },
    {
      title: `2027 技术指南与协议架构教程库 - ${nexusSite.site_name}`,
      path: '/guides/',
      description: '2027 机场选型蓝图、Mihomo/Clash 内核架构、专线传输与计费周期深度教程。',
    },
    {
      title: `2027 主流代理客户端配置与适配指南 - ${nexusSite.site_name}`,
      path: '/clients/',
      description: 'Clash Verge、Shadowrocket、v2rayN、sing-box、Stash 与 Quantumult X 适配教程。',
    },
    {
      title: `2027 常见订阅与连接故障排障手册 - ${nexusSite.site_name}`,
      path: '/issues/',
      description: '订阅同步异常、节点不可见、TLS 时钟偏移、TUN 路由隔离与晚高峰拥塞排障指南。',
    },
    {
      title: `2027 量化评测口径与评分公式说明 - ${nexusSite.site_name}`,
      path: '/methodology/',
      description: '公开参数权重、单位流量单价折算规则与三梯队归属计算口径说明。',
    },
    {
      title: `关于 ${nexusSite.site_name}`,
      path: '/about/',
      description: nexusSite.disclosure.neutrality_statement,
    },
    {
      title: `中立声明与推广披露 - ${nexusSite.site_name}`,
      path: '/disclaimer/',
      description: nexusSite.disclosure.affiliate_disclosure,
    },
    {
      title: `2027 数据修订与版本更新日志 - ${nexusSite.site_name}`,
      path: '/changelog/',
      description: '记录 2027 全库套餐参数校验、协议更新与站点架构升级历史。',
    },
  ];

  const feedEntries = [
    ...corePages.map((page) => ({
      title: page.title,
      link: `${base}${page.path}`,
      description: page.description,
      pubDate: sitePubDate,
    })),
    ...rawBrands.map((b) => ({
      title: `${b.name} 2027 资费参数评测与套餐核算 - ${nexusSite.site_name}`,
      link: `${base}/reviews/${b.slug}/`,
      description: b.positive_summary,
      pubDate: new Date(`${b.data_updated_at}T00:00:00Z`).toUTCString(),
    })),
    ...topicDefinitions.map((topic) => ({
      title: topic.title,
      link: `${base}/recommend/${topic.slug}/`,
      description: topic.summary,
      pubDate: new Date(`${topic.updated_at}T00:00:00Z`).toUTCString(),
    })),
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
    ...compareMatchups.map((pair) => ({
      title: `${pair.title} 2027 参数横评 - ${nexusSite.site_name}`,
      link: `${base}/compare/${pair.pair_slug}/`,
      description: `${pair.title} 2027 套餐资费、专线规格、传输协议与单位流量成本 1v1 对比。`,
      pubDate: sitePubDate,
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
  <lastBuildDate>${escapeXml(sitePubDate)}</lastBuildDate>
  <atom:link href="${escapeXml(`${base}/feed.xml`)}" rel="self" type="application/rss+xml" />
${itemsXml}
</channel>
</rss>
`;

  return new Response(rss, {
    headers: { 'Content-Type': 'application/rss+xml; charset=utf-8' },
  });
};
