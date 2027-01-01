// Throwaway: looks at the changed posts and the Library links they carry
import { chromium } from 'playwright';
import { serveBuild } from '../tests/helpers/site.mjs';
const out = (...a) => console.log('@@LOG', JSON.stringify(a));
const site = await serveBuild();
const b = await chromium.launch();
const P = ['add-some-ghibli-to-your-raspberry-pi','afternoon-with-arduino','borrowing-library-books-for-your-kindle','computers-by-the-decade','create-wonderful-things-be-good-have-fun','escaping-web-season-one-retrospective','flow-and-creative-computing','introducing-knerds','merlins-advice','mindstorms','novels-with-libraries','red-button-ii-the-giant-of-belvedere','sql-powered-reading-list','terminal-man-one-day-lord-shardik-will-return','writers-bane','writes-with'];
const page = await (await b.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
const queries = new Set();
for (const p of P) {
  await page.goto(`${site.url}/${p}`, { waitUntil: 'domcontentloaded' });
  const links = await page.locator('.main-window a').evaluateAll((as) => as.map((a) => [a.textContent, a.getAttribute('href')]).filter(([, h]) => h && (h.startsWith('/library') || h.includes('amazon.'))));
  for (const [t, h] of links) {
    if (h.includes('amazon.')) { if (!h.includes('tag=whatrocks09-20') || h.includes('%22')) out('BAD AMAZON', p, t, h); continue; }
    if (h.includes('sql=')) { queries.add(h); out(p, t, 'query'); continue; }
    const r = await fetch(site.url + h); const body = await r.text();
    out(p, t, h, r.status, body.match(/<title>([^<]*)/)?.[1], /Buy on Amazon/.test(body));
  }
}
for (const h of queries) {
  await page.goto(site.url + h, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(12000);
  out('QUERY', new URL(site.url + h).searchParams.get('sql').match(/where .*? order/)?.[0], await page.locator('#booklist').innerText().then((t) => t.replace(/\s+/g, ' ').slice(0, 300)), await page.locator('#booklist img').count());
}
for (const [p, sel, mobile] of [['merlins-advice', 'The Once and Future King', false], ['novels-with-libraries', 'my Library', false], ['writers-bane', 'my Library', true], ['escaping-web-season-one-retrospective', 'The Dream Machine', false]]) {
  const pg = await (await b.newContext({ viewport: mobile ? { width: 390, height: 800 } : { width: 1100, height: 750 } })).newPage();
  await pg.goto(`${site.url}/${p}`, { waitUntil: 'domcontentloaded' });
  const a = pg.locator('.main-window a', { hasText: sel }).first();
  await a.evaluate((el) => el.scrollIntoView({ block: 'center' })); await pg.waitForTimeout(1500);
  const buf = await pg.screenshot({ type: 'jpeg', quality: 55 });
  const s = buf.toString('base64'); for (let i = 0, n = 0; i < s.length; i += 4000, n++) console.log(`@@IMG ${p} ${n} ${s.slice(i, i + 4000)}`);
}
await b.close(); await site.close();
