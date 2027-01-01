// Throwaway: reads the built Escaping Web post and pictures the repaired lists
import { chromium } from 'playwright';
import { serveBuild } from '../tests/helpers/site.mjs';
const out = (...a) => console.log('@@LOG', JSON.stringify(a));
const site = await serveBuild();
const b = await chromium.launch();
const pg = await (await b.newContext({ viewport: { width: 1100, height: 1000 } })).newPage();
await pg.goto(`${site.url}/escaping-web-season-one-retrospective`, { waitUntil: 'domcontentloaded' });
const links = await pg.locator('.main-window a').evaluateAll((as) => as.map((a) => [a.textContent, a.getAttribute('href')]));
out('links', links.length, 'with a quote mark', links.filter(([, h]) => /%22|"/.test(h ?? '')));
const at = links.findIndex(([t]) => t === 'Project Euler');
out('episode 6', links.slice(at));
out('felix', links.filter(([t]) => t.startsWith('Felix Tripier on')));
await pg.locator('.main-window a', { hasText: 'SICP' }).last().evaluate((el) => el.scrollIntoView({ block: 'center' })); await pg.waitForTimeout(1500);
const s = (await pg.screenshot({ type: 'jpeg', quality: 55 })).toString('base64');
for (let i = 0, n = 0; i < s.length; i += 4000, n++) console.log(`@@IMG ew6 ${n} ${s.slice(i, i + 4000)}`);
await b.close(); await site.close();
