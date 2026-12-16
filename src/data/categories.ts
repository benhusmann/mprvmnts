// The seven categories, in their fixed order. They drive the nav, the
// numbering, each post's default template and the home page sections.
// To retire one (e.g. The Grocer moving to its own site), remove it here,
// or give it an `href` to link out instead of a listing page.
// The defaults must match DEFAULTS in scripts/apply-categories.py.

export const TEMPLATES = ['image', 'image-text', 'video', 'short', 'long', 'media', 'list'] as const;
export type Template = (typeof TEMPLATES)[number];

export interface Category {
  slug: string;
  name: string;
  short?: string; // name on the phone tiles, where space is tight
  template: Template; // default template for posts in this category
  href?: string; // set to link the nav item somewhere else instead
  home?: string[]; // post slugs to show on the home page, in order, instead of the newest
}

export const CATEGORIES: Category[] = [
  { slug: 'art', name: 'Art', template: 'image' },
  { slug: 'pinball', name: 'Pinball', template: 'image' },
  { slug: 'music', name: 'Music', template: 'media' },
  { slug: 'projects', name: 'Projects', template: 'image-text' },
  { slug: 'photography', name: 'Photography', short: 'Photo', template: 'image' },
  { slug: 'writing', name: 'Writing', template: 'long' },
  {
    slug: 'the-grocer', name: 'The Grocer', short: 'Grocer', template: 'image-text',
    home: ['cut-watermelon', 'lemon', 'buddhas-hand-at-the-g40'],
  },
];

export const CATEGORY_SLUGS = CATEGORIES.map((c) => c.slug) as [string, ...string[]];
