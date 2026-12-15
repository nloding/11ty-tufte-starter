# Writing

Posts live in `src/posts/<slug>/index.md` and are published at `/posts/<slug>/`. Pages are Markdown files in `src/` with `layout: layouts/page.njk`.

Posts and the home, about, and 404 pages hold only content and the shortcodes below. Put other Nunjucks in layouts; `npm test` fails otherwise.

## Front matter

```yaml
title: My Post              # required
date: 2026-12-09            # required, unquoted
subtitle: A subtitle
description: For listings, the feed, and link previews
image: ./cover.png          # link-preview image
categories: [Engineering]   # each gets a page under /archive/category/
tags: [go, performance]     # shown on the post only
ai: Edited with AI help     # a disclosure line under the title
toc: true                   # table of contents from h2 and h3
math: true                  # loads the KaTeX stylesheet
draft: true                 # rendered by npm start only
wide: true                  # no margin column
```

Pages accept `title`, `subtitle`, `description`, `image`, `math`, and `wide`.

## Notes

```markdown
A claim.{% sidenote %}A numbered note with *Markdown*.{% endsidenote %}

An aside.{% marginnote %}No number.{% endmarginnote %}
```

A note is inline: no blank lines, lists, or block shortcodes. Two notes with the same text on one page need explicit ids: `{% sidenote "my-id" %}`.

## Figures

```markdown
{% figure src="./chart.svg", alt="Sales by month", caption="Sales.", credit="Example Corp.", creditUrl="https://example.com" %}

A paragraph.{% marginfigure src="./spark.svg", alt="A rising line", caption="Visits." %}
```

Only `src` is required, but a missing `alt` prints a warning; use `alt=""` for decorative images. Captions are plain text.

- `fullwidth=true`: spans the text and margin columns (`figure` only)
- `bleed=true`: spans the window (`figure` only)
- `backdrop=true`: a light background in the dark scheme, for diagrams with dark lines

Image file names must be URL-safe ASCII.

## Full-width blocks

```markdown
{% fullwidth %}

| A | wide | table |
|---|---|---|
| 1 | 2 | 3 |

{% endfullwidth %}
```

## Quotations

```markdown
{% blockquote author="Henry David Thoreau", source="Walden", url="https://www.gutenberg.org/ebooks/205" %}
Simplify, simplify.
{% endblockquote %}
```

All arguments are optional. `epigraph=true` sets an opening quotation. Line breaks are kept.

Put `figure`, `fullwidth`, and `blockquote` on their own lines with blank lines around them, and not inside lists or `>` quotes. The build does not catch a misplaced one.

## Code

````markdown
```js {lineno=true,linenostart=10,hl_lines=["11-12"],wrap=true}
const answer = 42;
```
````

All options can be left out. `hl_lines` counts from `linenostart`. Ending a line with the comment `// [!code highlight]` also highlights it.

Wrap code that contains `{{`, `{%`, or `{#` in `{% raw %}` … `{% endraw %}`.

## Math

`$…$` is inline, and `$$` on lines of their own make a block. Write prices as `\$5`.

## Typography

Quotes, dashes, and `(c)`, `(r)`, `(tm)` are replaced with typographic characters; write `\(c)` to prevent it.
