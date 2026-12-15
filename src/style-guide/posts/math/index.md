---
title: "Style guide: math"
date: 2016-03-29
description: Fixture for build-time KaTeX math.
math: true
---

<!-- Fixture: excluded from production builds. Exercises build-time KaTeX
     math: inline and display math, an aligned environment, math in
     notes and quotations, currency that is not math, a formula containing
     Nunjucks delimiters, and invalid LaTeX. -->

{% blockquote author="Lorem Ipsum", source="Dolor Sit Amet", epigraph=true %}
Every circle obeys $C = 2\pi r$, and every sum $\sum_{k=1}^{n} k = \frac{n(n+1)}{2}$.
{% endblockquote %}

## Inline and display math

Inline math sits in the text: the roots of $ax^2 + bx + c = 0$ are given
below, and $\alpha$, $\beta$, and $\gamma$ name the angles of a triangle.
Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod
tempor incididunt ut labore et dolore magna aliqua.

$$
x = \frac{-b \pm \sqrt{b^2 - 4ac}}{2a}
$$

Display math is centred on its own lines. Within a line, double dollars stay
inline, as in $$e^{i\pi} + 1 = 0$$, the identity that closes this sentence.

## An aligned environment

$$
\begin{aligned}
f(x) &= (x + 1)^2 \\
     &= x^2 + 2x + 1
\end{aligned}
$$

## Math in notes

A sidenote can hold math,{% sidenote "math-start" %}$E = mc^2$ opens this
note.{% endsidenote %} as can a margin note.{% marginnote "math-margin" %}The
mean is $\bar{x} = \frac{1}{n}\sum_{i=1}^{n} x_i$.{% endmarginnote %} Ut enim
ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex
ea commodo consequat.{% sidenote "math-middle" %}In the middle of a note:
$\int_0^1 x\,dx = \tfrac{1}{2}$.{% endsidenote %}

## Math in quotations

{% blockquote author="Lorem Ipsum", source="Consectetur" %}
The area of a circle is $A = \pi r^2$.

$$
V = \tfrac{4}{3}\pi r^3
$$
{% endblockquote %}

> A Markdown quotation renders math too: $\sqrt{2} \approx 1.414$.

## Currency is not math

A dollar sign followed by a digit is a price, not math: the lamp cost $12 and
the desk $1600.

| Item | Price | Quantity |
|---|---:|---:|
| Desk | $1600 | 1 |
| Lamp | $12 | 2 |
| Total | $1624 | 3 |

## Nunjucks delimiters in a formula

Nunjucks would read {% raw %}`{{`{% endraw %} as the start of an expression,
so this formula is wrapped in `raw`: {% raw %}$x^{{n}} = x^{n}$ and
$a_{{i}}$.{% endraw %}

## Invalid LaTeX

An unclosed group shows KaTeX's error in red: $\frac{1}{$. An unknown command
is marked in red inside the formula: $\notacommand{x} + 1$.
