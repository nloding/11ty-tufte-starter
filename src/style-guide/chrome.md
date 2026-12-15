---
layout: layouts/page.njk
title: "Style guide: site chrome"
subtitle: A page title with a subtitle, and the header and footer with every option set
description: Fixture for the header, the footer, and the page title.
# Data deep merge combines these keys with src/_data/site.js: arrays are
# appended to, other values replaced.
site:
  # An empty data URL: a favicon link that requests nothing.
  favicon: "data:,"
  tagline: A tagline set in italics under the site title
  nav:
    # No trailing slash: the active link must still match this page's URL.
    - href: /style-guide/chrome
      label: CHROME
  footer:
    links:
      - href: https://example.com/
        label: example.com
      - href: mailto:someone@example.com
        label: someone@example.com
      - href: /about/
        label: About
    # Not a glyph of the theme: the rows fall back to the © glyph.
    copyrightIcon: cc
    copyright:
      - The first copyright row, long enough to wrap onto a second line on a narrow screen, so that the wrapped line starts under the text and not under the glyph.
      - The second copyright row.
---

<!-- Fixture: excluded from production builds. -->

Lorem ipsum dolor sit amet, consectetur adipiscing elit. Sed do eiusmod tempor
incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis
nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat.

Duis aute irure dolor in reprehenderit in voluptate velit esse cillum dolore eu
fugiat nulla pariatur. Excepteur sint occaecat cupidatat non proident, sunt in
culpa qui officia deserunt mollit anim id est laborum.
