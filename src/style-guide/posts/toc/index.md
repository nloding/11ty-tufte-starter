---
title: "Style guide: table of contents"
date: 2016-04-15
description: Fixture for heading ids and the table of contents.
toc: true
---

<!-- Fixture: excluded from production builds. Exercises heading ids
     and the table of contents: nested h2 and h3 headings, an h4 that
     the contents leave out, repeated heading texts, inline markup and
     entities in headings, and a heading in another script. -->

The contents above list this post's second- and third-level headings. They
start closed; the marker before the label shows `+` when closed and `−` when
open.

## Overview

Every heading in the post body gets an `id`, so each entry links to its
heading.

### Scope

A third-level heading nests under the second-level heading before it.

### Notes

Another third-level heading in the same group.

#### A fourth-level detail

Fourth-level headings get an `id` but stay out of the contents.

## Markup in *headings* & `code<T>`

The entry shows the heading's text without its markup, with the ampersand
and angle brackets intact.

## Notes

This heading repeats an earlier heading's text, so its `id` gets a numeric
suffix.

## Überblick: 目次

Letters outside ASCII stay in the `id` unchanged.

### Notes

The third heading with this text.
