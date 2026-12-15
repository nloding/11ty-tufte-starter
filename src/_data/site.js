/**
 * Your site's settings. Templates read them as `site`.
 *
 * Adapted from tufte-like-astro-blog (MIT License; see THIRD_PARTY_NOTICES.md).
 */
export default {
  title: "Tufte Blog",
  // The deployed origin, without the path prefix, such as
  // "https://example.com". "" builds no feed, sitemap, canonical links, or
  // og:url and og:image, and prints a warning. The environment variable
  // SITE_URL overrides it.
  url: "",
  // Shown under the title in the header; "" omits it.
  tagline: "Notes in the margin",
  // The default `<meta name="description">`; a page's `description` wins.
  description: "",
  lang: "en-US",
  locale: "en-US",
  // The feed's author, { name, email? }; an empty name falls back to `title`.
  author: { name: "", email: "" },
  // The default link-preview image (og:image), such as "/og-image.png" for
  // src/public/og-image.png; a post's `image` wins. "" for none.
  image: "",
  // A root-relative path to a file in `src/public/`, or "" for no favicon link.
  favicon: "",
  // `icon` names a glyph in `src/_includes/partials/icon.njk`.
  nav: [
    { href: "/", label: "HOME", icon: "home" },
    { href: "/archive/", label: "POSTS", icon: "book" },
    { href: "/about/", label: "ABOUT", icon: "info" },
  ],
  footer: {
    // { href, label, icon? }; `http(s):` links open in a new tab.
    links: [],
    // The "Built with Eleventy, inspired by Tufte CSS" row.
    credit: true,
    // A string, or an array with one row per entry. Empty: "<build year>
    // <title>.". The row's glyph supplies the ©, so leave it out of the text.
    copyright: "",
    // The rows' glyph: "copyright" (©) is the only one included.
    copyrightIcon: "copyright",
  },
  // How many recent posts the home page lists; 0 lists all.
  home: { limit: 8 },
  text: {
    recentPosts: "Recent Posts",
    morePosts: "More posts",
    archiveTitle: "Posts",
    // A count string is a string, or an object keyed by Intl.PluralRules
    // categories for `locale` (zero, one, two, few, many, other). A missing
    // category uses `other`, which is required.
    archiveCount: { one: "{count} post", other: "{count} posts" },
    archiveCategoryCount: { one: "{count} post in “{category}”", other: "{count} posts in “{category}”" },
    categoriesTitle: "Categories",
    categoriesAll: "All",
    contents: "Contents",
    // The header's color-scheme toggle button.
    darkMode: "Dark mode",
  },
};
