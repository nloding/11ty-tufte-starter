---
title: "Style guide: plain Markdown"
date: 2016-03-10
description: Fixture for plain Markdown without shortcodes.
---

<!-- Fixture: excluded from production builds. Plain Markdown only: no
     shortcodes. -->

## Typography

"Double quotes" and 'single quotes' curl, and so does the apostrophe in
it's. Two hyphens make an en dash, as in pages 10--12; three make an em
dash---like this---and three dots make an ellipsis...

Inline code such as `"straight" -- quotes...` keeps its characters.
~~Struck-through text~~ uses GFM strikethrough. A bare URL such as
https://example.com/ stays plain text, because autolinks are off.

## Lists

An unordered list:

- The first item, with *emphasis*.
- A second item with `inline code`.
  - A nested item.
  - Another nested item.
- A third item.

An ordered list:

1. Write the post.
2. Build the site.
3. Read it once more.

## Blockquote

> A Markdown blockquote is set in the quote stack, in italics, indented from
> the text column, without quotation marks.
>
> It may hold a second paragraph with **strong** text.

## Table

| Left-aligned | Centered | Right-aligned |
|:-------------|:--------:|--------------:|
| `alpha`      | *one*    | 1.0           |
| `beta`       | *two*    | 22.5          |
| `gamma`      | *three*  | 333.75        |

## Raw HTML

Inline elements such as <abbr title="HyperText Markup Language">HTML</abbr>,
<kbd>Ctrl</kbd>, and H<sub>2</sub>O pass through unchanged.

<dl>
  <dt>Term</dt>
  <dd>A definition list written as raw HTML.</dd>
</dl>

## Co-located image

![A diagram: Markdown, then markdown-it, then HTML, joined by arrows](./diagram.svg)

## Nunjucks syntax in code

Template syntax is escaped with a raw block, both inline, as in
{% raw %}`{{ title }}`{% endraw %}, and in a code fence:

{% raw %}
```html
<h1>{{ title }}</h1>
{% for post in collections.posts %}<p>{{ post.data.title }}</p>{% endfor %}
```
{% endraw %}
