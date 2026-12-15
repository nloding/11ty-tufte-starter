/**
 * Collections. The posts collection is defined by glob,
 * not by `tags: posts`, so a post's `tags` hold only what its author wrote.
 */

/**
 * Published posts, newest first. Drafts are excluded in every run mode.
 *
 * @param {{ getFilteredByGlob: (glob: string) => any[] }} collectionApi
 * @param {string} input The input directory, e.g. "./src/".
 */
export function posts(collectionApi, input) {
  return collectionApi
    .getFilteredByGlob(`${input}posts/*/index.md`)
    .filter((post) => post.data.draft !== true)
    .sort((a, b) => b.date - a.date);
}

// Adapted from tufte-like-astro-blog (MIT License; see THIRD_PARTY_NOTICES.md).
/**
 * The categories of `posts`, the most used first, then by name in `locale`.
 * Each keeps its posts in the order given (newest first for the `posts`
 * collection). An empty or colliding slug throws.
 *
 * @template {{ data: { categories?: string[] }, inputPath?: string }} T
 * @param {T[]} posts
 * @param {{ locale?: string, slugify: (name: string) => string }} options
 * @returns {{ name: string, slug: string, count: number, posts: T[] }[]}
 */
export function categories(posts, { locale, slugify }) {
  const byName = new Map();
  for (const post of posts) {
    for (const name of new Set(post.data.categories ?? [])) {
      if (!byName.has(name)) byName.set(name, []);
      byName.get(name).push(post);
    }
  }

  const bySlug = new Map();
  const list = [];
  for (const [name, items] of byName) {
    const slug = slugify(name);
    if (!slug) {
      throw new Error(
        `Category "${name}" (in ${items[0].inputPath}) has an empty URL slug; use letters or digits in its name.`,
      );
    }
    if (bySlug.has(slug)) {
      throw new Error(
        `Categories "${bySlug.get(slug)}" and "${name}" share the URL slug "${slug}"; rename one of them.`,
      );
    }
    bySlug.set(slug, name);
    list.push({ name, slug, count: items.length, posts: items });
  }

  return list.sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, locale));
}

/**
 * The pages `sitemap.xml` lists, sorted by URL: every HTML
 * page with a URL except the 404 page and the style-guide fixtures. Drafts
 * are never in collections, so they are not listed either.
 *
 * @template {{ url?: string | false, outputPath?: string | false, data: { draft?: boolean } }} T
 * @param {T[]} items Every collection item (`collectionApi.getAll()`).
 * @returns {T[]}
 */
export function sitemap(items) {
  return items
    .filter(
      (item) =>
        typeof item.url === "string" &&
        typeof item.outputPath === "string" &&
        item.outputPath.endsWith(".html") &&
        item.url !== "/404.html" &&
        !item.url.startsWith("/style-guide/") &&
        item.data.draft !== true,
    )
    .sort((a, b) => (a.url < b.url ? -1 : a.url > b.url ? 1 : 0));
}

/** @param {import("@11ty/eleventy").UserConfig} eleventyConfig */
export default function collections(eleventyConfig) {
  // The input directory is read when the collection is built, so builds with
  // another input directory (tests) find their own posts.
  eleventyConfig.addCollection("posts", (collectionApi) =>
    posts(collectionApi, eleventyConfig.directories.input),
  );
  // Category slugs come from the same `slugify` filter as the post's category
  // links (post.njk), so every link has its page. The locale is the site
  // data's, read from a post because collections do not receive global data.
  eleventyConfig.addCollection("categories", (collectionApi) => {
    const list = posts(collectionApi, eleventyConfig.directories.input);
    return categories(list, {
      locale: list[0]?.data.site?.locale,
      slugify: eleventyConfig.getFilter("slugify"),
    });
  });
  eleventyConfig.addCollection("sitemap", (collectionApi) => sitemap(collectionApi.getAll()));
}
