(() => {
  let SITE = window.SITE || {};
  const $ = (s, r = document) => r.querySelector(s);

  /* Owner preview: the photo builder opens the site with your unpublished changes */
  let previewUrls = {};
  const previewOn = /[?&]preview=1/.test(location.search);
  if (previewOn) {
    try {
      const p = JSON.parse(localStorage.getItem('sitePreview') || 'null');
      if (p && p.site) { SITE = p.site; previewUrls = p.urls || {}; }
      const tag = document.createElement('div');
      tag.className = 'owner-pill';
      tag.textContent = 'Preview - not published';
      tag.style.pointerEvents = 'none';
      document.body.append(tag);
    } catch (_) {}
  }

  /* Videos (mp4) play silently on a loop, only while they are on screen */
  const isVideo = (f) => /\.(mp4|m4v|webm)$/i.test(String(f));
  const vio = 'IntersectionObserver' in window
    ? new IntersectionObserver((es) => es.forEach((e) => {
        if (e.isIntersecting) e.target.play().catch(() => {}); else e.target.pause();
      }), { threshold: 0.05 })
    : null;
  function mediaEl(f) {
    if (!isVideo(f)) {
      const im = new Image();
      im.alt = '';
      im.draggable = false;
      im.decoding = 'async';
      im.src = src(f);
      return im;
    }
    const v = document.createElement('video');
    v.muted = true; v.defaultMuted = true; v.loop = true; v.autoplay = true; v.playsInline = true;
    v.setAttribute('muted', ''); v.setAttribute('playsinline', '');
    v.disablePictureInPicture = true;
    v.preload = 'auto';
    v.draggable = false;
    v.src = src(f);
    if (vio) vio.observe(v);
    return v;
  }

  /* Photo names in content.js are files inside the "images" folder */
  const src = (f) =>
    previewUrls[f] ? previewUrls[f] :
    /^(https?:)?\/\//.test(f) ? f : 'images/' + String(f).split('/').map(encodeURIComponent).join('/');
  const hue = (i) => (i * 47 + 28) % 360;

  /* ---------- Cover: name intro (letters fade in, then it disappears) ---------- */
  const hero = $('.hero');

  /* ---------- Full-screen viewer: the same smooth carousel engine, and it loops ---------- */
  const lb = $('.lb');
  const lbTitle = lb && $('.lb-title', lb);
  let lbApi = null, lbCar = null, lbIdx = 0, lbTotal = 0, lbTtl = '';

  const label = () => {
    lbTitle.textContent = lbTtl;
    const n = document.createElement('small');
    n.textContent = `${lbIdx + 1} / ${lbTotal}`;
    lbTitle.appendChild(n);
  };
  function closeLb(keepOpen) {
    if (lbApi) { lbApi.destroy(); lbApi = null; }
    if (lbCar) { lbCar.remove(); lbCar = null; }
    if (keepOpen === true) return;
    lb.hidden = true;
    document.body.classList.remove('lock');
  }
  function openLb(files, index, title) {
    closeLb(true);
    lbTotal = files.length;
    lbTtl = title || '';
    lbIdx = index;
    lbCar = document.createElement('div');
    lbCar.className = 'carousel lb-car';
    lbCar.tabIndex = 0;
    lbCar.setAttribute('aria-label', lbTtl || 'Photos');
    lbCar.innerHTML = '<div class="track"></div>';
    lb.prepend(lbCar);
    lb.hidden = false;                          // must be visible so the photos can be measured
    document.body.classList.add('lock');
    lbApi = buildCarousel(lbCar, files, '', {
      loop: true,
      start: index,            // free flowing like the cover (no snapping), and it loops
      onMove: (p) => {
        const i = ((Math.round(p) % lbTotal) + lbTotal) % lbTotal;
        if (i !== lbIdx) { lbIdx = i; label(); }
      },
      onTap: (e) => {                           // click the left or right side to go back or forward
        const r = lbCar.getBoundingClientRect(), f = (e.clientX - r.left) / r.width;
        if (f < 0.28) lbApi.step(-1); else if (f > 0.72) lbApi.step(1);
      },
    });
    label();
    lbCar.focus({ preventScroll: true });
  }
  if (lb) $('.lb-close', lb).addEventListener('click', () => closeLb());
  document.addEventListener('keydown', (e) => {
    if (lb && !lb.hidden && e.key === 'Escape') closeLb();
  });

  /* ---------- Carousel: drag with momentum, loops forever, no gaps ---------- */
  function buildCarousel(car, files, title, opts = {}) {
    const track = $('.track', car);
    const N = files.length;
    const loop = !!opts.loop && N > 1;      // only looped carousels wrap around
    const stacked = () => !!opts.stack && window.matchMedia('(max-width: 700px)').matches;   // phones: photos go downwards
    let maxX = 0;                           // furthest a non-looping carousel can go
    let setW = 0, slideW = 0, offs = [], wids = [], x = 0, v = 0, raf = 0, last = 0, wheelT = 0;
    const auto = !!opts.auto && loop;       // slow self-scroll: stops when touched, comes back after a minute
    const REST = 60000;
    let pausedUntil = performance.now() + 1200, resumeAt = 0, autoRaf = 0, autoLast = 0, inView = false;
    const poke = () => { pausedUntil = performance.now() + REST; };

    const applyAR = (img) => {
      const w = img.naturalWidth || img.videoWidth, hgt = img.naturalHeight || img.videoHeight;
      if (w && hgt) img.parentElement.style.setProperty('--ar', (w / hgt).toFixed(4));
    };

    // Catch photo load/error for the originals and for the loop copies
    track.addEventListener('load', (e) => {
      if (e.target.tagName === 'IMG') {
        applyAR(e.target);
        layout();
        if (opts.onPhoto) opts.onPhoto(e.target, +e.target.parentElement.dataset.i);
      }
    }, true);
    track.addEventListener('loadedmetadata', (e) => {   // videos: shape is known now
      if (e.target.tagName === 'VIDEO') { applyAR(e.target); layout(); }
    }, true);
    track.addEventListener('loadeddata', (e) => {       // videos: first frame is ready (used for the name colour)
      if (e.target.tagName === 'VIDEO' && opts.onPhoto) opts.onPhoto(e.target, +e.target.parentElement.dataset.i);
    }, true);
    track.addEventListener('error', (e) => {
      if (e.target.tagName === 'IMG' || e.target.tagName === 'VIDEO') e.target.parentElement.classList.add('missing');
    }, true);

    files.forEach((f, i) => {
      const fig = document.createElement('figure');
      fig.className = 'slide ph';
      fig.dataset.i = i;
      fig.style.setProperty('--h', hue(i));
      fig.appendChild(mediaEl(f));
      track.appendChild(fig);
    });
    const originals = [...track.children];

    const render = () => {
      track.style.transform = `translate3d(${-x}px,0,0)`;
      if (opts.onMove && slideW) opts.onMove(progress());
    };
    // Which photo is at the left edge, as a fraction (photos can have different widths)
    const progress = () => {
      if (!offs.length || !setW) return 0;
      const xm = ((x % setW) + setW) % setW;
      let i = offs.length - 1;
      while (i > 0 && offs[i] > xm) i--;
      return i + (xm - offs[i]) / (wids[i] || 1);
    };
    // Left edges of the photos around a position, used to settle neatly on a photo
    const edges = (xv) => {
      const k = Math.floor(xv / (setW || 1)), out = [];
      for (let d = -1; d <= 2; d++) offs.forEach((o) => out.push(o + (k + d) * setW));
      return out;
    };
    const wrap = () => {
      if (loop && setW > 0) x = ((x % setW) + setW) % setW;
      else if (!loop) {
        const c = Math.max(0, Math.min(maxX, x));
        if (c !== x) { x = c; v = 0; }
      }
    };

    function layout() {
      if (opts.cw) car.style.setProperty('--cw', car.clientWidth + 'px');   // widest a cover photo may be
      wids = originals.map((el) => el.getBoundingClientRect().width);
      offs = wids.map((_, i) => wids.slice(0, i).reduce((a, b) => a + b, 0));
      slideW = wids[0];
      setW = wids.reduce((a, b) => a + b, 0);
      maxX = loop ? setW : Math.max(0, setW - car.clientWidth);   // a looping carousel can always be dragged
      if (opts.start && !userMoved) x = offs[opts.start] || 0;   // photos are still loading: stay on the chosen one
      if (!loop || !setW) { wrap(); render(); return; }
      // Enough copies that the screen is always full, however few photos there are
      const need = stacked() ? 1 : 1 + Math.ceil(car.clientWidth / setW);   // phones stack the cover: no copies
      let have = track.children.length / N;
      while (have < need) {
        originals.forEach((o) => {
          const k = o.cloneNode(true);
          track.appendChild(k);
          const im = $('img, video', k);
          if (im && im.tagName === 'VIDEO' && vio) vio.observe(im);
          if (im && (im.complete || im.readyState > 0)) applyAR(im);
        });
        have++;
      }
      while (have > need) {
        for (let c = 0; c < N; c++) track.lastChild.remove();
        have--;
      }
      wrap();
      render();
    }

    // Momentum glide after you let go
    const tick = (t) => {
      const dt = Math.min(32, t - last);
      last = t;
      x += v * dt;
      v *= Math.exp(-0.0035 * dt);
      wrap();
      render();
      raf = Math.abs(v) > 0.012 ? requestAnimationFrame(tick) : 0;
    };
    const glide = () => {
      if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); }
    };
    const stop = () => { v = 0; if (raf) { cancelAnimationFrame(raf); raf = 0; } };

    // Full-screen carousels settle neatly on a photo after you let go
    const tweenTo = (target, dur = 560) => {
      stop();
      const from = x, t0 = performance.now();
      const stepT = (t) => {
        const k = Math.min(1, (t - t0) / dur);
        x = from + (target - from) * (1 - Math.pow(1 - k, 4));
        wrap();
        render();
        raf = k < 1 ? requestAnimationFrame(stepT) : 0;
      };
      raf = requestAnimationFrame(stepT);
    };
    const nearest = (xv) => edges(xv).reduce((best, e) => (Math.abs(e - xv) < Math.abs(best - xv) ? e : best), Infinity);
    const snapNow = (bias = 0) => tweenTo(nearest(x + bias));
    const stepTo = (dir) => {
      const e = edges(x).sort((a, b) => a - b);
      const t = dir > 0 ? e.find((v) => v > x + 2) : [...e].reverse().find((v) => v < x - 2);
      tweenTo(t === undefined ? x + dir * slideW : t);
    };

    // Drag (mouse, finger or pen); vertical swipes still scroll the page
    let userMoved = false;
    let id = null, sx = 0, sy = 0, lx = 0, intent = null, moved = false, samples = [];
    car.addEventListener('pointerdown', (e) => {
      poke();
      if (stacked() || maxX <= 0 || (e.pointerType === 'mouse' && e.button !== 0)) return;
      stop();
      userMoved = true;
      id = e.pointerId;
      sx = lx = e.clientX;
      sy = e.clientY;
      intent = null;
      moved = false;
      samples = [[performance.now(), e.clientX]];
    });
    car.addEventListener('pointermove', (e) => {
      if (e.pointerId !== id) return;
      if (intent === null) {
        const dx = e.clientX - sx, dy = e.clientY - sy;
        if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
        intent = Math.abs(dx) >= Math.abs(dy) ? 'x' : 'y';
        if (intent === 'x') {
          try { car.setPointerCapture(id); } catch (_) {}
          car.classList.add('grabbing');
          moved = true;
        }
      }
      if (intent !== 'x') return;
      x -= e.clientX - lx;
      lx = e.clientX;
      const now = performance.now();
      samples.push([now, e.clientX]);
      while (samples.length > 2 && now - samples[0][0] > 100) samples.shift();
      wrap();
      render();
    });
    const end = (e) => {
      if (e.pointerId !== id) return;
      id = null;
      poke();
      car.classList.remove('grabbing');
      if (intent === null && e.type === 'pointerup' && opts.onTap) opts.onTap(e);
      if (intent !== 'x') return;
      const now = performance.now();
      const s = samples.filter((a) => now - a[0] < 100);
      if (s.length > 1) {
        const a = s[0], b = s[s.length - 1];
        v = Math.max(-4, Math.min(4, -(b[1] - a[1]) / Math.max(1, b[0] - a[0])));
      }
      if (opts.snap) { const bias = v * 320; v = 0; snapNow(bias); }
      else if (s.length > 1) glide();
    };
    car.addEventListener('pointerup', end);
    car.addEventListener('pointercancel', end);

    // Trackpad / shift+wheel
    car.addEventListener('wheel', (e) => {
      if (stacked() || maxX <= 0) return;
      const dx = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : (e.shiftKey ? e.deltaY : 0);
      if (!dx) return;
      e.preventDefault();
      poke();
      stop();
      userMoved = true;
      x += dx;
      wrap();
      render();
      if (opts.snap) { clearTimeout(wheelT); wheelT = setTimeout(() => snapNow(dx * 20), 140); }
    }, { passive: false });

    // Keyboard
    car.addEventListener('keydown', (e) => {
      if (stacked() || maxX <= 0) return;
      const dir = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
      if (!dir) return;
      e.preventDefault();
      poke();
      userMoved = true;
      if (opts.snap) stepTo(dir);
      else { v += dir * 1.4; glide(); }
    });

    // Slow automatic drift so visitors see it is a carousel. Only while on screen, and never while touched.
    let io = null;
    if (auto) {
      const autoTick = (t) => {
        autoRaf = 0;
        if (!inView) return;
        autoRaf = requestAnimationFrame(autoTick);
        const dt = Math.min(32, t - autoLast);
        autoLast = t;
        if (document.hidden || stacked() || id !== null || raf || t < pausedUntil || !setW) { resumeAt = 0; return; }
        if (!resumeAt) resumeAt = t;
        const k = Math.min(1, (t - resumeAt) / 1500);              // eases in, never jerks into motion
        const pxPerMs = Math.max(25, Math.min(55, setW / 45)) / 1000;   // a full loop in about 45 to 80 seconds
        x += pxPerMs * dt * k * k * (3 - 2 * k);
        wrap();
        render();
      };
      io = new IntersectionObserver(([en]) => {
        inView = en.isIntersecting;
        if (inView && !autoRaf) { autoLast = performance.now(); autoRaf = requestAnimationFrame(autoTick); }
      }, { threshold: 0.2 });
      io.observe(car);
    }

    window.addEventListener('resize', layout);
    layout();
    if (opts.start) { x = offs[opts.start] || 0; wrap(); render(); }
    return {
      step: (d) => { userMoved = true; stepTo(d); },
      destroy() { stop(); if (io) io.disconnect(); cancelAnimationFrame(autoRaf); clearTimeout(wheelT); window.removeEventListener('resize', layout); },
    };
  }

  /* ---------- Cover: the name takes its colour from the photos ---------- */
  // Picks the photo's most vivid colour, then makes it light (on dark photos) or dark (on light photos)
  // so the name always stays readable.
  function inkFromImage(img) {
    try {
      const S = 48;
      const cv = document.createElement('canvas');
      cv.width = cv.height = S;
      const ctx = cv.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(img, 0, 0, S, S);
      const d = ctx.getImageData(0, 0, S, S).data;
      const wt = new Array(12).fill(0), hx = new Array(12).fill(0), hy = new Array(12).fill(0), sv = new Array(12).fill(0);
      let lum = 0, nC = 0, total = 0;
      for (let py = 0; py < S; py++) {
        for (let px = 0; px < S; px++) {
          const i = (py * S + px) * 4;
          const r = d[i] / 255, g = d[i + 1] / 255, b = d[i + 2] / 255;
          const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, dl = mx - mn;
          const s = dl === 0 ? 0 : dl / (1 - Math.abs(2 * l - 1) || 1);
          let hh = 0;
          if (dl) {
            hh = mx === r ? ((g - b) / dl) % 6 : mx === g ? (b - r) / dl + 2 : (r - g) / dl + 4;
            hh = (hh * 60 + 360) % 360;
          }
          if (px > S / 4 && px < (S * 3) / 4 && py > S / 4 && py < (S * 3) / 4) { lum += 0.2126 * r + 0.7152 * g + 0.0722 * b; nC++; }
          const w = s * (1 - Math.abs(2 * l - 1));
          if (w > 0.02) {
            const k = Math.floor(hh / 30) % 12, rad = (hh * Math.PI) / 180;
            wt[k] += w; hx[k] += w * Math.cos(rad); hy[k] += w * Math.sin(rad); sv[k] += w * s;
            total += w;
          }
        }
      }
      let best = 0;
      for (let k = 1; k < 12; k++) if (wt[k] > wt[best]) best = k;
      const colourful = total / (S * S) > 0.04 && wt[best] > 0;
      const hue = colourful ? ((Math.atan2(hy[best], hx[best]) * 180) / Math.PI + 360) % 360 : 0;
      const sat = colourful ? Math.max(0.45, Math.min(0.9, sv[best] / wt[best])) : 0.06;
      const light = lum / Math.max(1, nC) < 0.52 ? 0.84 : 0.14;
      const f = (n) => {
        const k = (n + hue / 30) % 12, a = sat * Math.min(light, 1 - light);
        return Math.round(255 * (light - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))));
      };
      return [f(0), f(8), f(4)];
    } catch (_) {
      return null;                 // the browser blocked reading the photo: keep the default colour
    }
  }

  const cover = (SITE.cover || []).filter(Boolean);
  if (hero && cover.length) {
    // Cover shape: by default photos fill the screen's height and keep their own width.
    const hp = [100, 90, 80, 70, 60].includes(+SITE.coverHeight) ? +SITE.coverHeight : 100;
    hero.classList.add('fit-height');
    hero.style.setProperty('--hh', hp);
    const DEFAULT_INK = [244, 242, 238];
    const colours = [];
    let lastP = 0;
    const setInk = (p) => {
      lastP = p;
      const n = cover.length, f = Math.floor(p), t = p - f;
      const a = colours[((f % n) + n) % n] || DEFAULT_INK;
      const b = colours[(((f + 1) % n) + n) % n] || DEFAULT_INK;
      const m = a.map((c, k) => Math.round(c + (b[k] - c) * t));
      hero.style.setProperty('--ink', `rgb(${m.join(',')})`);
      const Y = 0.2126 * m[0] + 0.7152 * m[1] + 0.0722 * m[2];
      hero.style.setProperty('--halo', Y > 128 ? 'rgba(0,0,0,.5)' : 'rgba(255,255,255,.4)');
    };
    buildCarousel($('#cover'), cover, '', {
      loop: true,              // on a computer the cover loops (you move it yourself, it does not scroll by itself)
      cw: true,
      stack: true,
      onMove: setInk,
      onPhoto: (img, i) => {
        if (colours[i]) return;
        const c = inkFromImage(img);
        if (c) { colours[i] = c; setInk(lastP); }
      },
    });
  } else if (hero) {
    hero.classList.add('empty');
    $('#cover').remove();
  }

  /* ---------- Recents: the photos of the rows, one under the other, never cropped, no looping ---------- */
  const recents = $('#recents');
  if (recents) {
    const all = (SITE.rows || []).flatMap((r) => (r.photos || []).filter(Boolean));
    all.forEach((f, i) => {
      const fig = document.createElement('figure');
      fig.className = 'rphoto ph';
      fig.style.setProperty('--h', hue(i));
      const m = mediaEl(f);
      if (m.tagName === 'IMG') m.loading = 'lazy';
      const setAR = () => {
        const w = m.naturalWidth || m.videoWidth, hh = m.naturalHeight || m.videoHeight;
        if (w && hh) fig.style.setProperty('--ar', (w / hh).toFixed(4));
      };
      m.addEventListener('load', setAR);
      m.addEventListener('loadedmetadata', setAR);
      m.addEventListener('error', () => fig.classList.add('missing'));
      fig.appendChild(m);
      recents.appendChild(fig);
    });
    if (!all.length) {
      const p = document.createElement('p');
      p.className = 'page-empty';
      p.textContent = 'Nothing here yet';
      recents.appendChild(p);
    }
  }

  /* ---------- Collections ---------- */
  const albumsSec = $('.albums');
  const grid = albumsSec && $('.albums-grid', albumsSec);
  const cols = albumsSec ? (SITE.collections || []).filter((c) => c && (c.photos || []).some(Boolean)) : [];
  if (albumsSec && !cols.length) {
    const p = document.createElement('p');
    p.className = 'page-empty';
    p.textContent = 'Nothing here yet';
    albumsSec.appendChild(p);
  }
  cols.forEach((c, ci) => {
    const files = c.photos.filter(Boolean);
    const fig = document.createElement('figure');
    fig.className = 'album';
    fig.tabIndex = 0;
    fig.setAttribute('role', 'button');
    fig.setAttribute('aria-label', c.title || `Collection ${ci + 1}`);

    const cv = document.createElement('div');
    cv.className = 'cover ph';
    cv.style.setProperty('--h', hue(ci));
    const im = mediaEl(files[0]);
    im.onerror = () => im.remove();
    cv.appendChild(im);

    const cap = document.createElement('figcaption');
    const t = document.createElement('span');
    t.textContent = c.title || '';
    const n = document.createElement('small');
    n.textContent = files.length;
    cap.append(t, n);

    fig.append(cv, cap);
    const open = () => openLb(files, 0, c.title || '');
    fig.addEventListener('click', open);
    fig.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); }
    });
    grid.appendChild(fig);
  });

  /* ---------- Contact ---------- */
  const C = SITE.contact || {};
  const contact = $('.contact');
  if (contact) {
  const mail = $('.big-link', contact);
  const linkBox = $('.contact-links', contact);
  // Email line:  Email: name@example.com   (same look as the Instagram line)
  if (C.email) {
    mail.href = `mailto:${C.email}`;
    mail.textContent = C.email;
    mail.classList.add('big-link');
    const line = document.createElement('p');
    line.className = 'contact-line';
    const lbl = document.createElement('span');
    lbl.className = 'lbl';
    lbl.textContent = 'Email:';
    mail.parentNode.insertBefore(line, mail);
    line.append(lbl, mail);
  } else {
    mail.remove();
  }
  (C.links || []).forEach((l) => {
    if (!l || !l.url) return;
    const a = document.createElement('a');
    a.className = 'contact-line';
    a.href = l.url;
    a.target = '_blank';
    a.rel = 'noopener';
    const m = /instagram\.com\/([^/?#]+)/i.exec(l.url);
    const text = document.createElement('span');
    text.className = 'big-link';
    if (m) {
      // Instagram: the logo, then @username (taken from the link)
      const ico = document.createElement('span');
      ico.className = 'ico';
      ico.setAttribute('aria-hidden', 'true');
      a.appendChild(ico);
      a.setAttribute('aria-label', 'Instagram');
      text.textContent = '@' + m[1].replace(/^@/, '');
    } else {
      text.textContent = l.label || l.url;
    }
    a.appendChild(text);
    linkBox.appendChild(a);
  });
  if (!C.email && !linkBox.children.length) {
    const p = document.createElement('p');
    p.className = 'page-empty';
    p.textContent = 'Nothing here yet';
    contact.appendChild(p);
  }
  }

  /* ---------- Credits page ---------- */
  const credits = (SITE.credits || []).filter((c) => c && (c.name || c.role));
  const creditBox = $('.credit-list');
  if (creditBox) {
    if (!credits.length) {
      const p = document.createElement('p');
      p.className = 'page-empty';
      p.textContent = 'Nothing here yet';
      creditBox.appendChild(p);
    }
    credits.forEach((c) => {
      const row = document.createElement('div');
      row.className = 'credit';
      if (c.role) { const r = document.createElement('small'); r.textContent = c.role; row.appendChild(r); }
      const n = c.url ? document.createElement('a') : document.createElement('span');
      n.textContent = c.name || c.url || '';
      if (c.url) { n.href = c.url; n.target = '_blank'; n.rel = 'noopener'; }
      row.appendChild(n);
      creditBox.appendChild(row);
    });
  }

  /* ---------- Menu: a button top right; a black panel slides in from the right ---------- */
  const hasRecents = (SITE.rows || []).some((r) => r && (r.photos || []).some(Boolean));
  const hasMemories = (SITE.collections || []).some((c) => c && (c.photos || []).some(Boolean));
  const hasContact = !!C.email || (C.links || []).some((l) => l && l.url);
  const hasCredits = credits.length > 0;
  const here = document.body.dataset.page || 'home';
  const qs = previewOn ? '?preview=1' : '';
  const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };

  const btn = mk('button', 'menu-btn', 'Menu');
  btn.type = 'button';
  btn.setAttribute('aria-expanded', 'false');
  btn.setAttribute('aria-controls', 'menu');
  const shade = mk('div', 'menu-shade');
  const panel = mk('nav', 'menu');
  panel.id = 'menu';
  panel.setAttribute('aria-label', 'Main');
  panel.inert = true;
  const ul = mk('ul');
  [['home', 'Home', 'index.html', true], ['recents', 'Recents', 'recents.html', hasRecents],
   ['memories', 'Memories', 'memories.html', hasMemories], ['contact', 'Contact', 'contact.html', hasContact]]
    .filter((p) => p[3]).forEach(([key, name, href]) => {
      const li = mk('li'), a = mk('a', '', name);
      a.href = href + qs;
      if (key === here) a.setAttribute('aria-current', 'page');
      li.appendChild(a);
      ul.appendChild(li);
    });
  const foot = mk('div', 'menu-foot');
  foot.appendChild(mk('span', '', `\u00A9 ${new Date().getFullYear()} Artemii Pisarev`));
  if (hasCredits) { const cl = mk('a', '', 'Credits'); cl.href = 'credits.html' + qs; foot.appendChild(cl); }
  panel.append(ul, foot);
  document.body.append(shade, panel, btn);

  const setMenu = (open) => {
    document.body.classList.toggle('menu-open', open);
    btn.textContent = open ? 'Close' : 'Menu';
    btn.setAttribute('aria-expanded', String(open));
    panel.inert = !open;
    if (open) { const f = $('a', panel); if (f) f.focus({ preventScroll: true }); } else btn.focus({ preventScroll: true });
  };
  btn.addEventListener('click', () => setMenu(!document.body.classList.contains('menu-open')));
  shade.addEventListener('click', () => setMenu(false));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && document.body.classList.contains('menu-open')) setMenu(false);
  });
  panel.addEventListener('click', (e) => {            // the link to the page you are already on just closes the menu
    const a = e.target.closest('a');
    if (a && a.getAttribute('aria-current') === 'page') { e.preventDefault(); setMenu(false); window.scrollTo(0, 0); }
  });

  /* ---------- Loading screen: black + the name; once the first cover photo is ready it fades to reveal the cover ---------- */
  if (!$('.loader')) return;
  const firstMedia = $('#cover .slide img, #cover .slide video');
  const mediaReady = new Promise((res) => {
    if (!firstMedia) return res();
    if ((firstMedia.complete && firstMedia.naturalWidth) || firstMedia.readyState >= 2) return res();
    ['load', 'loadeddata', 'error'].forEach((ev) => firstMedia.addEventListener(ev, res, { once: true }));
    setTimeout(res, 5000);                      // never keep the visitor waiting longer than this
  });
  if (document.documentElement.classList.contains('skip-intro')) return;   // moving between pages: no loading screen
  // Start the name in the middle of the loading screen (bigger); it glides to its real place (top left) on reveal
  const nm = $('.intro');
  if (nm) {
    const place = () => {
      nm.style.setProperty('--dx', '0px'); nm.style.setProperty('--dy', '0px'); nm.style.setProperty('--sc', '1');
      const r = nm.getBoundingClientRect();
      const fs = parseFloat(getComputedStyle(nm).fontSize) || 11.5;
      const sc = Math.min(Math.max(innerWidth * 0.015, 12.8), 19.2) / fs;
      nm.style.setProperty('--sc', sc.toFixed(3));
      nm.style.setProperty('--dx', (innerWidth / 2 - (r.width * sc) / 2 - r.left).toFixed(1) + 'px');
      nm.style.setProperty('--dy', (innerHeight / 2 - (r.top + r.height / 2)).toFixed(1) + 'px');
    };
    place();
    addEventListener('resize', () => { if (!document.body.classList.contains('revealed')) place(); });
  }
  Promise.all([mediaReady, new Promise((r) => setTimeout(r, 1500))]).then(() => {
    document.body.classList.add('revealed');
    const ld = $('.loader');
    if (ld) setTimeout(() => ld.classList.add('gone'), 1300);
  });
})();
