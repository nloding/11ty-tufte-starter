---
title: "Style guide: quotations"
date: 2016-03-25
description: Fixture for the blockquote shortcode and native cite and ruby.
---

<!-- Fixture: excluded from production builds. Exercises the blockquote
     shortcode, native <cite>, and native <ruby>.
     The quotations come from public-domain works: Emerson's "Self-Reliance"
     (1841), Thoreau's Walden (1854), and Blake's "Auguries of Innocence"
     (published 1863). Inside a blockquote, line breaks are kept, so each
     prose paragraph is written on one line. -->

{% blockquote author="Ralph Waldo Emerson", source="Self-Reliance", epigraph=true %}
To be great is to be misunderstood.
{% endblockquote %}

## A quotation with attribution

A quotation is indented from the text column and set in italics. Its footer
names the author in small capitals and the source in italics, linked when the
quotation has a URL. Lorem ipsum dolor sit amet, consectetur adipiscing elit.

{% blockquote author="Henry David Thoreau", source="Walden", url="https://example.com/walden" %}
I went to the woods because I wished to live deliberately, to front only the essential facts of life, and see if I could not learn what it had to teach, and not, when I came to die, discover that I had not lived.

Our life is frittered away by detail. An honest man has hardly need to count more than his ten fingers, or in extreme cases he may add his ten toes, and lump the rest. Simplicity, simplicity, simplicity!
{% endblockquote %}

A paragraph after the quotation. Sed do eiusmod tempor incididunt ut labore et
dolore magna aliqua.

## Verse

A verse quotation keeps its line breaks. Its lines are indented four spaces in
the source and still render as prose, not as code.

{% blockquote author="William Blake", source="Auguries of Innocence" %}
    To see a World in a Grain of Sand
    And a Heaven in a Wild Flower,
    Hold Infinity in the palm of your hand
    And Eternity in an hour.
{% endblockquote %}

A quotation may name only its source, and its text may hold *emphasis*.

{% blockquote source="Walden" %}
*Simplicity, simplicity, simplicity!*
{% endblockquote %}

## Inline citations and ruby

A title in running text is marked with a native cite element, as in
<cite>[Walden](https://example.com/walden)</cite>, whose link keeps the text
color, or <cite>Self-Reliance</cite>, without a link. Ut enim ad minim veniam.

A ruby annotation is written as native HTML:
<ruby lang="ja">漢字<rp>(</rp><rt>かんじ</rt><rp>)</rp></ruby> means "Chinese
characters". Duis aute irure dolor in reprehenderit.
