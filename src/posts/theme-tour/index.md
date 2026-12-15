---
title: "A Tour of the Theme"
subtitle: "Every feature of this Tufte-style layout on one page"
date: 2026-12-11
description: "A sample post that shows each feature of the theme: sidenotes, margin notes, quotations, lists, math, code, figures, tables, and ruby annotations."
categories: [Meta]
tags: [tufte, typography, sample]
ai: "Drafted with AI assistance as a demonstration of the theme."
math: true
toc: true
---

{# The quotations are public domain: Lord Kelvin, "Electrical Units of
   Measurement" (1883); Henry David Thoreau, Walden (1854); and William
   Strunk Jr., The Elements of Style (1918). #}

This is a sample post. It puts every feature of the theme on one page, so that
each can be checked at a glance: on a wide screen, on a phone, and in both
color schemes.

## Sidenotes

Good typography goes unnoticed.{% sidenote "typography" %}When the type is
right, the reader sees the argument, not the page. Sidenotes keep asides
beside the sentence they belong to, so the main line of thought is never
interrupted.{% endsidenote %} A sidenote is numbered: the number follows the
word it annotates, and the note sits in the margin beside it. On a narrow
screen the number becomes a toggle, and the note opens below the line.

## Margin notes

A margin note works like a sidenote without the number.{% marginnote "margin-example" %}Margin
notes carry no number. They suit remarks that need no exact anchor, such as a
source or a short definition.{% endmarginnote %} It offers context without
breaking the flow of the text. On a narrow screen a small `+` reveals it.

## Quotations

{% blockquote author="Lord Kelvin", source="Electrical Units of Measurement", epigraph=true %}
When you can measure what you are speaking about, and express it in numbers, you know something about it.
{% endblockquote %}

The centered quotation above is an epigraph: a short passage that opens a
section. Titles in running text use the native `<cite>` element, as in
<cite>The $\LaTeX$ Companion</cite>, which also shows that math renders
inside a citation.

A plain Markdown quotation needs nothing more than `>`:

> Our life is frittered away by detail. Simplify, simplify.
>
> — Henry David Thoreau, *Walden*

A quotation that names its author and source, with a link, uses the
`blockquote` shortcode:

{% blockquote author="William Strunk Jr.", source="The Elements of Style", url="https://en.wikipedia.org/wiki/The_Elements_of_Style" %}
Vigorous writing is concise. A sentence should contain no unnecessary words, a paragraph no unnecessary sentences, for the same reason that a drawing should have no unnecessary lines and a machine no unnecessary parts.

This requires not that the writer make all his sentences short, or that he avoid all detail and treat his subjects only in outline, but that every word tell.
{% endblockquote %}

## Lists

- A clear hierarchy
- Generous white space
- A careful choice of typefaces
- A comfortable line height

These are the elements of the style.{% sidenote "tufte-elements" %}They follow
Edward Tufte's books, beginning with <cite>The Visual Display of Quantitative
Information</cite> (1983).{% endsidenote %} An ordered list works too:

1. Write the draft.
2. Cut what does not earn its place.
3. Read it aloud.

## A bit of mathematics

Some inline math: $e^{i\pi} = -1$, $\sqrt{-1} = i$, and $a_2 = 3$. Math also
works in notes.{% marginnote "math-note" %}The Gaussian integral below
equals $\sqrt{\pi}$.{% endmarginnote %}

Display math sits on its own lines between double dollar signs:

$$
\begin{aligned}
\left(\int_{-\infty}^{\infty} e^{-x^2}\,dx\right)^2
&= \int_{-\infty}^{\infty}\int_{-\infty}^{\infty} e^{-(x^2+y^2)}\,dx\,dy \\
&= \int_{0}^{2\pi}\int_{0}^{\infty} e^{-r^2}\,r\,dr\,d\theta \\
&= \pi
\end{aligned}
$$

It is produced from this source:

```txt
$$
\begin{aligned}
\left(\int_{-\infty}^{\infty} e^{-x^2}\,dx\right)^2
&= \int_{-\infty}^{\infty}\int_{-\infty}^{\infty} e^{-(x^2+y^2)}\,dx\,dy \\
&= \int_{0}^{2\pi}\int_{0}^{\infty} e^{-r^2}\,r\,dr\,d\theta \\
&= \pi
\end{aligned}
$$
```

## Code

Inline code looks like `go test -v -short`. A block with line numbers that
start at 199, and the lines 202–205 highlighted:

```go {lineno=true,hl_lines=["202-205"],linenostart=199}
package main

import "log"

func add(x int, y int) int {
	log.Println("Adding two numbers, with a comment long enough to reach the margin.")
	return x + y
}

func main() {
	y := add(1, 2)
	log.Println(y)
}
```

Without line numbers, with lines 2–5 highlighted. A long line scrolls
sideways:

```go {hl_lines=["2-5"]}
package main

import "log"

func add(x int, y int) int {
	log.Println("Adding two numbers, with a comment so long that it runs well past the edge of the text column.")
	return x + y
}
```

With `wrap=true`, a long line wraps instead, and a `[!code highlight]`
comment highlights its own line:

```go {wrap=true}
func main() {
	log.Println("This line is long enough to wrap onto a second line inside the text column, instead of scrolling.")
	log.Println("This line is highlighted by a comment.") // [!code highlight]
}
```

## Figures

A regular figure is as wide as the text, and its caption sits in the margin.

{% figure src="./chart.svg", alt="A bar chart with six bars", caption="A regular figure", credit="Drawing for this site", backdrop=true %}

A margin figure floats beside the paragraph that holds it.{% marginfigure id="scatter", src="./scatter.svg", alt="A scatter plot of eight points rising from left to right", caption="A margin figure", credit="example.com", creditUrl="https://example.com/", backdrop=true %}
Tight integration of graphics with text is central to this style, even when
the graphic only supports the text. A small chart in the margin keeps the
evidence beside the claim. On a narrow screen it hides behind a `□` toggle.

A full-width figure spans the text and the margin, with its caption centered
below:

{% figure src="./timeline.svg", alt="A timeline from 1900 to 1990 with six circles of different sizes", caption="A full-width figure", credit="Drawing for this site", fullwidth=true, backdrop=true %}

A bleed figure reaches almost to the edges of the window:

{% figure src="./timeline.svg", alt="A timeline from 1900 to 1990 with six circles of different sizes", caption="A bleed figure", bleed=true, backdrop=true %}

Any image format works, SVG included. The drawings on this page are
transparent SVGs with dark lines, so each asks for a light backdrop with
`backdrop=true`. The backdrop shows only in the dark scheme, where the lines
would otherwise vanish.

## Tables

| Tables   |      Are      |  Cool |
|:---------|:-------------:|------:|
| col 1 is |  left-aligned | $1600 |
| col 2 is |    centered   |   $12 |
| col 3 is | right-aligned |    $1 |

A wide table can span the margin too:

{% fullwidth %}
| Screen | Width | Container | Text column | Margin column |
|:-------|:------|----------:|------------:|--------------:|
| Phone | below 768 px | 100% | 100% | none |
| Tablet | 768–1023 px | up to 900 px | 65% | 35% |
| Desktop | 1024–1399 px | up to 1000 px | 62% | 38% |
| Wide | 1400 px and up | 1100 px | 600 px | 400 px |
{% endfullwidth %}

## Ruby annotations

Ruby annotations set a small gloss above the text, written as native HTML:
<ruby>The Word<rp>(</rp><rt>pronunciation</rt><rp>)</rp></ruby> comes from
`<ruby>The Word<rt>pronunciation</rt></ruby>`. They are most common in
Japanese, where furigana show how to read
<ruby lang="ja">漢字<rp>(</rp><rt>かんじ</rt><rp>)</rp></ruby>.

## A long paragraph

A page of continuous prose is the real test of a layout. The measure, the
length of a line, decides how comfortably the eye returns from the end of one
line to the start of the next; too long a line and the reader loses the
place, too short and the rhythm breaks into fragments. This theme keeps the
text column narrow and gives the rest of the width to the margin, where notes
and small figures can sit beside the sentences they explain. The result reads
less like a web page and more like a well-made book: a single column of text
with a quiet companion column to its right. Headings are set in italics
rather than bold, links are marked by an underline and not by color, and the
cream background softens the contrast of black text without weakening it.
None of this calls attention to itself. A reader who notices the typography
is, for that moment, not reading the argument, which is why the best
typography is the kind no one remarks on. Read this paragraph at a few window
widths and watch the line length stay within a comfortable range while the
margin appears and disappears.

### A closing note

This third-level heading appears nested under the previous one in the table
of contents.
