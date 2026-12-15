---
title: "Style guide: figures and full-width blocks"
date: 2016-03-24
description: Fixture for the figure, marginfigure, and fullwidth shortcodes.
---

<!-- Fixture: excluded from production builds. Exercises the figure,
     marginfigure, and fullwidth shortcodes and the dark-scheme backdrop. -->

## Default figures

A default figure sits at the width of the text, and its caption floats into
the margin column beside the top of the image. Lorem ipsum dolor sit amet,
consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore.

{% figure src="./chart.svg", alt="A bar chart with six bars", caption="A default figure with a caption only." %}

Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut
aliquip ex ea commodo consequat.

{% figure src="./chart.svg", alt="A bar chart with six bars", credit="Drawing by the style guide" %}

Duis aute irure dolor in reprehenderit in voluptate velit esse cillum dolore
eu fugiat nulla pariatur.

{% figure src="./chart.svg", alt="A bar chart with six bars", caption="A default figure with a caption and a credit", credit="Drawing by the style guide" %}

Excepteur sint occaecat cupidatat non proident, sunt in culpa qui officia
deserunt mollit anim id est laborum.

{% figure src="./chart.svg", alt="A bar chart with six bars", caption="A default figure with a linked credit", credit="example.com", creditUrl="https://example.com/" %}

## Full-width figures

A full-width figure spans the text and margin columns, and its caption is
centered below the image. Sed ut perspiciatis unde omnis iste natus error.

{% figure src="./chart.svg", alt="A bar chart with six bars", caption="A full-width figure with a caption only.", fullwidth=true %}

{% figure src="./timeline.svg", alt="A timeline with six events", credit="Drawing by the style guide", fullwidth=true %}

{% figure src="./timeline.svg", alt="A timeline with six events", caption="A full-width figure with a caption and a credit", credit="Drawing by the style guide", fullwidth=true %}

{% figure src="./timeline.svg", alt="A timeline with six events", caption="A full-width figure with a linked credit", credit="example.com", creditUrl="https://example.com/", fullwidth=true %}

## Bleed figures

A bleed figure spans the viewport with small gutters, and its image is at most
1400 pixels wide. Nemo enim ipsam voluptatem quia voluptas sit aspernatur.

{% figure src="./timeline.svg", alt="A timeline with six events", caption="A bleed figure with a caption only.", bleed=true %}

{% figure src="./timeline.svg", alt="A timeline with six events", credit="Drawing by the style guide", bleed=true %}

{% figure src="./timeline.svg", alt="A timeline with six events", caption="A bleed figure with a caption and a credit", credit="Drawing by the style guide", bleed=true %}

{% figure src="./chart.svg", alt="A bar chart with six bars", caption="A bleed figure with a linked credit and a narrow image", credit="example.com", creditUrl="https://example.com/", bleed=true %}

## Margin figures

A margin figure floats into the margin column beside the paragraph that holds
it.{% marginfigure id="inline", src="./scatter.svg", alt="A scatter plot of eight points", caption="A margin figure with a caption and a linked credit", credit="example.com", creditUrl="https://example.com/" %}
On small screens it hides behind a square toggle. Neque porro quisquam est,
qui dolorem ipsum quia dolor sit amet, consectetur, adipisci velit, sed quia
non numquam eius modi tempora incidunt ut labore et dolore magnam aliquam.

A paragraph before a margin figure on its own line. Quis autem vel eum iure
reprehenderit qui in ea voluptate velit esse quam nihil molestiae consequatur.

{% marginfigure src="./scatter.svg", alt="A scatter plot of eight points", caption="A margin figure on its own line, without an id." %}

A paragraph after the margin figure. At vero eos et accusamus et iusto odio
dignissimos ducimus qui blanditiis praesentium voluptatum deleniti atque.

## Backdrops in the dark scheme

The chart is a transparent SVG with dark strokes. Without a backdrop it is
shown unaltered in both schemes, and its strokes nearly vanish on the dark
background. Temporibus autem quibusdam et aut officiis debitis.

{% figure src="./chart.svg", alt="A bar chart with six bars", caption="Without a backdrop." %}

With `backdrop=true`, the dark scheme sets it on the light page background;
the light scheme shows it unchanged.{% marginfigure id="backdrop", src="./chart.svg", alt="A bar chart with six bars", caption="A margin figure with a backdrop.", backdrop=true %}
Itaque earum rerum hic tenetur a sapiente delectus.

{% figure src="./chart.svg", alt="A bar chart with six bars", caption="With a backdrop.", backdrop=true %}

## Full-width blocks

A full-width table:

{% fullwidth %}
| Band | Viewport | Container | Text column | Margin column |
|:-----|:---------|----------:|------------:|--------------:|
| Small | below 768 px | 100% | 100% | none |
| Medium | 768–1023 px | up to 900 px | 65% | 35% |
| Large | 1024–1399 px | up to 1000 px | 62% | 38% |
| Wide | 1400 px and up | 1100 px | 600 px | 400 px |
{% endfullwidth %}

A full-width fenced code block with blank lines, indented in the source and
set in a block with an extra class:

{% fullwidth "listing" %}
    ```js
    // The blank lines below stay inside the fence.
    function widths(viewport) {

      const container = Math.min(viewport, 1000);

      return { container };
    }
    ```
{% endfullwidth %}

The page ends with a paragraph after the full-width blocks.
