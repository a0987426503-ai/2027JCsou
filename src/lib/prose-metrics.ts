import type {
  ArticleSection,
  ClientArticleRecord,
  GuidePostRecord,
  IssueArticleRecord,
  TutorialArticleRecord,
} from '../types/nexus.ts';

function collectSectionsProse(sections: readonly ArticleSection[]): string {
  return sections
    .map((sec) => [sec.heading, ...sec.paragraphs, ...(sec.bullets ?? [])].join(' '))
    .join(' ');
}

export function extractClientProse(item: ClientArticleRecord): string {
  return [
    item.title,
    item.summary,
    collectSectionsProse(item.sections),
    item.steps.join(' '),
    item.faqs.map((f) => `${f.q} ${f.a}`).join(' '),
  ].join(' ');
}

export function extractPostProse(item: GuidePostRecord): string {
  return [
    item.title,
    item.summary,
    collectSectionsProse(item.sections),
    item.steps.join(' '),
    item.faqs.map((f) => `${f.q} ${f.a}`).join(' '),
  ].join(' ');
}

export function extractTutorialProse(item: TutorialArticleRecord): string {
  return [
    item.title,
    item.summary,
    collectSectionsProse(item.sections),
    item.steps.join(' '),
    item.faqs.map((f) => `${f.q} ${f.a}`).join(' '),
  ].join(' ');
}

export function extractIssueProse(item: IssueArticleRecord): string {
  return [
    item.title,
    item.summary,
    collectSectionsProse(item.sections),
    item.steps.join(' '),
    item.faqs.map((f) => `${f.q} ${f.a}`).join(' '),
  ].join(' ');
}

export function countArticleCharacters(text: string): number {
  return text.replace(/\s+/g, '').length;
}
