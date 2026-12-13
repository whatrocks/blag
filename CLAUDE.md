# Charlie's Blog - Claude Code Notes

## Overview
This is a personal blog built with Astro that uses a BeOS-inspired desktop interface design.

## Tech Stack
- **Static Site Generator**: Astro (v5)
- **Templating**: Astro components in `/src/layouts/` and `/src/components/`
- **Styling**: All custom CSS in `/static/app.css` (no external UI framework)
- **Content**: Markdown in `/src/content/posts/`, a content collection defined in `/src/content.config.ts`

## Key Files
- `/src/layouts/App.astro` - Main layout with BeOS window design
- `/src/pages/index.astro` - Homepage post listing
- `/src/pages/[slug].astro` - Route for every post and page
- `/src/pages/rss.xml.js` - RSS feed
- `/src/lib/llms.ts` - Builds `/llms.txt`, `/llms-recent.txt`, `/llms-full.txt` (endpoints in `/src/pages/`) and a raw `/<slug>.md` for every post (`/src/pages/[slug].md.ts`). Generated from the posts collection on every build; the bio, projects and profiles are read from `about.md`, so only the category headings in `llms.ts` are hand-edited
- `/src/components/Library.astro` + `LibraryScript.astro` - SQL book search widget and its DuckDB script
- `/static/library.csv` - The Library's book list (one row per finished book), with covers in `/static/img/covers/`. Kept by `/scripts/library.py` (lookup, add, enrich, import-goodreads), which pulls covers and details from Goodreads' public book pages with Open Library as fallback. The `add-book` skill (`/.claude/skills/add-book/`) is the routine for logging a book Charlie finished
- `/src/pages/extras.astro` - Extras folder window, an icon view of odds and ends
- `/src/pages/wake-up-call.astro` + `/src/components/BuildABand.astro` - Build-a-Bandmate: the clay Money Back Guarantee* band jamming through Wake-Up Call (song chart in `/src/data/wake-up-call.ts`), moved here from mbgstar.com
- `/src/lib/posts.ts` - Slug, filtering and sorting helpers shared by the routes and feed
- `/static/app.css` - Custom styles
- `/static/desktop.js` - Window manager (dragging, stacking, SPA navigation, persistence)
- `/src/pages/404.astro` - Not-found page, served by the Worker for unmatched paths
- `/src/content/posts/` - Blog posts and content pages

## Build
- `make serve` for the dev server, `make build` to build, `make check` to type-check
- Output goes to `build/` (set via `outDir`)
- `static/` is the `publicDir`, so its files are served from the site root

## Deploy
- Hosted on Cloudflare Workers (static assets, no Worker script), configured in `/wrangler.jsonc`
- Pushing to `main` builds and deploys via `.github/workflows/deploy.yml`, which runs the repo's pinned wrangler with the `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` repository secrets; `make deploy` deploys by hand
- `html_handling: "drop-trailing-slash"` means `/about/` redirects to `/about`
- `not_found_handling: "404-page"` serves `build/404.html` from `/src/pages/404.astro`
- Redirects go in `/static/_redirects` (served from the site root, real 301s)
- `/static/.assetsignore` keeps junk like `.DS_Store` out of the uploaded assets
- `wrangler dev` serves the built site with these rules applied, which is the way to test routing changes

## Design System
- BeOS look: blue desktop (`--desktop`), yellow title tabs on the focused window (gray when unfocused), gray beveled `.window-frame` around contents
- Each window is `.title-bar` (the tab, with close + zoom buttons) followed by a `.window-frame` wrapper; `createWindow()` in `/static/desktop.js` builds the same structure
- Deskbar (`nav.deskbar`) in the top-right corner: ¶ Charlie (links home), a fold button, the tray (date and time), the Daytime/Nighttime looks switch, and Posts/About/Library/Extras entries; becomes a horizontal bar on mobile
- Deskbar folding: the » button folds it to a corner tab naming the window in front. The choice persists in `localStorage` (`beos-deskbar`); with none saved it starts folded under 1240px wide. The desktop icons are placed just under the Deskbar's foot by `/static/desktop.js`
- Looks: `data-theme` on `<html>` is `light` (Daytime) or `dark` (Nighttime), saved in `localStorage` (`beos-look`) and otherwise following the system. An inline script in `App.astro`'s head applies the look and fold before first paint. Every color is a CSS variable on `:root`, overridden per look in `/static/app.css`, so new styles should use the variables rather than raw colors
- Neko: the cat from oneko.js (vendored unchanged as `/static/oneko.js` + `oneko.gif`, MIT) chases the pointer. On by default; the Deskbar's Neko/No Neko switch saves the choice in `localStorage` (`beos-neko`). `desktop.js` starts it by injecting the script and stops it by removing `#oneko`. Not shown on touch screens, mobile widths or with reduced motion
- Desktop only: double-clicking a tab minimizes the window; the Deskbar's `#deskbar-windows` list shows open windows (click to restore/focus, click the focused one to minimize). Window positions, stacking, minimized/zoomed state and open page windows persist in `localStorage` (`beos-desktop-v1`)
- Colors are CSS variables on `:root` in `/static/app.css` (see Looks above)
- Icons are isometric BeOS/Haiku-style SVGs in `/static/icons/` (posts, document, books, folder), plus the clay bandmate for Wake-Up Call, used on the desktop, in the Deskbar and in folder windows
- The About page's Points Elsewhere links are isometric, extruded versions of each site's logo (`/static/icons/youtube.svg`, `twitter.svg`, …), generated by `scripts/make-link-icons.py`; edit and re-run that script rather than the SVGs
- Fonts: Outfit for titles and headings (`--display-font`), Figtree for everything else (`--ui-font`), self-hosted from the `@fontsource-variable` packages imported in `App.astro`
- Sidepanel with CS Primer Show and Fahrenheit 52 widgets

## Page Layout Logic
`App.astro` keys this off the page's slug, passed in by `[slug].astro`:
- **Homepage** (no slug): Shows "Posts" in the title bar, includes sidepanel
- **About page** (`about`): Shows "About" in title, NO sidepanel, 2x width
- **Library page** (`library`): Shows "Library" in title, NO sidepanel, 2x width
- **Blog posts**: Individual titles, includes sidepanel
- **Extras** (`extras`) and **Wake-Up Call** (`wake-up-call`): standalone pages in `/src/pages/`, not in the posts collection
- `about`, `library`, `books`, `walkingman`, `extras` and `wake-up-call` skip the post title/date header; `about`, `books`, `library` and `walkingman` are also left out of the homepage listing and the RSS feed (see `PAGE_SLUGS` in `/src/lib/posts.ts`)

## Width Rules
- Default window: 720px max-width
- About/Library pages: 1440px window, 1400px content (double width)
- Sidepanel only hidden on About and Library pages

## URLs
- Pages are linked and built without trailing slashes (`/about`), as `build/about/index.html`
- The Worker redirects the trailing-slash spelling to the canonical one
- RSS links and guids match that spelling; changing them would resurface every post as new for subscribers

## Special Features
- Library page has interactive SQL book search functionality, powered by DuckDB-WASM, over `/library.csv` (no Google Sheet or Goodreads feed any more)
- The library script stays inline (`is:inline type="module"`) because the SPA window loader re-runs inline module scripts when the Library opens in a new window
- Bundled component scripts (like Build-a-Bandmate's) load once, so they mount on any matching markup that turns up later; the window loader also copies a fetched page's head stylesheets over so component styles apply
- Code blocks are highlighted at build time by Shiki with both `github-light` and `github-dark`; `app.css` switches to the dark colors under the Nighttime look
- Dynamic window titles based on current page
- Responsive design hides sidepanel on mobile

## Testing
No test suite. `make check` type-checks; `make build` is the real smoke test.

## Common Tasks
- Blog posts: Add new files to `/src/content/posts/` (or run `make post`)
- Library: add a finished book with the `add-book` skill / `python3 scripts/library.py add`
- Styling: Modify `/static/app.css`
- Layout changes: Edit `/src/layouts/App.astro`
- Window behavior: Edit `/static/desktop.js`
- Menu items: Update the `.deskbar-teams` list in `nav.deskbar`
