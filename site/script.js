/* The First Sip. One canvas, one camera, one timeline.
   Time (t) is measured in screens scrolled. Everything on screen is a function
   of t, so scrolling back up un-pours the glass. */
(() => {
  const canvas = document.getElementById('film');
  const g = canvas.getContext('2d');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const END = 13.8;
  const BG = '6,4,4';
  let W, H, dpr, tall, t = 0, last = 0, dirty = true;
  const pointer = { x: -999, y: -999, nx: 0, ny: 0, sx: 0, sy: 0 };

  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const span = (v, a, b) => clamp((v - a) / (b - a));
  const ease = (x) => x * x * (3 - 2 * x);
  const mix = (a, b, k) => a + (b - a) * k;

  /* ---------- pictures ---------- */
  const small = innerWidth < 800;
  const load = (src) => { const i = new Image(); i.decoding = 'async'; let tries = 0; i.onload = () => { dirty = true; }; i.onerror = () => { if (++tries < 4) setTimeout(() => { i.src = `${src}?retry=${tries}`; }, 600 * tries); }; i.src = src; return i; };
  const still = (n) => load(`assets/${n}${small ? '-m' : ''}.webp`);
  const pics = { can: still('can'), lid: still('lid'), ice: null };
  const reels = { a: { n: small ? 42 : 84, f: [], z: [], from: 4.8, to: 8.6 }, b: { n: small ? 28 : 56, f: [], z: [], from: 8.3, to: 12.6 } };
  // A tiny 12-picture version of each pour comes first, so a slow connection still sees the glass fill.
  async function loadStart(k) {
    for (let tries = 0; tries < 4; tries++) {
      try {
        const r = await fetch(`assets/${k}${small ? 'm' : ''}-start.webp`); if (!r.ok) throw new Error(r.status);
        const sheet = await createImageBitmap(await r.blob()), w = sheet.width / 4, h = sheet.height / 3;
        reels[k].start = await Promise.all(Array.from({ length: 12 }, (_, i) => createImageBitmap(sheet, (i % 4) * w, Math.floor(i / 4) * h, w, h)));
        sheet.close(); dirty = true; return;
      } catch (e) { await new Promise((ok) => setTimeout(ok, 500 * (tries + 1))); }
    }
  }
  let started = false;
  async function loadRest() {
    if (started) return; started = true;
    await Promise.all([loadStart('a'), loadStart('b')]);
    pics.ice = still('ice');
    // Coarse to fine: every 8th frame first, so a fast scroller always has a picture.
    const queue = [];
    for (const step of [8, 4, 2, 1])
      for (const k of ['a', 'b'])
        for (let i = 0; i < reels[k].n; i += step) if (!queue.some((q) => q[0] === k && q[1] === i)) queue.push([k, i]);
    const next = async () => {
      const q = queue.shift();
      if (!q) { if (reels.a.z.filter(Boolean).length + reels.b.z.filter(Boolean).length === reels.a.n + reels.b.n) canvas.dataset.ready = 'yes'; return; }
      try {
        const r = await fetch(`assets/${q[0]}${small ? 'm' : ''}/${String(q[1] + 1).padStart(3, '0')}.webp`);
        if (!r.ok) throw new Error(r.status);
        reels[q[0]].z[q[1]] = await r.blob(); keepNear(); next();
      } catch (e) { q[2] = (q[2] || 0) + 1; if (q[2] < 4) queue.push(q); setTimeout(next, 400 * q[2]); } // weak signal: try again later
    };
    for (let i = 0; i < 6; i++) next();
  }
  // Files stay packed (z). Only frames near the playhead are unpacked (f), plus every 12th as a
  // stand-in for fast scrolling, so the page needs a fraction of the memory.
  let unpacking = 0;
  function keepNear() {
    for (const k of ['a', 'b']) {
      const r = reels[k], here = (t - r.from) / (r.to - r.from) * (r.n - 1);
      for (let i = 0; i < r.n; i++) if (r.f[i] && i % 12 && Math.abs(i - here) > 11) { r.f[i].close(); r.f[i] = null; }
      const want = [];
      for (let i = 0; i < r.n; i++) if (r.z[i] && !r.f[i] && !r.z[i].busy && (i % 12 === 0 || Math.abs(i - here) <= 8)) want.push(i);
      want.sort((x, y) => Math.abs(x - here) - Math.abs(y - here));
      for (const i of want) {
        if (unpacking >= 4) return;
        const z = r.z[i]; z.busy = true; unpacking++;
        createImageBitmap(z).then((m) => { r.f[i] = m; dirty = true; }, () => {}).finally(() => { z.busy = false; unpacking--; keepNear(); });
      }
    }
  }
  const nearest = (r, i) => {
    const k = Math.round(i / (r.n - 1) * 11), far = r.start ? Math.abs(k / 11 * (r.n - 1) - i) : Infinity;
    for (let d = 0; d < r.n && d <= far + 1; d++) { if (r.f[i - d]) return r.f[i - d]; if (r.f[i + d]) return r.f[i + d]; }
    return r.start ? r.start[k] : null;
  };

  /* ---------- camera ----------
     Each key: [t, imgX, imgY, screenX, screenY, size]. The point (imgX, imgY) of
     the picture sits at (screenX, screenY); size is picture height in screens. */
  const cams = {
    can: {
      wide: [[0, .51, .09, .7, .15, 1.12], [.9, .51, .12, .66, .15, 1.25], [2.35, .545, .3, .6, .5, 3.1]],
      tall: [[0, .51, .09, .5, .43, .7], [.9, .51, .12, .5, .36, .85], [2.35, .5, .3, .5, .42, 2]],
    },
    lid: {
      wide: [[2.1, .54, .54, .6, .5, 3.4], [3.3, .6, .4, .7, .45, 1.3], [4.1, .63, .34, .7, .47, 1.4], [5.05, .64, .335, .6, .5, 6]],
      tall: [[2.1, .5, .54, .5, .42, 2.2], [3.3, .6, .4, .52, .38, .92], [4.1, .63, .34, .52, .36, .98], [5.05, .64, .335, .5, .42, 5]],
    },
    a: {
      wide: [[4.7, .49, .5, .6, .5, 1.5], [5.6, .49, .5, .68, .5, 1.12], [8.6, .47, .42, .68, .5, 1.24]],
      tall: [[4.7, .49, .5, .5, .4, 1.3], [5.6, .49, .5, .5, .38, .84], [8.6, .47, .45, .5, .38, .9]],
    },
    b: {
      wide: [[8.3, .48, .5, .68, .5, 1.12], [10.2, .48, .5, .68, .5, 1.04], [11.3, .46, .72, .5, .5, 5], [13.2, .46, .76, .5, .5, 6.4]],
      tall: [[8.3, .48, .5, .5, .37, .8], [10.2, .48, .5, .5, .36, .7], [11.3, .46, .72, .5, .5, 4], [13.2, .46, .76, .5, .5, 5]],
    },
    ice: {
      wide: [[12.9, .49, .5, .68, .54, 1.2], [13.8, .49, .5, .68, .54, .88]],
      tall: [[12.9, .49, .5, .5, .4, .56], [13.8, .49, .5, .5, .34, .38]],
    },
  };
  function camera(name) {
    const k = cams[name][tall ? 'tall' : 'wide'];
    let i = 0; while (i < k.length - 2 && t > k[i + 1][0]) i++;
    const p = ease(span(t, k[i][0], k[i + 1][0])), a = k[i], b = k[i + 1];
    return { x: mix(a[1], b[1], p), y: mix(a[2], b[2], p), sx: mix(a[3], b[3], p), sy: mix(a[4], b[4], p), s: a[5] * Math.pow(b[5] / a[5], p) };
  }
  // srcAspect: aspect of the whole picture. crop: share of its width that the file holds (phone files are cropped).
  function draw(im, cam, alpha, srcAspect, crop, feather, over, overAlpha) {
    if (!im || !(im.naturalWidth || im.width) || alpha <= 0) return;
    const h = cam.s * H, w = h * srcAspect;
    const x = cam.sx * W - cam.x * w + pointer.sx * 10, y = cam.sy * H - cam.y * h + pointer.sy * 7;
    const cx = x + w * (1 - crop) / 2, cw = w * crop;
    g.globalAlpha = alpha;
    g.drawImage(im, cx, y, cw, h);
    if (over) { g.globalAlpha = alpha * overAlpha; g.drawImage(over, cx, y, cw, h); g.globalAlpha = alpha; }
    if (feather) { // melt the picture edges into the dark, so no frame line ever shows
      const fx = cw * .1, fy = h * .13;
      const edge = (x0, y0, x1, y1, rx, ry, rw, rh) => {
        const l = g.createLinearGradient(x0, y0, x1, y1);
        l.addColorStop(0, `rgba(${BG},1)`); l.addColorStop(1, `rgba(${BG},0)`);
        g.fillStyle = l; g.fillRect(rx, ry, rw, rh);
      };
      if (cx > -fx) edge(cx, 0, cx + fx, 0, cx - 2, y - 2, fx + 2, h + 4);
      if (cx + cw < W + fx) edge(cx + cw, 0, cx + cw - fx, 0, cx + cw - fx, y - 2, fx + 2, h + 4);
      if (y > -fy) edge(0, y, 0, y + fy, cx - 2, y - 2, cw + 4, fy + 2);
      if (y + h < H + fy) edge(0, y + h, 0, y + h - fy, cx - 2, y + h - fy, cw + 4, fy + 2);
    }
    g.globalAlpha = 1;
  }
  function reel(k, pos, alpha) {
    const r = reels[k], f = clamp(pos) * (r.n - 1), i = Math.floor(f), crop = small ? (k === 'a' ? 760 : 860) / 1280 : 1;
    const cam = camera(k), one = nearest(r, i);
    const two = one === r.f[i] && !reduced ? r.f[i + 1] : null; // blend neighbours for a smoother pour
    draw(one, cam, alpha, 16 / 9, crop, true, two, f - i);
  }

  /* ---------- spray and bubbles ---------- */
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const spray = Array.from({ length: 760 }, () => {
    const a = -Math.PI / 2 + (rnd() - .5) * 2.5, v = .35 + rnd() * 1.5;
    return { vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: Math.pow(rnd(), 3) * 15 + 1.4, d: rnd() * .3, z: rnd() };
  });
  const bubbles = Array.from({ length: 190 }, () => ({ x: rnd(), y: rnd(), r: Math.pow(rnd(), 2.6) * 20 + 1.5, v: .05 + rnd() * .16, w: rnd() * 6.3, ox: 0 }));
  const bead = (() => { // one shaded droplet, reused for all of them
    const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
    let l = x.createRadialGradient(32, 32, 14, 32, 32, 31);
    l.addColorStop(0, 'rgba(255,214,170,.10)'); l.addColorStop(.75, 'rgba(255,205,150,.26)'); l.addColorStop(.94, 'rgba(255,236,214,.85)'); l.addColorStop(1, 'rgba(255,236,214,0)');
    x.fillStyle = l; x.fillRect(0, 0, 64, 64);
    l = x.createRadialGradient(22, 20, 0, 22, 20, 9); l.addColorStop(0, 'rgba(255,255,255,.95)'); l.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = l; x.fillRect(0, 0, 64, 64); return c;
  })();
  function drawSpray(p) {
    const c = camera('lid'), ox = c.sx * W, oy = c.sy * H, R = Math.min(W, H * 1.2);
    const m = ease(span(p, 0, .16)) * (1 - ease(span(p, .2, .8))), reach = R * (.25 + p * 1.1); // the cold mist
    if (m > 0) {
      const l = g.createRadialGradient(ox, oy - reach * .25, 0, ox, oy - reach * .25, reach);
      l.addColorStop(0, `rgba(255,240,228,${.8 * m})`); l.addColorStop(.4, `rgba(236,206,186,${.34 * m})`); l.addColorStop(1, 'rgba(236,206,186,0)');
      g.fillStyle = l; g.fillRect(0, 0, W, H);
    }
    for (const s of spray) {
      const q = (p - s.d) / (1 - s.d); if (q <= 0) continue;
      const d = 1 - Math.pow(1 - q, 2.4), x = ox + s.vx * d * R, y = oy + s.vy * d * R + q * q * R * .55;
      const r = s.r * (1 + q * 2.2 * s.z) * (R / 900);
      g.globalAlpha = clamp(q * 12) * clamp((1 - q) * 3);
      g.drawImage(bead, x - r, y - r, r * 2, r * 2);
    }
    g.globalAlpha = 1;
  }
  function drawBubbles(alpha, dt) {
    for (const b of bubbles) {
      if (!reduced) {
        b.y -= b.v * dt; b.w += dt * 2;
        if (b.y < -.05) { b.y = 1.05; b.ox = 0; }
      }
      let x = b.x * W + Math.sin(b.w) * b.r * .5, y = b.y * H;
      const dx = x + b.ox - pointer.x, dy = y - pointer.y, d = Math.hypot(dx, dy);
      const push = d < 170 ? (170 - d) * .7 * Math.sign(dx || 1) : 0;
      b.ox += (push - b.ox) * Math.min(1, dt * 5); x += b.ox;
      const r = b.r * (W < 700 ? .75 : 1);
      g.globalAlpha = alpha * .9; g.drawImage(bead, x - r, y - r, r * 2, r * 2);
    }
    g.globalAlpha = 1;
  }

  /* ---------- one frame ---------- */
  const copies = [...document.querySelectorAll('.copy')].map((el) => ({ el, a: +el.dataset.in, b: +el.dataset.out, word: el.classList.contains('word'), behind: 'behind' in el.dataset }));
  const shade = document.querySelector('.shade');
  const show = (a, b, f) => ease(span(t, a, a + f)) * (1 - ease(span(t, b - f, b)));

  function render(dt) {
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    const black = (a) => { if (a > 0) { g.fillStyle = `rgba(${BG},${a})`; g.fillRect(0, 0, W, H); } };

    if (t < 2.4) draw(pics.can, camera('can'), 1, 1.5, 1, false);
    if (t >= 2.05 && t < 5.1) { // droplets dissolve into droplets: the hidden cut
      const k = ease(span(t, 2.05, 2.4)); black(k); draw(pics.lid, camera('lid'), k, 1.5, 1, k === 1);
    }
    if (t >= 4.55 && t < 8.7) { const k = ease(span(t, 4.55, 5.05)); black(k); reel('a', span(t, 4.8, 8.6), k); }
    if (t > 4.15 && t < 5.5 && !reduced) drawSpray(span(t, 4.15, 5.5));
    if (t >= 8.3 && t < 13.4) { const k = ease(span(t, 8.3, 8.7)); black(k); reel('b', span(t, 8.3, 12.6), k); }
    const dive = ease(span(t, 10.5, 11.3)) * (1 - ease(span(t, 12.95, 13.3)));
    if (dive > 0) {
      const l = g.createRadialGradient(W / 2, H * .35, 0, W / 2, H / 2, Math.hypot(W, H) * .6);
      l.addColorStop(0, `rgba(112,34,4,${.62 * dive})`); l.addColorStop(1, `rgba(22,5,2,${.92 * dive})`);
      g.fillStyle = l; g.fillRect(0, 0, W, H);
    }
    if (t >= 12.9) { black(ease(span(t, 12.9, 13.15))); draw(pics.ice, camera('ice'), ease(span(t, 13.15, 13.5)), 4 / 3, 1, true); }
    if (dive > 0) drawBubbles(dive, dt);

    let s = 0;
    for (const c of copies) {
      const o = c.a < 0 ? 1 - ease(span(t, c.b - .5, c.b)) : show(c.a, c.b, c.word ? .16 : .25);
      c.el.style.opacity = o.toFixed(3);
      c.el.style.visibility = o > .02 ? 'visible' : 'hidden';
      if (!reduced) {
        const p = span(t, c.a, Math.min(c.b, END)) - .5;
        c.el.style.transform = c.word ? `scale(${(1 + p * .16).toFixed(4)})` : c.a < 0 ? `translateX(${(-t * 5).toFixed(2)}vw)` : `translateY(${(-p * 3).toFixed(2)}vh)`;
      }
      if (!c.word && !c.behind) s = Math.max(s, o);
    }
    shade.style.setProperty('--shade', s.toFixed(3));
  }

  /* ---------- sound: only after the visitor asks ---------- */
  let audio, buffers = {}, on = false, pour;
  const button = document.querySelector('.sound');
  async function sound(want) {
    on = want;
    button.setAttribute('aria-pressed', on); button.textContent = on ? 'Sound on' : 'Sound off';
    if (!on) { if (pour) pour.gain.setTargetAtTime(0, audio.currentTime, .08); return; }
    if (!audio) {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      audio = new AC();
      // Fizz is made here: soft noise plus thousands of tiny random pops.
      const n = audio.sampleRate * 4, buf = audio.createBuffer(1, n, audio.sampleRate), d = buf.getChannelData(0);
      let pop = 0;
      for (let i = 0; i < n; i++) { if (Math.random() < .0011) pop = .3 + Math.random() * .7; pop *= .93; d[i] = (Math.random() * 2 - 1) * (.1 + pop * .8); }
      const src = audio.createBufferSource(); src.buffer = buf; src.loop = true;
      const f = audio.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 2400;
      pour = audio.createGain(); pour.gain.value = 0; src.connect(f).connect(pour).connect(audio.destination); src.start();
      audio.resume();
      await Promise.all(['can-open', 'ice'].map(async (k) => {
        try { buffers[k] = await audio.decodeAudioData(await (await fetch(`assets/${k}.mp3`)).arrayBuffer()); } catch (e) { /* silent is fine */ }
      }));
    } else audio.resume();
  }
  function play(k, vol = .8) {
    if (!on || !buffers[k]) return;
    const s = audio.createBufferSource(), v = audio.createGain(); s.buffer = buffers[k]; v.gain.value = vol;
    s.connect(v).connect(audio.destination); s.start();
  }
  function soundFor(prev, speed) {
    if (!on || !pour) return;
    if (prev < 4.2 && t >= 4.2) play('can-open');
    if (prev < 5.3 && t >= 5.3) play('ice', .6);
    const pouring = t > 4.9 && t < 8.9 ? .05 + clamp(speed * .5) * .2 : t >= 8.9 && t < 13.2 ? .05 : 0;
    pour.gain.setTargetAtTime(pouring, audio.currentTime, .15);
  }
  button.addEventListener('click', () => sound(!on));

  /* ---------- opening the can ---------- */
  let ride = 0;
  const stopRide = () => { ride = 0; };
  ['wheel', 'touchstart', 'keydown', 'pointerdown'].forEach((e) => addEventListener(e, stopRide, { passive: true }));
  document.getElementById('crack').addEventListener('click', async () => {
    await sound(true);
    if (reduced) { scrollTo(0, 5.7 * H1()); return; }
    const from = scrollY, to = 5.75 * H1(), t0 = performance.now(), id = ride = t0;
    const go = (now) => {
      if (ride !== id) return;
      const p = clamp((now - t0) / 2600); scrollTo(0, mix(from, to, 1 - Math.pow(1 - p, 2.2)));
      if (p < 1) requestAnimationFrame(go);
    };
    requestAnimationFrame(go);
  });
  document.getElementById('again').addEventListener('click', () => { scrollTo(0, 0); if (!reduced) t = 0; dirty = true; });

  /* ---------- scroll, size, loop ---------- */
  const track = document.querySelector('.track');
  const H1 = () => (track.offsetHeight - innerHeight) / END; // pixels per screen of story
  const rests = [0, 1.95, 3.6, 5.9, 7.7, 9.6, 11.3, 11.97, 12.6, 13.8];
  const starts = [0, 1.2, 2.9, 4.6, 6.8, 8.7, 10.6, 11.65, 12.3, 13.1];
  function target() {
    const v = clamp(scrollY / H1(), 0, END); if (!reduced) return v;
    let i = 0; while (i < starts.length - 1 && v >= starts[i + 1]) i++; return rests[i];
  }
  function size() {
    const r = canvas.getBoundingClientRect(); W = r.width; H = r.height; tall = W / H <= 1;
    dpr = Math.min(devicePixelRatio || 1, 2); canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); dirty = true;
  }
  addEventListener('resize', size);
  addEventListener('pointermove', (e) => {
    pointer.x = e.clientX; pointer.y = e.clientY;
    if (e.pointerType === 'mouse') { pointer.nx = -(e.clientX / W - .5) * 2; pointer.ny = -(e.clientY / H - .5) * 2; }
  }, { passive: true });
  addEventListener('scroll', loadRest, { once: true, passive: true });
  pics.can.addEventListener('load', loadRest); addEventListener('load', loadRest);

  function loop(now) {
    const dt = Math.min(.05, (now - last) / 1000); last = now;
    const goal = target(), prev = t;
    t = reduced || Math.abs(goal - t) < .0004 ? goal : t + (goal - t) * (1 - Math.exp(-dt * 9));
    if (!reduced) { const k = 1 - Math.exp(-dt * 5); pointer.sx += (pointer.nx - pointer.sx) * k; pointer.sy += (pointer.ny - pointer.sy) * k; }
    const drifting = Math.abs(pointer.nx - pointer.sx) + Math.abs(pointer.ny - pointer.sy) > .004;
    if (t !== prev || dirty || (drifting && !reduced) || (t > 10.5 && t < 13.4 && !reduced)) { dirty = false; render(dt); }
    if (t !== prev) keepNear();
    soundFor(prev, dt ? Math.abs(t - prev) / dt : 0);
    canvas.dataset.t = t.toFixed(3);
    requestAnimationFrame(loop);
  }
  size(); requestAnimationFrame(loop);
})();
