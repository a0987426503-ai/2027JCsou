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
      title: `2027 机场推荐与专线评测总榜：稳定高速、性价比方案优选 - ${nexusSite.site_name}`,
      path: '/',
      description: nexusSite.site_tagline,
    },
    {
      title: `2027 稳定机场推荐排行榜：6 大实测维度精选榜单 - ${nexusSite.site_name}`,
      path: '/ranking/',
      description: '2027 稳定机场推荐与高速专线榜单，从综合实力、年付折合月均、流量单价、低门槛月付、大流量方案及运营年限六大维度横向排位。',
    },
    {
      title: `机场推荐 2027 精选汇总：20 家稳定高速专线机场横向对照 - ${nexusSite.site_name}`,
      path: '/providers/',
      description: '20 家热门稳定机场月付门槛、年付月均、专线架构与传输协议横向对照目录。',
    },
    {
      title: `2027 靠谱老牌机场推荐梯队榜：稳健度与线路分级指南 - ${nexusSite.site_name}`,
      path: '/tier-list/',
      description: '按运营年限、专线架构与资费结构划分的 2027 稳健梯队评级指南。',
    },
    {
      title: `2027 好用机场推荐套餐对比：主流方案价格区间与单价速查 - ${nexusSite.site_name}`,
      path: '/database/',
      description: '20 家热门机场、57 档公开套餐的周期、流量额度、每 GB 单价与折合月均对比一览。',
    },
    {
      title: `2027 专线机场推荐 1v1 对比中心：热门机场硬核横评 - ${nexusSite.site_name}`,
      path: '/compare/',
      description: '66 组主流机场 1v1 资费、专线协议与套餐性价比横向对比入口。',
    },
    {
      title: `2027 机场推荐场景专题：按预算、协议与大流量精准选型 - ${nexusSite.site_name}`,
      path: '/recommend/',
      description: '覆盖低价入门、年付高性价比、不限时流量、IEPL 专线、大流量与老牌稳定等八大选型专题。',
    },
    {
      title: `2027 机场推荐选购攻略与协议教程库 - ${nexusSite.site_name}`,
      path: '/guides/',
      description: '2027 机场选型总纲、Mihomo/Clash 内核架构、专线传输、安全防坑与进阶分流调优教程。',
    },
    {
      title: `2027 好用梯子软件推荐与客户端配置教程 - ${nexusSite.site_name}`,
      path: '/clients/',
      description: 'Clash Verge、Shadowrocket、v2rayN、sing-box、Stash、Quantumult X、Surge 与 Hiddify Next 配置教程。',
    },
    {
      title: `2027 机场连接故障与晚高峰卡顿排障手册 - ${nexusSite.site_name}`,
      path: '/issues/',
      description: '订阅同步异常、节点不可见、TLS 时钟偏移、TUN 路由隔离、IPv6/WebRTC 防泄漏、流媒体 AI 解锁与晚高峰拥塞排障指南。',
    },
    {
      title: `2027 机场推荐评测标准与三梯队稳健评级说明 - ${nexusSite.site_name}`,
      path: '/methodology/',
      description: '公开评测权重、单位流量单价折算规则与三梯队归属计算口径说明。',
    },
    {
      title: `关于 ${nexusSite.site_name}：2027 稳定专线机场评测与选型指南`,
      path: '/about/',
      description: nexusSite.disclosure.neutrality_statement,
    },
    {
      title: `中立评测原则与合作披露声明 - ${nexusSite.site_name}`,
      path: '/disclaimer/',
      description: nexusSite.disclosure.affiliate_disclosure,
    },
    {
      title: `2027 机场推荐站点更新日志与全站数据修订记录 - ${nexusSite.site_name}`,
      path: '/changelog/',
      description: '记录 2027 全站套餐校对、排名机制升级与 24 篇纯干货文章扩充历史。',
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
      title: `${b.name} 怎么样？2027 机场推荐评测与 ${b.line_type_raw} 套餐体验 - ${nexusSite.site_name}`,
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
      title: `${pair.title} 哪家好？2027 专线机场推荐 1v1 对比 - ${nexusSite.site_name}`,
      link: `${base}/compare/${pair.pair_slug}/`,
      description: `${pair.title} 2027 套餐资费、专线架构、传输协议与单位流量成本 1v1 对比。`,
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
