import rss from '@astrojs/rss';
import type { APIRoute } from 'astro';
import { getCategory } from '../config/categories.ts';
import { site } from '../config/site.ts';
import { getArticles } from '../lib/articles/published.ts';
import { toTimestamp } from '../lib/format.ts';
import { articleRoute, toAbsoluteUrl } from '../lib/url.ts';

export const GET: APIRoute = async () => {
  const articles = await getArticles();
  return rss({
    title: site.name,
    description: site.description,
    site: toAbsoluteUrl('/'),
    customData: `<language>${site.language}</language>`,
    items: articles
      .map(({ data }) => ({
        title: `${data.title}（${data.englishTitle}）`,
        link: toAbsoluteUrl(articleRoute(data.slug)),
        description: data.summary,
        categories: [getCategory(data.category).name],
        pubDate: new Date(toTimestamp(data.updatedAt)),
      }))
      .sort((a, b) => b.pubDate.getTime() - a.pubDate.getTime()),
  });
};
