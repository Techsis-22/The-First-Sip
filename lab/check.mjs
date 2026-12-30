// node check.mjs <desktop|phone|reduced> [walk|controls|sheet] [half 1|2]  Walks the page, saves a contact sheet, checks text contrast, controls and errors.
import { chromium } from 'playwright-core';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
const part = process.argv[3] || 'walk', mode = process.argv[2] || 'desktop', phone = mode === 'phone';
const half = +process.argv[4] || 0;
if (part === 'sheet') { execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', `shots/${mode}/%02d.jpg`, '-vf', `scale=${phone ? 200 : 480}:-2,tile=${phone ? '10x3' : '4x7'}`, '-frames:v', '1', `shots/${mode}.png`]); process.exit(); }
const out = part === 'walk' ? `shots/${mode}` : `shots/${mode}-controls`; if (half !== 2) fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true });
setTimeout(async () => { console.log('TOO SLOW'); await b.close(); process.exit(3); }, 50000).unref(); // never leave a hidden browser behind
const b = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe' });
const c = await b.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1440, height: 810 }, isMobile: phone, hasTouch: phone, deviceScaleFactor: 1, reducedMotion: mode === 'reduced' ? 'reduce' : 'no-preference' });
const p = await c.newPage(); const errors = [];
p.on('pageerror', (e) => errors.push(e.message)); p.on('response', (r) => { if (r.status() >= 400) errors.push(r.status() + ' ' + r.url()); });
await p.goto('http://127.0.0.1:4518/'); await p.evaluate(() => document.fonts.ready);
await p.mouse.move(1, 1); const t0 = Date.now(); await p.waitForFunction(() => document.querySelector('#film').dataset.ready, null, { timeout: 40000 }); const loadMs = Date.now() - t0; await p.waitForTimeout(500);
const go = async (t) => {
  await p.evaluate((t) => { const k = document.querySelector('.track'); scrollTo(0, t * (k.offsetHeight - innerHeight) / 13.8); }, t);
  if (mode === 'reduced') return p.waitForTimeout(120);
  await p.waitForFunction((t) => Math.abs(+document.querySelector('#film').dataset.t - t) < .01, t, { timeout: 15000 });
};
const lum = (r, g, b) => { const f = (v) => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }; return .2126 * f(r) + .7152 * f(g) + .0722 * f(b); };
const times = [0, .4, .9, 1.4, 1.9, 2.2, 2.6, 3.1, 3.7, 4.4, 4.6, 4.9, 5.3, 5.9, 6.5, 7.2, 7.8, 8.4, 9.1, 9.8, 10.4, 10.9, 11.3, 11.97, 12.6, 13.25, 13.5, 13.8];
let n = 0; const low = [];
n = half === 2 ? 14 : 0;
for (const t of part === 'walk' ? (half ? times.slice(half === 2 ? 14 : 0, half === 1 ? 14 : 28) : times) : []) {
  await go(t); await p.screenshot({ path: `${out}/${String(n++).padStart(2, '0')}.jpg`, type: 'jpeg', quality: 88 });
  const lines = await p.evaluate(() => [...document.querySelectorAll('.copy')].filter((e) => +e.style.opacity > .95).flatMap((e) => [...e.querySelectorAll('h1,h2,p,.quiet')].map((x) => {
    const r = document.createRange(); r.selectNodeContents(x); const q = r.getBoundingClientRect(), s = getComputedStyle(x);
    return { text: x.textContent.trim().slice(0, 30), x: q.x, y: q.y, w: q.width, h: q.height, ink: s.color, big: parseFloat(s.fontSize) >= 24, behind: 'behind' in e.dataset };
  })));
  if (!lines.length) continue;
  await p.addStyleTag({ content: '.copy h1,.copy h2,.copy p,.quiet{color:transparent!important;text-decoration-color:transparent!important}' });
  const png = `${out}/bare.png`; const vp = p.viewportSize(), X = Math.max(0, Math.floor(Math.min(...lines.map((l) => l.x)))), Y = Math.max(0, Math.floor(Math.min(...lines.map((l) => l.y)))), CW = Math.min(vp.width, Math.ceil(Math.max(...lines.map((l) => l.x + l.w)))) - X, CH = Math.min(vp.height, Math.ceil(Math.max(...lines.map((l) => l.y + l.h)))) - Y;
  await p.screenshot({ path: png, clip: { x: X, y: Y, width: CW, height: CH } }); await p.evaluate(() => document.head.lastElementChild.remove());
  const vw = p.viewportSize();
  const raw = execFileSync('ffmpeg', ['-v', 'error', '-i', png, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1e8 });
  for (const l of lines) {
    if (l.x < -1 && !l.behind || l.x + l.w > vw.width + 1 || l.y < 0 || l.y + l.h > vw.height + 1) low.push(`t=${t} OFF SCREEN "${l.text}"`);
    if (l.behind && l.big) continue; // the headline is meant to tuck behind the can
    const v = []; for (let y = Math.max(0, l.y | 0); y < Math.min(vw.height, l.y + l.h); y += 3) for (let x = Math.max(0, l.x | 0); x < Math.min(vw.width, l.x + l.w); x += 3) { const i = ((y - Y) * CW + x - X) * 3; if (i >= 0 && i + 2 < raw.length && x - X < CW) v.push(lum(raw[i], raw[i + 1], raw[i + 2])); }
    v.sort((a, b) => a - b); const bg = v[Math.floor(v.length * .98)], [r, gg, bb] = l.ink.match(/\d+/g).map(Number);
    const ratio = (lum(r, gg, bb) + .05) / (bg + .05); if (ratio < (l.big ? 3 : 4.5)) low.push(`t=${t} ${ratio.toFixed(2)}:1 "${l.text}"`);
  }
}
const result = { mode, loadMs, low, overflowX: await p.evaluate(() => document.documentElement.scrollWidth > innerWidth) };
if (part === 'controls') {
await go(3.7); await p.click('#crack'); await p.waitForTimeout(1100); await p.screenshot({ path: `${out}/open.png` });
await p.waitForTimeout(2600); result.afterOpen = await p.evaluate(() => [document.querySelector('#film').dataset.t, document.querySelector('.sound').textContent]);
await p.click('.sound'); result.soundToggle = await p.textContent('.sound');
await go(13.8); result.link = await p.getAttribute('.end a', 'href'); await p.click('#again'); await p.waitForTimeout(400); result.replayT = await p.evaluate(() => document.querySelector('#film').dataset.t);
if (mode === 'desktop') { // frame rate while scrolling through the pour
  result.fps = await p.evaluate(() => new Promise((ok) => { const k = document.querySelector('.track'), u = (k.offsetHeight - innerHeight) / 13.8; let n = 0; const s = performance.now(); const f = (now) => { n++; const e = (now - s) / 3000; scrollTo(0, (5 + e * 6) * u); e < 1 ? requestAnimationFrame(f) : ok(Math.round(n / 3)); }; requestAnimationFrame(f); }));
}
}
result.errors = errors; await b.close(); fs.rmSync(`${out}/bare.png`, { force: true });
const w = phone ? 200 : 480;
if (part === 'walk' && !half) execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', `${out}/%02d.jpg`, '-vf', `scale=${w}:-2,tile=${phone ? '10x3' : '4x7'}`, '-frames:v', '1', `shots/${mode}.png`]);
console.log(JSON.stringify(result, null, 1));
