import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

const posts = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/posts' }),
  schema: z.object({
    title: z.string(),
    date: z.coerce.date(),
    categories: z.array(z.string()).default([]),
    tags: z.array(z.string()).default([]),
    cover: z.string().optional(),
    description: z.string().optional(),
    draft: z.boolean().default(false),
    source: z.string().optional(),
    comments: z
      .array(z.object({ author: z.string(), date: z.coerce.date(), text: z.string() }))
      .default([]),
  }),
});

export const collections = { posts };
