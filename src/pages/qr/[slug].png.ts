import type { APIRoute, GetStaticPaths } from 'astro';
import { getArticles } from '../../lib/articles/published.ts';
import { createQrPng } from '../../lib/qr.ts';
import { articleRoute, toAbsoluteUrl } from '../../lib/url.ts';

export const getStaticPaths = (async () =>
  (await getArticles()).map(({ data }) => ({
    params: { slug: data.slug },
  }))) satisfies GetStaticPaths;

export const GET: APIRoute = async ({ params }) => {
  const image = await createQrPng(toAbsoluteUrl(articleRoute(params.slug!)));
  return new Response(new Uint8Array(image), { headers: { 'Content-Type': 'image/png' } });
};
