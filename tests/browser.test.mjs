// Browser checks on the built site: pages load without script errors, and
// the window manager in static/desktop.js opens, closes, restores and
// remembers windows. Run `npm run build` first. Requests to other hosts
// (YouTube, Substack, the DuckDB CDN) are blocked, so the tests don't depend
// on the network.
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { chromium } from 'playwright';
import { assertBuilt, libraryBooks, loadPosts, pageSlugs, serveBuild } from './helpers/site.mjs';

const DESKTOP = { width: 1400, height: 900 };
const PHONE = { width: 390, height: 844 };

let server;
let browser;

before(async () => {
  assertBuilt();
  server = await serveBuild();
  browser = await chromium.launch();
});

after(async () => {
  await browser?.close();
  await server?.close();
});

// A fresh browser context (empty localStorage) with outside hosts blocked.
// Returns the page and the list of uncaught script errors seen on it.
async function open(viewport = DESKTOP) {
  const context = await browser.newContext({ viewport, reducedMotion: 'reduce' });
  await context.route('**/*', (route) => {
    const { hostname } = new URL(route.request().url());
    return hostname === '127.0.0.1' ? route.continue() : route.abort();
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message));
  page.close = async () => context.close();
  return { page, errors };
}

const path = (page) => new URL(page.url()).pathname;
const pageWindow = (page, url) => page.locator(`.window[data-url="${url}"]`);
const firstPost = () => {
  const pages = pageSlugs();
  return loadPosts()
    .filter((p) => !pages.has(p.slug))
    .sort((a, b) => b.data.date.localeCompare(a.data.date))[0];
};

describe('pages load without script errors', () => {
  const post = firstPost();
  const urls = [
    '/',
    '/about',
    '/library',
    '/library/years',
    `/library/${libraryBooks()[0].slug}`,
    '/extras',
    '/podcasts',
    '/podcasts/fahrenheit-52',
    '/music',
    '/music/money-back-guarantee',
    '/wake-up-call',
    `/${post.slug}`,
  ];
  for (const url of urls) {
    test(url, async () => {
      const { page, errors } = await open();
      const resp = await page.goto(server.url + url);
      assert.equal(resp.status(), 200);
      await page.waitForLoadState('load');
      await assert.doesNotReject(page.locator('.window.main-window.focused').waitFor());
      // The Deskbar lists the open window once desktop.js has run
      assert.ok((await page.locator('#deskbar-windows li').count()) >= 1, 'Deskbar window list is empty');
      assert.deepEqual(errors, []);
      await page.close();
    });
  }

  test('unknown paths get the 404 page', async () => {
    const { page, errors } = await open();
    const resp = await page.goto(server.url + '/no-such-page');
    assert.equal(resp.status(), 404);
    await page.locator('.window.main-window').waitFor();
    assert.deepEqual(errors, []);
    await page.close();
  });
});

describe('window manager (desktop)', () => {
  const post = firstPost();
  const postUrl = `/${post.slug}`;

  test('clicking a post opens it in a new focused window and updates the URL', async () => {
    const { page, errors } = await open();
    await page.goto(server.url + '/');
    await page.locator(`.main-window a[href="${postUrl}"]`).click();
    const win = pageWindow(page, postUrl);
    await win.waitFor();
    assert.equal(await page.locator('.window').count(), 2, 'the homepage window should stay open');
    assert.match(await win.getAttribute('class'), /\bfocused\b/);
    assert.equal((await win.locator('.title-bar .title').textContent()).trim(), post.data.title);
    assert.equal(path(page), postUrl);
    assert.ok((await win.locator('.window-contents').innerHTML()).length > 100, 'window has no content');

    // Clicking the same link again focuses the window instead of opening another
    await pageWindow(page, '/').locator('.title-bar').click();
    assert.equal(path(page), '/');
    await page.locator(`.main-window a[href="${postUrl}"]`).click();
    assert.equal(await pageWindow(page, postUrl).count(), 1);
    assert.equal(path(page), postUrl);
    assert.deepEqual(errors, []);
    await page.close();
  });

  test('Cmd/Ctrl-click leaves the link to the browser (new tab)', async () => {
    const { page } = await open();
    await page.goto(server.url + '/');
    const [tab] = await Promise.all([
      page.context().waitForEvent('page'),
      page.locator(`.main-window a[href="${postUrl}"]`).click({ modifiers: ['ControlOrMeta'] }),
    ]);
    await tab.waitForLoadState();
    assert.equal(path(tab), postUrl);
    assert.equal(await pageWindow(page, postUrl).count(), 0, 'a window opened as well');
    assert.equal(path(page), '/');
    await page.close();
  });

  test('links to files load normally instead of opening a window', async () => {
    const { page } = await open();
    await page.goto(server.url + '/');
    for (const file of ['/llms.txt', `${postUrl}.md`]) {
      await page.locator('.main-window .window-contents').evaluate((el, href) => {
        el.insertAdjacentHTML('afterbegin', `<a id="file-link" href="${href}">file</a>`);
      }, file);
      await Promise.all([page.waitForURL(`**${file}`), page.locator('#file-link').click()]);
      assert.equal(path(page), file);
      await page.goBack();
      await page.locator('.window.main-window').waitFor();
    }
    await page.close();
  });

  test('closing the focused window focuses the one beneath and restores its URL', async () => {
    const { page } = await open();
    await page.goto(server.url + '/');
    await page.locator(`.main-window a[href="${postUrl}"]`).click();
    const win = pageWindow(page, postUrl);
    await win.waitFor();
    await win.locator('.close').click();
    assert.equal(await win.count(), 0);
    assert.equal(path(page), '/');
    assert.match(await pageWindow(page, '/').getAttribute('class'), /\bfocused\b/);
    await page.close();
  });

  test('back and forward move focus between windows', async () => {
    const { page } = await open();
    await page.goto(server.url + '/');
    await page.locator(`.main-window a[href="${postUrl}"]`).click();
    await pageWindow(page, postUrl).waitFor();
    await page.goBack();
    await page.waitForFunction(() => document.querySelector('.window[data-url="/"]').classList.contains('focused'));
    assert.equal(path(page), '/');
    await page.goForward();
    await page.waitForFunction((u) => document.querySelector(`.window[data-url="${u}"]`).classList.contains('focused'), postUrl);
    assert.equal(path(page), postUrl);
    await page.close();
  });

  test('double-clicking a desktop icon opens its window', async () => {
    const { page, errors } = await open();
    // Windows open at a random spot across the desktop, which can be on top
    // of the icons. Keep this one at the left, clear of them.
    await page.addInitScript(() => { Math.random = () => 0; });
    await page.goto(server.url + '/');
    await page.locator('.desktop-icon[data-url="/extras"]').dblclick();
    const win = pageWindow(page, '/extras');
    await win.waitFor();
    assert.equal(path(page), '/extras');
    assert.deepEqual(errors, []);
    await page.close();
  });

  test('double-clicking a tab minimizes the window; the Deskbar restores it', async () => {
    const { page } = await open();
    await page.goto(server.url + '/');
    const main = pageWindow(page, '/');
    await main.locator('.title-bar .title').dblclick();
    assert.match(await main.getAttribute('class'), /\bminimized\b/);
    await page.locator('#deskbar-windows .deskbar-window.minimized').click();
    assert.doesNotMatch(await main.getAttribute('class'), /\bminimized\b/);
    assert.match(await main.getAttribute('class'), /\bfocused\b/);
    await page.close();
  });

  test('the zoom button toggles a full-screen window', async () => {
    const { page } = await open();
    await page.goto(server.url + '/');
    const main = pageWindow(page, '/');
    await main.locator('.resize').click();
    assert.match(await main.getAttribute('class'), /\bmaximized\b/);
    await main.locator('.resize').click();
    assert.doesNotMatch(await main.getAttribute('class'), /\bmaximized\b/);
    await page.close();
  });

  test('dragging a tab moves the window', async () => {
    const { page } = await open();
    await page.goto(server.url + '/');
    const tab = pageWindow(page, '/').locator('.title-bar .title');
    const box = await tab.boundingBox();
    await page.mouse.move(box.x + 5, box.y + 5);
    await page.mouse.down();
    await page.mouse.move(box.x + 105, box.y + 85, { steps: 5 });
    await page.mouse.up();
    const moved = await tab.boundingBox();
    assert.ok(Math.abs(moved.x - box.x - 100) < 2 && Math.abs(moved.y - box.y - 80) < 2, 'window did not follow the pointer');
    await page.close();
  });

  test('open windows and positions come back after a reload', async () => {
    const { page, errors } = await open();
    await page.goto(server.url + '/');
    await page.locator(`.main-window a[href="${postUrl}"]`).click();
    const win = pageWindow(page, postUrl);
    await win.waitFor();
    await win.evaluate((el) => { el.style.left = '333px'; el.style.top = '222px'; });
    // Back to the homepage and reload: the post window should be reopened
    // in the background, where it was.
    await page.goto(server.url + '/');
    await win.waitFor();
    assert.equal(await win.evaluate((el) => el.style.left), '333px');
    assert.equal(await win.evaluate((el) => el.style.top), '222px');
    assert.match(await pageWindow(page, '/').getAttribute('class'), /\bfocused\b/);
    assert.equal(path(page), '/');
    assert.deepEqual(errors, []);
    await page.close();
  });

  test('a fetched page that adds a component script still works (Wake-Up Call)', async () => {
    const { page, errors } = await open();
    await page.goto(server.url + '/extras');
    await page.locator('.main-window a[href="/wake-up-call"]').first().click();
    await pageWindow(page, '/wake-up-call').waitFor();
    assert.deepEqual(errors, []);
    await page.close();
  });
});

// The SQL engine comes from a CDN, which is blocked here, so these cover what
// the page does without it.
describe('Library', () => {
  test('the shelf shows every book before the SQL engine loads', async () => {
    const { page, errors } = await open();
    await page.goto(server.url + '/library');
    const books = libraryBooks();
    const cards = page.locator('#booklist .card');
    assert.equal(await cards.count(), books.length);
    assert.ok(await cards.first().isVisible());
    assert.match(await page.locator('#library-input').innerText(), /^select .* from library order by date_read desc, title;$/);
    const shown = await page.locator('#booklist .card img').evaluateAll((imgs) => imgs.map((img) => img.getAttribute('src')));
    const shownDates = shown.map((src) => books.find((b) => b.cover === src).date);
    assert.deepEqual(shownDates, [...shownDates].sort().reverse(), 'the shelf is not newest first');
    assert.deepEqual(errors, []);
    await page.close();
  });

  test('the Year in books link is in reach, not under the Deskbar', async () => {
    for (const viewport of [DESKTOP, PHONE]) {
      const { page } = await open(viewport);
      await page.goto(server.url + '/library');
      const onTop = await page.locator('#library-years').evaluate((link) => {
        const box = link.getBoundingClientRect();
        return document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2) === link;
      });
      assert.ok(onTop, `something covers the link at ${viewport.width}px`);
      await page.close();
    }
  });

  test('a shared ?sql= link shows its own query, not the shelf', async () => {
    const { page, errors } = await open();
    const sql = "select title from library where topic = 'Writing'";
    await page.goto(server.url + '/library?sql=' + encodeURIComponent(sql));
    assert.equal(await page.locator('#library-input').innerText(), sql);
    await page.getByText("the SQL engine couldn't load").waitFor();
    assert.equal(await page.locator('#booklist .card').count(), 0);
    assert.deepEqual(errors, []);
    await page.close();
  });

  test('the filters write their SQL into the box and the URL', async () => {
    const { page, errors } = await open();
    await page.goto(server.url + '/library');
    const input = page.locator('#library-input');
    const start = await input.innerText();
    const sqlParam = () => new URL(page.url()).searchParams.get('sql');
    const picks = page.locator('#library-picks');

    await picks.getByRole('button', { name: 'Favorites' }).click();
    await picks.locator('[data-pick="genre"]').selectOption('Fantasy');
    await picks.locator('[data-pick="year"]').selectOption('2025');
    const sql = "select author, title, cover_url, amazon_link from library where is_favorite = true and genre = 'Fantasy' and year_read = 2025 order by date_read desc, title;";
    assert.equal(await input.innerText(), sql);
    assert.equal(sqlParam(), sql);

    // Opening that link picks the same filters again
    await page.reload();
    assert.equal(await picks.locator('[data-pick="favorite"]').getAttribute('aria-pressed'), 'true');
    assert.equal(await picks.locator('[data-pick="genre"]').inputValue(), 'Fantasy');
    assert.equal(await picks.locator('[data-pick="year"]').inputValue(), '2025');

    await picks.getByRole('button', { name: 'All books' }).click();
    assert.equal(await input.innerText(), start);
    assert.equal(sqlParam(), null);
    assert.deepEqual(errors, []);
    await page.close();
  });

  test("a cover opens the book's page in its own window", async () => {
    const { page, errors } = await open();
    await page.goto(server.url + '/library');
    const cover = page.locator('#booklist .card-cover').first();
    const url = await cover.getAttribute('href');
    await cover.click();
    const win = pageWindow(page, url);
    await win.locator('.book-title').waitFor();
    assert.equal(path(page), url);
    assert.equal(await pageWindow(page, '/library').count(), 1, 'the Library window should stay open');
    assert.deepEqual(errors, []);
    await page.close();
  });

  test('a ?sql= link clicked inside the site keeps its query', async () => {
    const { page } = await open();
    await page.goto(server.url + '/sql-powered-reading-list');
    const link = page.locator('.main-window a[href^="/library/?sql="]').first();
    const sql = new URL(await link.getAttribute('href'), server.url).searchParams.get('sql');
    await Promise.all([page.waitForURL('**/library?sql=*'), link.click()]);
    assert.equal(await page.locator('#library-input').innerText(), sql);
    await page.close();
  });
});

describe('newsletter signup', () => {
  test('hands the address to Substack in a new tab, from a window too', async () => {
    const { page } = await open();
    await page.goto(server.url + '/');
    await page.locator('.deskbar-teams a[href="/about"]').click();
    const form = pageWindow(page, '/about').locator('.newsletter form');

    // Nothing is sent for an empty or half-typed address
    await form.locator('input').fill('reader');
    await form.locator('button').click();
    assert.equal(page.context().pages().length, 1);

    await form.locator('input').fill('reader+blag@example.com');
    const [request] = await Promise.all([
      page.context().waitForEvent('request', (r) => r.url().includes('substack.com')),
      form.locator('button').click(),
    ]);
    assert.equal(request.url(), 'https://whatrocks.substack.com/subscribe?email=reader%2Bblag%40example.com');
    assert.equal(path(page), '/about', 'the site should stay open');
    await page.close();
  });
});

describe('Deskbar', () => {
  test('the look switch sets the theme and remembers it', async () => {
    const { page } = await open();
    await page.emulateMedia({ colorScheme: 'light' });
    await page.goto(server.url + '/');
    assert.equal(await page.locator('html').getAttribute('data-theme'), 'light');
    await page.locator('[data-set-look="dark"]').click();
    assert.equal(await page.locator('html').getAttribute('data-theme'), 'dark');
    assert.equal(await page.locator('[data-set-look="dark"]').getAttribute('aria-pressed'), 'true');
    await page.reload();
    assert.equal(await page.locator('html').getAttribute('data-theme'), 'dark');
    await page.close();
  });

  test('the fold button folds the Deskbar and remembers it', async () => {
    const { page } = await open();
    await page.goto(server.url + '/');
    assert.equal(await page.locator('html').getAttribute('data-deskbar'), 'open');
    await page.locator('#deskbar-fold').click();
    assert.equal(await page.locator('html').getAttribute('data-deskbar'), 'folded');
    await page.reload();
    assert.equal(await page.locator('html').getAttribute('data-deskbar'), 'folded');
    await page.close();
  });
});

describe('mobile', () => {
  test('links load a new page instead of opening a window', async () => {
    const post = firstPost();
    const { page, errors } = await open(PHONE);
    await page.goto(server.url + '/');
    await Promise.all([page.waitForURL(`**/${post.slug}`), page.locator(`.main-window a[href="/${post.slug}"]`).click()]);
    assert.equal(await page.locator('.window').count(), 1);
    assert.equal((await page.locator('.main-window .title-bar .title').textContent()).trim(), post.data.title);
    assert.deepEqual(errors, []);
    await page.close();
  });
});
