# Third-Party Notices

For sites built from this starter:

- Deploy this file and the license files with the site. The build copies them
  to `THIRD_PARTY_NOTICES.txt`, `assets/fonts/*/` (beside the fonts), and
  `assets/katex/`; the licenses below require them, so do not delete them
  from `_site/`.
- If you add third-party material, such as a font, an image, or code, add an
  entry for it here: what it is, its source, its license and copyright, and,
  where the license requires it, the license text or a license file deployed
  beside it.

This project is licensed under the MIT License (see `LICENSE`). That license
does not cover the third-party material listed below. Each component keeps its
own copyright and license, as stated in its entry. In particular, the EB
Garamond font files are licensed under the SIL Open Font License, Version 1.1,
and are excluded from the project's MIT grant. So are the KaTeX font files,
which are licensed under the same license.

The build copies this file to `/THIRD_PARTY_NOTICES.txt`. Paths below are
relative to the repository; in the built site, `src/assets/fonts/` is served as
`/assets/fonts/`, and the stylesheet compiled from `src/assets/css/site.css` as
`/assets/css/site.css`. KaTeX's files are copied from the npm package
`katex` to `/assets/katex/`.

## ET Book

- **Files** (`src/assets/fonts/et-book/`):
  - `et-book-roman-old-style-figures.woff2`
  - `et-book-display-italic-old-style-figures.woff2`
  - `et-book-semi-bold-old-style-figures.woff2`
  - `et-book-bold-line-figures.woff2`
  - `et-book-roman-line-figures.woff2`
- **Source:** https://github.com/edwardtufte/et-book, by way of
  tufte-like-astro-blog (below), which converted the files to WOFF2 without
  subsetting.
- **License:** MIT. The full text is in `src/assets/fonts/et-book/LICENSE`,
  copied verbatim from the upstream repository.
- **Copyright:** "Copyright (c) 2015 Dmitry Krasny, Bonnie Scranton, Edward
  Tufte." (upstream LICENSE). The font files' embedded notice reads "ETBembo
  designed for Eward Tufte / Graphics Press (c) 2002 Dmitry Krasny / Deka
  Design" ("(c) 2004" for the display italic).

## EB Garamond

- **Files** (`src/assets/fonts/eb-garamond/`):
  - `EBGaramond-VariableFont_wght.woff2`
  - `EBGaramond-Italic-VariableFont_wght.woff2`
- **Source:** https://github.com/octaviopardo/EBGaramond12, version 1.001, as
  distributed by Google Fonts, by way of tufte-like-astro-blog (below), which
  converted the files to WOFF2 without subsetting.
- **License:** SIL Open Font License, Version 1.1. No Reserved Font Name is
  declared. The full text is in `src/assets/fonts/eb-garamond/OFL.txt`.
- **Copyright:** "Copyright 2017 The EB Garamond Project Authors
  (https://github.com/octaviopardo/EBGaramond12)". Designers: Georg Duffner and
  Octavio Pardo.

## Tailwind CSS and Tailwind CSS Typography

- **Distributed as:** generated CSS in `/assets/css/site.css`: Tailwind's
  preflight and theme variables, and the `prose`, `prose-lg`, and `max-w-none`
  rules. The stylesheet starts with Tailwind's banner,
  `/*! tailwindcss v4.x.y | MIT License | https://tailwindcss.com */`.
- **Source:** the npm packages `tailwindcss`
  (https://github.com/tailwindlabs/tailwindcss) and `@tailwindcss/typography`
  (https://github.com/tailwindlabs/tailwindcss-typography), at the versions
  locked in `package-lock.json`. They are build-time dependencies; only their
  generated CSS is distributed.
- **License:** MIT. Both packages ship the identical license text below.
- **Copyright:** "Copyright (c) Tailwind Labs, Inc."

```
MIT License

Copyright (c) Tailwind Labs, Inc.

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## Shiki `github-light` and `github-dark` themes

- **Distributed as:** the token colors in the inline `style` attributes of
  highlighted code blocks in the generated HTML (`github-dark`'s as
  `--shiki-dark` variables, with its comment color replaced). No theme file is
  distributed.
- **Source:** the `github-light` and `github-dark` themes of
  `primer/github-vscode-theme`
  (https://github.com/primer/github-vscode-theme), as packaged by the npm
  package `@shikijs/themes` (https://github.com/shikijs/shiki), a dependency of
  `shiki`, at the version locked in `package-lock.json`. Shiki is a build-time
  dependency; only the colors it emits are distributed. Listed as a
  precaution: the colors alone may not be copyrightable.
- **License:** MIT, per the upstream `LICENSE` and the notice that Shiki's
  theme collection (`shikijs/textmate-grammars-themes`,
  `packages/tm-themes/NOTICE`) gives for these themes.
- **Copyright:** "Copyright (c) 2020 Primer"

```
MIT License

Copyright (c) 2020 Primer

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## KaTeX

- **Distributed as:** `/assets/katex/katex.min.css`, the font files in
  `/assets/katex/fonts/` (the `KaTeX_AMS`, `KaTeX_Caligraphic`,
  `KaTeX_Fraktur`, `KaTeX_Main`, `KaTeX_Math`, `KaTeX_SansSerif`,
  `KaTeX_Script`, `KaTeX_Size1` to `KaTeX_Size4`, and `KaTeX_Typewriter`
  families, each as `.woff2`, `.woff`, and `.ttf`), and the HTML that KaTeX
  generates for formulas. Only pages with `math: true` load the stylesheet.
- **Source:** the npm package `katex` (https://github.com/KaTeX/KaTeX), at the
  version locked in `package-lock.json`, copied unchanged by the build. KaTeX
  itself runs only at build time.
- **License of the stylesheet:** MIT. The package's license, below, is copied
  to `/assets/katex/LICENSE`.
- **Copyright of the stylesheet:** "Copyright (c) 2013-2020 Khan Academy and
  other contributors"
- **License of the fonts:** SIL Open Font License, Version 1.1, as each font
  file's embedded license field states, with the family's name as its
  Reserved Font Name. The fonts are excluded from the project's MIT grant. The
  full text is in `src/assets/katex/fonts/OFL.txt`, served as
  `/assets/katex/fonts/OFL.txt`.
- **Copyright of the fonts:** "Copyright (c) 2009-2010, Design Science, Inc.
  (<www.mathjax.org>)" and "Copyright (c) 2014-2018 Khan Academy
  (<www.khanacademy.org>)" (embedded).

```
The MIT License (MIT)

Copyright (c) 2013-2020 Khan Academy and other contributors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## Tufte CSS

- **Distributed as:** two color values in `/assets/css/site.css`, the dark
  scheme's page background (`#151515`) and text (`#ddd`), defined in
  `src/_includes/css/color-schemes.css`. No Tufte CSS file is distributed.
- **Source:** `tufte.css` of Tufte CSS (https://github.com/edwardtufte/tufte-css),
  commit `b5d7b7bbe5ce9c4c50fcfad4f19ee3646cfd7ae1`, its "Adds dark mode" rule.
  Listed as a precaution: the values alone may not be copyrightable.
- **License:** MIT
- **Copyright:** "Copyright (c) 2014 Dave Liepmann"

```
The MIT License (MIT)

Copyright (c) 2014 Dave Liepmann

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

```

## tufte-like-astro-blog

This theme is a port of tufte-like-astro-blog. The font files above were
obtained from it, and these files are adapted from it, including the glyphs in
`icon.njk` (except `contrast`) and `post.njk`:

- `lib/collections.js`
- `lib/filters.js`
- `lib/shiki-meta-transformer.js`
- `lib/shortcodes.js`
- `src/_data/site.js`
- `src/_includes/css/color-schemes.css`
- `src/_includes/css/components.css`
- `src/_includes/css/fonts.css`
- `src/_includes/css/layout.css`
- `src/_includes/css/pages.css`
- `src/_includes/css/theme.css`
- `src/_includes/layouts/base.njk`
- `src/_includes/layouts/home.njk`
- `src/_includes/layouts/page.njk`
- `src/_includes/layouts/post.njk`
- `src/_includes/partials/archive-body.njk`
- `src/_includes/partials/footer.njk`
- `src/_includes/partials/header.njk`
- `src/_includes/partials/icon.njk`
- `src/_includes/partials/toc.njk`
- `src/archive-category.njk`
- `src/archive.njk`
- `src/assets/css/site.css`
- `src/posts/posts.11tydata.js`

The compiled stylesheet and the generated HTML contain these adaptations.

```
tufte-like-astro-blog (@laurenfrost/astro-tufte)
https://github.com/Laurenfrost/tufte-like-astro-blog
Commit 713357e7f2bd8b23aa8d9df8f0f4ff8524a6e09d
License: MIT (declared in the project's package.json "license" field and README;
the repository contains no LICENSE file or copyright notice). Author identified
in the commit history as "Laurenfrost".

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and
associated documentation files (the "Software"), to deal in the Software without restriction, including
without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the
following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial
portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT
LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO
EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER
IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE
USE OR OTHER DEALINGS IN THE SOFTWARE.
```
