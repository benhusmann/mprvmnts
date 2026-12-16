import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import { CATEGORY_SLUGS, TEMPLATES } from './data/categories';

const posts = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/posts' }),
  schema: z.object({
    title: z.string(),
    date: z.coerce.date(),
    category: z.enum(CATEGORY_SLUGS),
    template: z.enum(TEMPLATES).optional(), // overrides the category default
    tags: z.array(z.string()).default([]),
    cover: z.string().optional(), // home card / Latest image; lists: the square cover
    excerpt: z.string().optional(), // else taken from the first paragraph
    draft: z.boolean().default(false),
    source: z.string().optional(),
    music_kind: z.enum(['mine', 'share']).optional(),
    bandcamp: z.string().url().optional(),
    // Year-end lists
    year: z.number().optional(),
    mix: z
      .object({
        service: z.string().default('spotify'),
        url: z.string().url().optional(),
        minutes: z.number().optional(),
        genres: z.string().optional(),
      })
      .optional(),
    entries: z
      .array(
        z.object({
          num: z.string(),
          title: z.string(),
          artist: z.string(),
          lyric: z.string().optional(),
          video: z.string().url().optional(),
          link: z.string().url().optional(),
          note: z.string().optional(),
        }),
      )
      .default([]),
    comments: z
      .array(z.object({ author: z.string(), date: z.coerce.date(), text: z.string() }))
      .default([]),
  }),
});

export const collections = { posts };
