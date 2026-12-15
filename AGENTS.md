# 11ty-tufte-starter

An Eleventy starter for Tufte-style blogs. Others clone it and deploy it as
their own site, so keep it small and easy to update from.

## User-owned files

Users edit only the files listed in the README under "Your files". Every other
file belongs to the theme, so that theme updates merge without conflicts.

- Keep user-owned files free of theme logic: pages and posts hold front
  matter, Markdown, HTML, shortcodes, and `{% raw %}` blocks; `site.js` holds
  data; `custom.css` ships with comments only.
- Do not add a feature that requires users to edit a theme file.
- Give a new `site.js` field a working default.

## Code

- The site is static. Use Eleventy, Nunjucks, and build-time JavaScript, and
  prefer built-in Eleventy features over new dependencies.
- The only client-side JavaScript is the color-scheme toggle.
- Define colors only in `src/_includes/css/color-schemes.css`, for both
  schemes.

## Tests

- Run `npm test` and `npm run build` before finishing a change.
- Theme tests use the copies of the shipped user files in
  `test/fixtures/user-files/`, not the user's own. Change both together.
- Tests of `src/` must pass for any site, including one with no posts.

## Documentation and licenses

- Document user-facing changes briefly in `README.md` or `docs/writing.md`.
  Assume the reader knows Eleventy; put details in comments beside the code.
- Add third-party material to `THIRD_PARTY_NOTICES.md`, and keep font license
  files beside the fonts.
