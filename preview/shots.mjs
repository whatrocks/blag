// Preview only: pictures of the built Library, for looking at before a merge
import { chromium } from 'playwright';
import fs from 'node:fs';
import { serveBuild } from '../tests/helpers/site.mjs';
const plan = JSON.parse(fs.readFileSync(new URL('./plan.json', import.meta.url)));
fs.mkdirSync('shots', { recursive: true });
const server = await serveBuild();
const browser = await chromium.launch({ channel: 'chrome' });
const SIZES = { desktop: { width: 1400, height: 900 }, phone: { width: 390, height: 844 } };
const log = [];
for (const s of plan) for (const size of s.sizes ?? ['desktop', 'phone']) for (const look of s.looks ?? ['light']) {
  const ctx = await browser.newContext({ viewport: SIZES[size], colorScheme: look, reducedMotion: 'reduce', isMobile: size === 'phone', hasTouch: size === 'phone', deviceScaleFactor: 1 });
  await ctx.addInitScript(() => { Math.random = () => 0; });
  await ctx.route('**/*', (r) => new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort());
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  const name = `${s.name}-${size}-${look}`;
  try {
    const t = Date.now();
    await page.goto(server.url + s.url, { waitUntil: 'load' });
    const loaded = Date.now() - t;
    const r = s.run ? await (new Function('page', 't', `return (async () => { ${s.run} })()`))(page, t) : '';
    await page.waitForTimeout(s.wait ?? 600);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    await page.screenshot({ path: `shots/${name}.jpg`, type: 'jpeg', quality: 60, fullPage: !!s.full });
    log.push({ name, loaded, r, overflow, url: page.url().replace(server.url, ''), errs });
  } catch (e) {
    log.push({ name, error: String(e).slice(0, 600), errs });
    await page.screenshot({ path: `shots/${name}-FAILED.jpg`, type: 'jpeg', quality: 60 }).catch(() => {});
  }
  await ctx.close();
}
for (const f of fs.readdirSync('shots')) {
  const b = fs.readFileSync('shots/' + f).toString('base64');
  for (let i = 0; i < b.length; i += 4000) console.log(`@@IMG ${f} ${b.slice(i, i + 4000)}`);
}
for (const l of log) console.log('@@LOG ' + JSON.stringify(l));
await browser.close(); await server.close();
