#!/usr/bin/env node
// npm run new "Post title" [category]
// Creates src/content/posts/<slug>.md and a public/media/YYYY/MM/ folder for its images.
import fs from 'node:fs';
import path from 'node:path';

const [title, category] = process.argv.slice(2);
if (!title) {
  console.log('Usage: npm run new "Post title" [category]');
  process.exit(1);
}
const slug = title.toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_]+/g, '-');
const now = new Date();
const pad = (n) => String(n).padStart(2, '0');
const date = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(now.getHours())}:${pad(now.getMinutes())}:00`;
const mediaDir = `public/media/${now.getFullYear()}/${pad(now.getMonth() + 1)}`;
const file = path.join('src/content/posts', `${slug}.md`);
if (fs.existsSync(file)) {
  console.error(`${file} already exists.`);
  process.exit(1);
}
fs.mkdirSync(mediaDir, { recursive: true });
fs.writeFileSync(file, `---
title: ${JSON.stringify(title)}
date: ${date}
categories: [${category ? JSON.stringify(category) : ''}]
tags: []
# cover: /${mediaDir.replace('public/', '')}/photo.jpg
draft: true
---

Write here. Put images in ${mediaDir}/ and add them like this:

![What the photo shows](/${mediaDir.replace('public/', '')}/photo.jpg)
`);
console.log(`Created ${file}\nImages go in ${mediaDir}/\nRemove "draft: true" when it's ready.`);
