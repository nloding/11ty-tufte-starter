---
title: "Sed Do Eiusmod Tempor"
subtitle: "Lorem ipsum, in several programming languages"
date: 2026-06-18
description: "A code-heavy post: highlighted blocks in several languages, with notes in the margin."
categories: [Engineering]
tags: [code, lorem]
toc: true
---

Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor
incididunt ut labore et dolore magna aliqua. Run `npm run build` and ut enim ad
minim veniam, quis nostrud exercitation ullamco laboris.

## Configuratio

Duis aute irure dolor in reprehenderit in voluptate velit esse.{% sidenote "sn-yaml" %}Excepteur
sint occaecat cupidatat non proident.{% endsidenote %}

```yaml
lorem:
  ipsum: dolor
  sit: amet
  consectetur:
    - adipiscing
    - elit
```

## Initium

Sunt in culpa qui officia deserunt mollit anim id est laborum:

```bash
git clone https://example.com/lorem/ipsum.git
cd ipsum
npm ci
npm start
```

## Functio

Sed ut perspiciatis unde omnis iste natus error sit voluptatem, with lines 3–5
highlighted.{% marginnote "mn-ts" %}Nemo enim ipsam voluptatem quia voluptas
sit aspernatur aut odit aut fugit.{% endmarginnote %}

```ts {lineno=true,hl_lines=["3-5"]}
type Lorem = { ipsum: string; dolor: number };

export function sitAmet(items: Lorem[]): number {
  return items.reduce((sum, item) => sum + item.dolor, 0);
}

console.log(sitAmet([{ ipsum: "a", dolor: 1 }, { ipsum: "b", dolor: 2 }]));
```

The same idea in Python, with a long line that wraps:

```python {wrap=true}
def sit_amet(items):
    """Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore."""
    return sum(item["dolor"] for item in items)
```

## Interrogatio

Neque porro quisquam est, qui dolorem ipsum quia dolor sit amet:

```sql
SELECT ipsum, SUM(dolor) AS total
FROM lorem
WHERE sit = 'amet'
GROUP BY ipsum
ORDER BY total DESC;
```

## Responsum

Quis autem vel eum iure reprehenderit qui in ea voluptate velit esse quam
nihil molestiae consequatur:

```json
{
  "ipsum": "dolor",
  "sit": ["amet", "consectetur"],
  "adipiscing": true
}
```

At vero eos et accusamus et iusto odio dignissimos ducimus qui blanditiis
praesentium voluptatum deleniti atque corrupti quos dolores et quas molestias.
