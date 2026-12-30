// Throwaway: reads the live public site and prints what it serves
import { chromium } from 'playwright';
import fs from 'node:fs';
const S = 'https://www.charlieharrington.com', out = (...a) => console.log('@@LOG', JSON.stringify(a));
const get = (u) => fetch(u, { signal: AbortSignal.timeout(20000) });
const meta = (h, n) => h.match(new RegExp(`<meta (?:property|name)="${n}" content="([^"]*)"`))?.[1];
const map = await (await get(S + '/sitemap.xml')).text();
const urls = [...map.matchAll(/<loc>([^<]*)<\/loc>/g)].map((m) => m[1]);
out('sitemap', urls.length, 'robots', (await (await get(S + '/robots.txt')).text()).match(/Sitemap.*/)?.[0]);
const bad = [], substack = [], forms = [], nofeed = [], imgs = new Set(), assets = new Set();
let i = 0;
await Promise.all(Array.from({ length: 12 }, async () => { while (i < urls.length) { const u = urls[i++]; try {
  const r = await get(u), h = await r.text(), img = meta(h, 'og:image');
  if (r.status !== 200 || !img || !meta(h, 'og:title') || !meta(h, 'og:description')) bad.push([u, r.status, img]);
  imgs.add(img);
  if (/src="[^"]*substack\.com/.test(h)) substack.push(u);
  if (h.includes('class="newsletter"')) forms.push(u);
  if (!h.includes('application/rss+xml')) nofeed.push(u);
  for (const m of h.matchAll(/src="(\/img\/[^"]+)"/g)) assets.add(S + m[1]);
} catch (e) { bad.push([u, String(e)]); } } }));
out('pages without a full preview', bad.length, bad.slice(0, 5), 'substack frames', substack, 'signup on', forms, 'no feed link', nofeed.length);
const all = [...new Set([...imgs, ...assets, ...['binary.gif', 'blink.gif', 'wayback/whitehouse.gif', 'WormieLive.gif', 'slac/map.png', 'ocean.png', 'uno.jpg'].map((f) => `${S}/img/${f}`)])];
const broken = []; let k = 0;
await Promise.all(Array.from({ length: 12 }, async () => { while (k < all.length) { const u = all[k++]; try { const r = await fetch(u, { method: 'HEAD', signal: AbortSignal.timeout(20000) }); if (r.status !== 200 || !/^(image|video)\//.test(r.headers.get('content-type') ?? '')) broken.push([u, r.status, r.headers.get('content-type')]); } catch (e) { broken.push([u, String(e)]); } } }));
out('preview pictures', imgs.size, 'pictures and videos checked', all.length, 'broken', broken.length, broken.slice(0, 8));
for (const p of ['/', '/notes-on-slac', '/pseudoclassical-star-wars']) { const h = await (await get(S + p)).text(); out(p, meta(h, 'og:title'), meta(h, 'og:image'), meta(h, 'twitter:card')); }
const b = await chromium.launch({ channel: 'chrome' }); const pg = await (await b.newContext({ viewport: { width: 1400, height: 900 } })).newPage();
for (const [p, n] of [['/afternoon-with-arduino', 'live-arduino'], ['/teaching-my-robot-with-tensorflow', 'live-robot'], ['/space-time-travel-with-wormie', 'live-wormie']]) {
  await pg.goto(S + p, { waitUntil: 'domcontentloaded' }); const v = pg.locator('.main-window video').last(); await v.scrollIntoViewIfNeeded(); await pg.waitForTimeout(4000);
  out(p, await v.evaluate((v) => [v.currentSrc, v.paused, v.currentTime, v.error?.message ?? null]));
}
await b.close();
