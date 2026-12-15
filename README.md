# 11ty-tufte-starter

An [Eleventy](https://www.11ty.dev/) starter for Tufte-style blogs. Inspired by [tufte-like-astro-blog](https://github.com/Laurenfrost/tufte-like-astro-blog).

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/screenshot-dark.png">
  <img src="docs/images/screenshot-light.png" alt="A sample post with a numbered sidenote and a margin note in the right margin.">
</picture>

## Getting started

Requires Node.js 22 or later.

```sh
git clone https://github.com/nloding/11ty-tufte-starter.git my-blog
cd my-blog
npm install
npm start
```

Then edit `src/_data/site.js` and replace the sample posts in `src/posts/`.

`npm run build` writes the production site to `_site/`. `npm test` tests the theme and checks your site for broken links.

## Features

- Sidenotes, margin notes, margin figures, full-width figures, quotations, and epigraphs, as [shortcodes](docs/writing.md)
- Light and dark color schemes, with a toggle (the only client-side JavaScript)
- Syntax highlighting with [Shiki](https://shiki.style/) and math with [KaTeX](https://katex.org/), both rendered at build time
- Archive, category pages, drafts, and an optional table of contents per post
- Atom feed, sitemap, and Open Graph tags
- Interface text and dates that can be translated in `site.js`

## Your files

Keep your changes to these files, and theme updates will merge cleanly:

- `src/_data/site.js`: title, URL, navigation, footer, and interface text
- `src/index.md`, `src/about.md`, `src/404.md`, and any pages you add
- `src/posts/`: one directory per post, with its images
- `src/public/`: copied to the site root
- `src/_includes/css/custom.css`: style overrides, loaded last

See [Writing](docs/writing.md) for front matter and shortcodes, and the sample post in `src/posts/theme-tour/` for most of them in use. The pages in `src/style-guide/` are test fixtures; they render under `npm start` but are left out of `npm run build`.

## Implementation notes

- Colors are custom properties in `src/_includes/css/color-schemes.css`. Override them in `custom.css`, for both schemes.
- URLs in `custom.css` must be relative to `/assets/css/site.css`, such as `../../images/bg.png`.
- Add nav and footer icons to `glyphs` in `src/_includes/partials/icon.njk`, and code languages to `LANGUAGES` in `lib/shiki.js`.
- Images are copied as they are, with no resizing or conversion.
- Asset URLs have no content hash, so don't cache them as immutable.
- On small screens, notes open by tap or click only; the toggles can't be reached by keyboard.

## Deploying

Any static host works: build with `npm run build` and publish `_site/`. Two environment variables configure the build:

- `SITE_URL`: the site's origin, such as `https://example.com`. Overrides `url` in `site.js`. One of them is required for the feed, sitemap, canonical links, and Open Graph URLs.
- `PATH_PREFIX`: the path, when the site is served from a subfolder, such as `/blog/`.

See Eleventy's [deployment docs](https://www.11ty.dev/docs/deployment/) for specific hosts.

## Updating

```sh
git remote add upstream https://github.com/nloding/11ty-tufte-starter.git # once
git fetch upstream
git merge upstream/main
npm install && npm test
```

If you created your repository with **Use this template**, add `--allow-unrelated-histories` to the first merge.

## License

[MIT](LICENSE). Keep `LICENSE` and [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md), which covers the bundled fonts, KaTeX, and adapted code. Your own content is not covered by either.
