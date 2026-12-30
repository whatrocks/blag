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
- `/src/pages/sitemap.xml.ts` - Sitemap of every page, named in `/static/robots.txt`; it picks up new posts, books and standalone pages by itself
- `/src/lib/llms.ts` - Builds `/llms.txt`, `/llms-recent.txt`, `/llms-full.txt` (endpoints in `/src/pages/`) and a raw `/<slug>.md` for every post (`/src/pages/[slug].md.ts`). Generated from the posts collection on every build; the bio, projects and profiles are read from `about.md`, so only the category headings in `llms.ts` are hand-edited
- `/src/components/Library.astro` + `LibraryScript.astro` - SQL book search widget and its DuckDB script. The default shelf is built into the page, so covers show before DuckDB loads; the filters write their SQL into the query box
- `/src/lib/library.ts` - Reads `/static/library.csv` at build time for the shelf, the book pages and Year in books. Its `DEFAULT_SQL` and `newestFirst()` have to agree, as does `composeSql()` in `LibraryScript.astro`
- `/src/pages/library/[book].astro` + `years.astro` - A page per book, named after its cover file, and Year in books
- `/static/library.csv` - The Library's book list (one row per finished book), with covers in `/static/img/covers/`. Kept by `/scripts/library.py` (lookup, add, enrich, import-goodreads), which pulls covers and details from Goodreads' public book pages with Open Library as fallback. The `add-book` skill (`/.claude/skills/add-book/`) is the routine for logging a book Charlie finished
- `/src/components/Newsletter.astro` - Newsletter signup at the foot of the About page: a plain form, no script, that opens Substack's subscribe page in a new tab with the address filled in (`?email=`)
- `/src/pages/extras.astro` - Extras folder window, an icon view of odds and ends
- `/src/pages/podcasts.astro` + `/src/pages/podcasts/` - Podcasts folder (Fahrenheit 52, CS Primer Show, Escaping Web), each show a page with its player and a "Play on the Radio" button (`data-radio-tune`)
- `/src/pages/music.astro` + `/src/pages/music/` - Music folder, holding Money Back Guarantee*
- `/src/pages/wake-up-call.astro` + `/src/components/BuildABand.astro` - Build-a-Bandmate: the clay Money Back Guarantee* band jamming through Wake-Up Call (song chart in `/src/data/wake-up-call.ts`), moved here from mbgstar.com
- `/src/lib/posts.ts` - Slug, filtering and sorting helpers shared by the routes and feed
- `/src/lib/preview.ts` + `/src/pages/previews/[slug].jpg.ts` - Link preview pictures: a post's frontmatter `image` (a path inside `/static/img/`) becomes a 1200px JPEG at `/previews/<slug>.jpg` during the build. Everything without one uses `/static/img/link-preview.png`; book pages use their cover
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
- Pull requests are type-checked, built and tested by `.github/workflows/ci.yml` (see Testing)
- Pushing to `main` builds and deploys via `.github/workflows/deploy.yml`, which first runs `ci.yml` (a failure stops the deploy), then runs the repo's pinned wrangler with the `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` repository secrets; `make deploy` deploys by hand
- `html_handling: "drop-trailing-slash"` means `/about/` redirects to `/about`
- `not_found_handling: "404-page"` serves `build/404.html` from `/src/pages/404.astro`
- Redirects go in `/static/_redirects` (served from the site root, real 301s)
- `/static/.assetsignore` keeps junk like `.DS_Store` out of the uploaded assets
- `wrangler dev` serves the built site with these rules applied, which is the way to test routing changes

## Design System
- BeOS look: blue desktop (`--desktop`), yellow title tabs on the focused window (gray when unfocused), gray beveled `.window-frame` around contents
- Each window is `.title-bar` (the tab, with close + zoom buttons) followed by a `.window-frame` wrapper; `createWindow()` in `/static/desktop.js` builds the same structure
- Deskbar (`nav.deskbar`) in the top-right corner: ¶ Charlie (links home), a fold button, the tray (date and time), the Daytime/Nighttime looks switch, and Posts/About/Library/Podcasts/Music/Extras entries; becomes a horizontal bar on mobile
- Deskbar folding: the » button folds it to a corner tab naming the window in front. The choice persists in `localStorage` (`beos-deskbar`); with none saved it starts folded under 1240px wide. The desktop icons are placed just under the Deskbar's foot by `/static/desktop.js`, wrapping into more columns to the left when they run out of room
- Looks: `data-theme` on `<html>` is `light` (Daytime) or `dark` (Nighttime), saved in `localStorage` (`beos-look`) and otherwise following the system. An inline script in `App.astro`'s head applies the look and fold before first paint. Every color is a CSS variable on `:root`, overridden per look in `/static/app.css`, so new styles should use the variables rather than raw colors
- Neko: the cat from oneko.js (vendored unchanged as `/static/oneko.js` + `oneko.gif`, MIT) chases the pointer. On by default; the Deskbar's Neko/No Neko switch saves the choice in `localStorage` (`beos-neko`). `desktop.js` starts it by injecting the script and stops it by removing `#oneko`. Not shown on touch screens, mobile widths or with reduced motion
- Desktop only: double-clicking a tab minimizes the window; the Deskbar's `#deskbar-windows` list shows open windows (click to restore/focus, click the focused one to minimize). Window positions, stacking, minimized/zoomed state and open page windows persist in `localStorage` (`beos-desktop-v1`)
- Colors are CSS variables on `:root` in `/static/app.css` (see Looks above)
- Icons are 160px transparent PNGs in `/static/icons/`, shown at 64px on the desktop and in folder windows, 22px in the Deskbar and 36px on the Radio. One per desktop entry (`posts`, `about`, `library`, `podcasts`, `music`, `extras`), the clay bandmate (`wake-up-call.png`) for Wake-Up Call and Money Back Guarantee*, the Radio's `cassette.png`, and the About page's Points Elsewhere links (`youtube.png`, `twitter.png`, …). `windowIcon()` in `/static/desktop.js` picks the Deskbar icon for each open window (posts for any post)
- Icon style, for new ones to match:
  - Chunky, glossy cartoon objects in a 3/4 view from above, tilted so a darker side face shows along the right and bottom edges; a logo becomes a thick extruded slab (tile, badge or bubble), not a flat glyph
  - A thick, even black outline (about 4% of the icon's width) around the whole silhouette and its main parts, with rounded corners and ends
  - Saturated flat colors with one darker shade on the side faces, a soft highlight or white glint on the lit top-left edges, and no gradients beyond that
  - A soft gray drop shadow falling down and to the right on the ground, part of the image (the CSS adds none)
  - Little or no text; a logo's own letter or mark is fine
  - The object fills its square, with a little room for the shadow
- Making one: draw (or generate) it on a transparent or plain white/light-gray background, then run `python3 scripts/make-icon.py input.png static/icons/name.png`. It removes a light background by flooding in from the edges (so the outline must be closed), keeps the shadow as translucent black, trims, centers it on the 160px square and saves a 256-color PNG. `--box X0,Y0,X1,Y1` cuts one icon out of a sheet; add `--keep-scale` when cutting a sheet drawn at one scale so the icons keep their relative sizes
- Fonts: Outfit for titles and headings (`--display-font`), Figtree for everything else (`--ui-font`), self-hosted from the `@fontsource-variable` packages imported in `App.astro`
- Radio (`/src/components/Radio.astro`, styles under `.radio` in `app.css`): one WinAmp-style player bar fixed across the bottom, no popups. Transport buttons, an LCD (spectrum analyzer, elapsed time, scrolling title, track length), a seek bar, volume, and three channels: Fahrenheit 52 (episode MP3s from `whatrocks.github.io/f52a`, played in an `<audio>` element), CS Primer Show and Money Back Guarantee* (YouTube playlists through the IFrame Player API, the video shown tiny in the LCD; hovering it offers an expand button that opens it as a skinned video window over the bar, and Esc shrinks it). The analyzer reads Fahrenheit 52's real spectrum through a Web Audio `AnalyserNode` (the `<audio>` is `crossOrigin="anonymous"`, which works because GitHub Pages sends CORS headers); YouTube's audio can't be read, so on those channels the video covers it. After loading a YouTube playlist the bar checks that it actually replaced the last one, since an ID that doesn't resolve can leave the previous channel's videos playing; the MBG channel then falls back to `mbgVideos`. Episode list and playlist IDs live in `/src/data/radio.ts`. Channel, F52 episode and volume persist in `localStorage` (`beos-radio`). It sits outside every window, so SPA navigation keeps it playing; `.everything` is shortened by `--radio-h` to make room. The skin keeps its own `--amp-*` colors in both looks

## Page Layout Logic
`App.astro` keys this off the page's slug, passed in by `[slug].astro`:
- **Homepage** (no slug): Shows "Posts" in the title bar
- **About page** (`about`): Shows "About" in title, 2x width
- **Library page** (`library`): Shows "Library" in title, 2x width
- **Blog posts**: Individual titles
- **Book pages and Year in books** (`library/...`): the book's or page's title, normal width; they skip the post header
- **Extras** (`extras`), **Wake-Up Call** (`wake-up-call`), **Podcasts**, **Music** and the show pages inside them: standalone pages in `/src/pages/`, not in the posts collection (the shows live under `/podcasts/` and `/music/` because `/fahrenheit-52` and `/cs-primer-show` are posts)
- `about`, `library`, `books`, `walkingman`, `extras`, `wake-up-call` and the Podcasts/Music folders and show pages skip the post title/date header (`UNTITLED_PAGES` in `App.astro`); `about`, `books`, `library` and `walkingman` are also left out of the homepage listing and the RSS feed (see `PAGE_SLUGS` in `/src/lib/posts.ts`)

## Width Rules
- Default window: 720px max-width
- About/Library pages: 1440px window, 1400px content (double width)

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
- Links with a query string (shared `/library?sql=` searches) load as full pages instead of opening a window, because windows are kept by path alone

## Images
- Posts show pictures at most 720px wide (1400px in a zoomed window), so files in `/static/img/` stay at 1600px wide or less: photos as JPEG (quality 85), big screenshots and art as WebP (quality 90)
- Moving pictures: footage as a silent H.264 `.mp4` in a `<video autoplay loop muted playsinline>`, screenshots as animated WebP. GIFs come out many times larger
- The larger PNG and GIF originals stay next to the smaller copies the posts use, because feed readers and other sites may point at them. A frontmatter `image` can name either
- `.github/workflows/images.yml` recompresses JPEGs and PNGs added in a pull request but doesn't resize them, and it leaves WebP alone

## Testing
- `make build && make test` (or `npm test`) runs the tests in `/tests/` against `build/`, with Node's built-in test runner. `npm run test:build` and `npm run test:browser` run each half
- `tests/build.test.mjs`: post frontmatter (title, real `YYYY-MM-DD` date, lowercase-hyphenated file name), every post built as HTML and `.md`, the homepage listing, internal links and assets resolving (including absolute links to the site's own domain), `_redirects` targets, the RSS feed (one item per post, no pages, guids unchanged in spelling, newest first) and the llms.txt files
- `tests/browser.test.mjs`: Playwright (pinned in `package.json`) loads the built site through `tests/helpers/site.mjs`, a small server that follows the Worker's routing rules, with outside hosts blocked. Checks pages load without script errors and the window manager: opening, focusing, closing, minimizing, zooming, dragging, back/forward, persistence across reloads, the Deskbar switches, and plain navigation on mobile
- `.github/workflows/ci.yml` runs `check`, `build` and both test files on every pull request, and `deploy.yml` calls it before deploying
- A new standalone page in `/src/pages/` belongs in `STANDALONE` in `tests/build.test.mjs` (and in the browser test's URL list if it has scripts)

## Common Tasks
- Blog posts: Add new files to `/src/content/posts/` (or run `make post`)
- Library: add a finished book with the `add-book` skill / `python3 scripts/library.py add`
- Styling: Modify `/static/app.css`
- Layout changes: Edit `/src/layouts/App.astro`
- Window behavior: Edit `/static/desktop.js`
- Menu items: Update the `.deskbar-teams` list in `nav.deskbar`
