import { getCategory } from '../config/categories.ts';
import { site } from '../config/site.ts';
import type { ArticleEntry, NoteEntry } from './articles/published.ts';
import { toTimestamp } from './format.ts';
import { articleRoute, noteRoute, toAbsoluteUrl } from './url.ts';

const author = { '@type': 'Person', name: site.author };

const website = {
  '@type': 'WebSite',
  name: site.name,
  alternateName: site.englishName,
  url: toAbsoluteUrl('/'),
};

export function websiteStructuredData() {
  return {
    '@context': 'https://schema.org',
    ...website,
    description: site.description,
    inLanguage: site.language,
    author,
  };
}

export function articleStructuredData({ data }: ArticleEntry) {
  const url = toAbsoluteUrl(articleRoute(data.slug));
  const category = getCategory(data.category);

  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'MedicalWebPage',
        '@id': url,
        url,
        name: `${data.title}（${data.englishTitle}）`,
        description: data.summary,
        inLanguage: site.language,
        isPartOf: website,
        author,
        // 指引類文章的主題不是疾病，不可以標示成 MedicalCondition
        about: {
          '@type': data.kind === 'guide' ? 'Thing' : 'MedicalCondition',
          name: data.title,
          alternateName: data.englishTitle,
        },
        audience: { '@type': 'PeopleAudience', audienceType: '病童家長與照顧者' },
        datePublished: toTimestamp(data.createdAt),
        dateModified: toTimestamp(data.updatedAt),
        ...(data.reviewedAt && {
          lastReviewed: data.reviewedAt,
          reviewedBy: { '@type': 'Person', name: data.reviewer },
        }),
        citation: data.references.map((reference) => ({
          '@type': 'CreativeWork',
          name: reference.title,
          author: reference.source,
          ...(reference.year && { datePublished: String(reference.year) }),
          url: reference.url ?? `https://doi.org/${reference.doi}`,
        })),
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { name: '首頁', item: toAbsoluteUrl('/') },
          { name: category.name, item: `${toAbsoluteUrl('/articles/')}#${category.id}` },
          { name: data.title, item: url },
        ].map((item, index) => ({ '@type': 'ListItem', position: index + 1, ...item })),
      },
    ],
  };
}

/** 閱讀筆記是一般文章，不可以標示成醫療網頁（MedicalWebPage） */
export function noteStructuredData({ data }: NoteEntry) {
  return {
    '@context': 'https://schema.org',
    '@type': 'Article',
    url: toAbsoluteUrl(noteRoute(data.slug)),
    headline: data.title,
    description: data.summary,
    inLanguage: site.language,
    isPartOf: website,
    author,
    about: {
      '@type': 'Book',
      name: data.book.title,
      author: data.book.authors.map((name) => ({ '@type': 'Person', name })),
    },
    datePublished: toTimestamp(data.createdAt),
    dateModified: toTimestamp(data.updatedAt),
  };
}
