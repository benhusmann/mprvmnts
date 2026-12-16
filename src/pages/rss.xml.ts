import rss from '@astrojs/rss';
import type { APIContext } from 'astro';
import { getPosts, excerpt, catOf, SITE } from '../lib/site';

export async function GET(context: APIContext) {
  const posts = (await getPosts()).slice(0, 30);
  return rss({
    title: SITE.title,
    description: SITE.description,
    site: context.site!,
    items: posts.map((p) => ({
      title: p.data.title,
      pubDate: p.data.date,
      description: excerpt(p, 300),
      link: `/${p.id}/`,
      categories: [catOf(p).name],
    })),
  });
}
