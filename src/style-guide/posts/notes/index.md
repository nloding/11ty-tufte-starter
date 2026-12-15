---
title: "Style guide: sidenotes and margin notes"
date: 2016-03-17
description: Fixture for the sidenote and marginnote shortcodes.
---

<!-- Fixture: excluded from production builds. Exercises the sidenote and
     marginnote shortcodes. -->

## Inline notes

A sidenote follows this clause,{% sidenote "inline" %}A numbered note that
floats into the margin column on wide screens.{% endsidenote %} and a margin
note follows this one.{% marginnote "inline-margin" %}An unnumbered margin
note.{% endmarginnote %} The paragraph continues after both notes, so that it
wraps onto several lines at every width and the notes sit beside running text.
Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor
incididunt ut labore et dolore magna aliqua.

## A margin note on its own line

A paragraph before the margin note. Ut enim ad minim veniam, quis nostrud
exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat.

{% marginnote "own-line" %}A margin note placed on its own line, between two
paragraphs.{% endmarginnote %}

A paragraph after the margin note. Duis aute irure dolor in reprehenderit in
voluptate velit esse cillum dolore eu fugiat nulla pariatur.

## Markdown inside a note

Notes render inline Markdown.{% sidenote "markdown" %}This note has
*emphasis*, a [link to the home page](/), and `inline code`.{% endsidenote %}
Excepteur sint occaecat cupidatat non proident, sunt in culpa qui officia
deserunt mollit anim id est laborum.

## Consecutive sidenotes

Three sidenotes follow one another,{% sidenote "first" %}The first of three
consecutive notes.{% endsidenote %} each a few words apart,{% sidenote "second" %}The
second note, which stacks below the first in the margin.{% endsidenote %} and
the last has no id.{% sidenote %}The third note. Without an id, its id is a
hash of this text.{% endsidenote %} Their numbers continue the page's sequence,
and the floats stack without overlapping. Sed ut perspiciatis unde omnis iste
natus error sit voluptatem accusantium doloremque laudantium.

A margin note without an id ends the page.{% marginnote %}An unnumbered note
without an id.{% endmarginnote %}
