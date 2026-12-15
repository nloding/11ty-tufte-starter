---
title: "Style guide: code"
date: 2016-04-01
description: Fixture for code highlighting and the fence options.
---

<!-- Fixture: excluded from production builds. Exercises Shiki highlighting,
     the fence options, the highlight notation, and the code styles. -->

Inline code such as `fmt.Println("hello")` is set in red, without a
background, and is not highlighted.

## A plain block

A fence with a language and no options: no line numbers, no highlighted lines.

```js
// Counts the words in a sentence.
function countWords(sentence) {
  return sentence.split(/\s+/).filter(Boolean).length;
}
```

## Line numbers and highlighted lines

Line numbers start at 199, and the displayed lines 202–205 are highlighted.

```go {lineno=true,hl_lines=["202-205"],linenostart=199}
// Package main sorts books by the year they were printed.
package main

import (
	"fmt"
	"sort"
)

// Book is one volume on the shelf.
type Book struct {
	Title string
	Year  int
}

// Oldest returns the n oldest books, oldest first.
func Oldest(books []Book, n int) []Book {
	sorted := append([]Book(nil), books...)
	sort.Slice(sorted, func(i, j int) bool {
		return sorted[i].Year < sorted[j].Year
	})
	if n > len(sorted) {
		n = len(sorted)
	}
	return sorted[:n]
}

func main() {
	shelf := []Book{
		{Title: "Walden", Year: 1854},
		{Title: "Self-Reliance", Year: 1841},
	}
	fmt.Printf("%d of %d books: %v\n", 1, len(shelf), Oldest(shelf, 1))
}
```

Line numbers from 1, with single lines and a range highlighted:

```python {lineno=true,hl_lines=["1","3-4"]}
def mean(values):
    """Returns the arithmetic mean of a non-empty list."""
    total = sum(values)
    return total / len(values)
```

## Long lines

Without options, a long line scrolls horizontally, and the scrollbar is hidden.

```bash
curl --silent --show-error --location --retry 3 --output ./downloads/archive.tar.gz https://example.com/releases/latest/archive.tar.gz
```

With `wrap=true`, the long line wraps.

```bash {wrap=true}
curl --silent --show-error --location --retry 3 --output ./downloads/archive.tar.gz https://example.com/releases/latest/archive.tar.gz
```

## Highlight notation

A `[!code highlight]` comment highlights its line and is removed.

```ts
function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max); // [!code highlight]
}
```

## Plain text

A fence without a language is plain text.

```
No language: plain text.
```
