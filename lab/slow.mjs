// A phone visitor on a slow connection (130 KB a second). Add an address to test a public site as it is: what is on screen after a few seconds?
import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe' }); setTimeout(async () => { console.log('TOO SLOW'); await b.close(); process.exit(3); }, 52000).unref();
const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })).newPage(); let frames = 0; const errors = []; const s = Date.now();
p.on('requestfinished', (r) => { if (/\/(am|bm)\//.test(r.url())) frames++; }); p.on('pageerror', (e) => errors.push(e.message));
const cdp = await p.context().newCDPSession(p); if (!process.argv[2]) await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 300, downloadThroughput: 130000, uploadThroughput: 60000 });
await p.goto(process.argv[2] || 'http://127.0.0.1:4518/', { waitUntil: 'commit' }); await p.waitForFunction(() => document.querySelector('#film')?.dataset.t && performance.getEntriesByName(new URL('assets/can-m.webp', location.href).href).length, null, { timeout: 25000 });
console.log('can on screen after', Date.now() - s, 'ms');
let i = 0; for (const t of [0, 3.7, 6, 7.8, 9.8]) { await p.evaluate((t) => { const k = document.querySelector('.track'); scrollTo(0, t * (k.offsetHeight - innerHeight) / 13.8); }, t); await p.waitForTimeout(2200); await p.screenshot({ path: `shots/p/slow${i++}.jpg`, type: 'jpeg' }); console.log('stop', t, 'at', Date.now() - s, 'ms, frames loaded', frames); }
console.log('errors', errors); await b.close();
