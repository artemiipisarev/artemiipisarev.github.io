(() => {
  const SITE = window.SITE || {};
  const $ = (s, r = document) => r.querySelector(s);

  /* Photo names in content.js are files inside the "images" folder */
  const src = (f) =>
    /^(https?:)?\/\//.test(f) ? f : 'images/' + String(f).split('/').map(encodeURIComponent).join('/');
  const hue = (i) => (i * 47 + 28) % 360;

  /* ---------- Cover: name intro (letters fade in, then it disappears) ---------- */
  const hero = $('.hero');
  const intro = $('.intro', hero);
  const name = intro.textContent.trim();
  intro.textContent = '';
  [...name].forEach((c, n) => {
    const s = document.createElement('span');
    s.className = 'ch';
    s.style.setProperty('--n', n);
    s.setAttribute('aria-hidden', 'true');
    s.textContent = c === ' ' ? ' ' : c;
    intro.appendChild(s);
  });

  // Play the name animation now, and again each time you scroll back up to the top
  const playIntro = () => {
    intro.classList.remove('play');
    void intro.offsetWidth;
    intro.classList.add('play');
  };
  playIntro();
  let away = false;
  window.addEventListener('scroll', () => {
    if (window.scrollY > window.innerHeight * 0.4) away = true;
    else if (away && window.scrollY < 24) { away = false; playIntro(); }
  }, { passive: true });

  /* ---------- Full-screen viewer ---------- */
  const lb = $('.lb');
  const sc = $('.lb-scroller', lb);
  const lbTitle = $('.lb-title', lb);
  let cur = 0, total = 0, ttl = '', suppressZone = false;

  const label = () => {
    lbTitle.textContent = ttl;
    const n = document.createElement('small');
    n.textContent = `${cur + 1} / ${total}`;
    lbTitle.appendChild(n);
  };
  const goTo = (i, smooth = true) => {
    const t = Math.max(0, Math.min(total - 1, i));
    sc.scrollTo({ left: t * sc.clientWidth, behavior: smooth ? 'smooth' : 'auto' });
  };
  const step = (d) => {
    const t = (cur + d + total) % total;
    goTo(t, Math.abs(t - cur) <= 1);
  };
  function openLb(files, index, title) {
    total = files.length;
    ttl = title || '';
    cur = index;
    sc.replaceChildren();
    files.forEach((f, i) => {
      const s = document.createElement('div');
      s.className = 'lb-slide';
      const im = new Image();
      im.alt = '';
      im.draggable = false;
      im.src = src(f);
      im.onerror = () => im.remove();
      s.appendChild(im);
      sc.appendChild(s);
    });
    lb.hidden = false;
    document.body.classList.add('lock');
    sc.style.scrollBehavior = 'auto';
    sc.scrollLeft = index * sc.clientWidth;
    requestAnimationFrame(() => { sc.style.scrollBehavior = ''; });
    label();
    $('.lb-close', lb).focus({ preventScroll: true });
  }
  function closeLb() {
    lb.hidden = true;
    document.body.classList.remove('lock');
    sc.replaceChildren();
  }

  $('.lb-close', lb).addEventListener('click', closeLb);
  sc.addEventListener('scroll', () => {
    const i = Math.round(sc.scrollLeft / Math.max(1, sc.clientWidth));
    if (i !== cur && i >= 0 && i < total) { cur = i; label(); }
  }, { passive: true });
  window.addEventListener('resize', () => { if (!lb.hidden) goTo(cur, false); });
  document.addEventListener('keydown', (e) => {
    if (lb.hidden) return;
    if (e.key === 'Escape') closeLb();
    if (e.key === 'ArrowLeft') step(-1);
    if (e.key === 'ArrowRight') step(1);
  });
  $('.lb-zone-prev', lb).addEventListener('click', () => { if (!suppressZone) step(-1); });
  $('.lb-zone-next', lb).addEventListener('click', () => { if (!suppressZone) step(1); });

  // Mouse: drag the photo sideways (touch screens already swipe natively)
  let md = null;
  lb.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse' || e.button !== 0 || e.target.closest('.lb-close')) return;
    md = { x: e.clientX, left: sc.scrollLeft, idx: cur, moved: false };
  });
  window.addEventListener('pointermove', (e) => {
    if (!md) return;
    const dx = e.clientX - md.x;
    if (!md.moved && Math.abs(dx) > 5) { md.moved = true; lb.classList.add('dragging'); }
    if (md.moved) sc.scrollLeft = md.left - dx;
  });
  window.addEventListener('pointerup', (e) => {
    if (!md) return;
    const m = md;
    md = null;
    if (!m.moved) return;
    const dx = e.clientX - m.x;
    lb.classList.remove('dragging');
    goTo(m.idx + (dx < -60 ? 1 : dx > 60 ? -1 : 0));
    suppressZone = true;
    setTimeout(() => { suppressZone = false; }, 60);
  });

  /* ---------- Carousel: drag with momentum, loops forever, no gaps ---------- */
  function buildCarousel(car, files, title, opts = {}) {
    const track = $('.track', car);
    const N = files.length;
    const loop = N > 1;
    let setW = 0, slideW = 0, x = 0, v = 0, raf = 0, last = 0, wheelT = 0;

    const applyAR = (img) => {
      if (img.naturalWidth && img.naturalHeight) {
        img.parentElement.style.setProperty('--ar', (img.naturalWidth / img.naturalHeight).toFixed(4));
      }
    };

    // Catch photo load/error for the originals and for the loop copies
    track.addEventListener('load', (e) => {
      if (e.target.tagName === 'IMG') {
        applyAR(e.target);
        layout();
        if (opts.onPhoto) opts.onPhoto(e.target, +e.target.parentElement.dataset.i);
      }
    }, true);
    track.addEventListener('error', (e) => {
      if (e.target.tagName === 'IMG') e.target.parentElement.classList.add('missing');
    }, true);

    files.forEach((f, i) => {
      const fig = document.createElement('figure');
      fig.className = 'slide ph';
      fig.dataset.i = i;
      fig.style.setProperty('--h', hue(i));
      const im = new Image();
      im.alt = '';
      im.draggable = false;
      im.decoding = 'async';
      im.src = src(f);
      fig.appendChild(im);
      track.appendChild(fig);
    });
    const originals = [...track.children];

    const render = () => {
      track.style.transform = `translate3d(${-x}px,0,0)`;
      if (opts.onMove && slideW) opts.onMove(x / slideW);
    };
    const wrap = () => { if (loop && setW > 0) x = ((x % setW) + setW) % setW; };

    function layout() {
      if (opts.snap) car.style.setProperty('--cw', car.clientWidth + 'px');   // full-screen slides
      slideW = originals[0].getBoundingClientRect().width;
      setW = originals.reduce((s, el) => s + el.getBoundingClientRect().width, 0);
      if (!loop || !setW) { render(); return; }
      // Enough copies that the screen is always full, however few photos there are
      const need = 1 + Math.ceil(car.clientWidth / setW);
      let have = track.children.length / N;
      while (have < need) {
        originals.forEach((o) => {
          const k = o.cloneNode(true);
          track.appendChild(k);
          const im = $('img', k);
          if (im && im.complete) applyAR(im);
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
    const snapNow = (bias = 0) => tweenTo(Math.round((x + bias) / slideW) * slideW);

    // Drag (mouse, finger or pen); vertical swipes still scroll the page
    let id = null, sx = 0, sy = 0, lx = 0, intent = null, moved = false, samples = [];
    car.addEventListener('pointerdown', (e) => {
      if (!loop || (e.pointerType === 'mouse' && e.button !== 0)) return;
      stop();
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
      car.classList.remove('grabbing');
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
      if (!loop) return;
      const dx = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : (e.shiftKey ? e.deltaY : 0);
      if (!dx) return;
      e.preventDefault();
      stop();
      x += dx;
      wrap();
      render();
      if (opts.snap) { clearTimeout(wheelT); wheelT = setTimeout(() => snapNow(dx * 20), 140); }
    }, { passive: false });

    // Keyboard
    car.addEventListener('keydown', (e) => {
      if (!loop) return;
      const dir = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
      if (!dir) return;
      e.preventDefault();
      if (opts.snap) tweenTo((Math.round(x / slideW) + dir) * slideW);
      else { v += dir * 1.4; glide(); }
    });

    // Tap a photo to open it full screen (ignored right after a drag)
    car.addEventListener('click', (e) => {
      if (moved) { moved = false; return; }
      const s = e.target.closest('.slide');
      if (s) openLb(files, +s.dataset.i, title);
    });

    window.addEventListener('resize', layout);
    layout();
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
  if (cover.length) {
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
      snap: true,
      onMove: setInk,
      onPhoto: (img, i) => {
        if (colours[i]) return;
        const c = inkFromImage(img);
        if (c) { colours[i] = c; setInk(lastP); }
      },
    });
  } else {
    hero.classList.add('empty');
    $('#cover').remove();
  }

  /* ---------- Rows ---------- */
  const rowsBox = $('#rows');
  (SITE.rows || []).forEach((r, ri) => {
    const files = (r.photos || []).filter(Boolean);
    if (!files.length) return;
    const sec = document.createElement('section');
    sec.className = `row size-${['s', 'm', 'l', 'xl'].includes(r.size) ? r.size : 'l'}`;
    sec.setAttribute('aria-label', `Photos ${ri + 1}`);
    const car = document.createElement('div');
    car.className = 'carousel';
    car.tabIndex = 0;
    car.innerHTML = '<div class="track"></div>';
    sec.appendChild(car);
    rowsBox.appendChild(sec);
    buildCarousel(car, files, r.title || '');
  });

  /* ---------- Collections ---------- */
  const albumsSec = $('.albums');
  const grid = $('.albums-grid', albumsSec);
  const cols = (SITE.collections || []).filter((c) => c && (c.photos || []).some(Boolean));
  if (!cols.length) albumsSec.hidden = true;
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
    const im = new Image();
    im.alt = '';
    im.src = src(files[0]);
    im.onload = () => {
      if (im.naturalWidth) cv.style.setProperty('--ar', (im.naturalWidth / im.naturalHeight).toFixed(4));
    };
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
  const mail = $('.big-link', contact);
  const linkBox = $('.contact-links', contact);
  if (C.email) {
    mail.href = `mailto:${C.email}`;
    mail.textContent = C.email;
  } else {
    mail.remove();
  }
  (C.links || []).forEach((l) => {
    if (!l || !l.url) return;
    const a = document.createElement('a');
    a.href = l.url;
    a.textContent = l.label || l.url;
    a.target = '_blank';
    a.rel = 'noopener';
    linkBox.appendChild(a);
  });
  if (!C.email && !linkBox.children.length) contact.hidden = true;

  /* ---------- Top bar: highlight the section you are in ---------- */
  const navLinks = [...document.querySelectorAll('.topbar a')];
  const navTargets = navLinks.map((a) => $(a.getAttribute('href')));
  navLinks.forEach((a, i) => { if (!navTargets[i] || navTargets[i].hidden) a.hidden = true; });
  const bar = $('.topbar');
  const markNav = () => {
    // The header slides in once you have scrolled down past most of the cover
    // (sooner if the page is short, so it always appears)
    const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
    bar.classList.toggle('show', window.scrollY > Math.max(60, Math.min(window.innerHeight * 0.5, maxScroll * 0.5)));
    const y = window.scrollY + window.innerHeight * 0.4;
    let k = 0;
    navTargets.forEach((t, i) => { if (t && !t.hidden && t.offsetTop <= y) k = i; });
    if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) {
      for (let i = navTargets.length - 1; i >= 0; i--) {
        if (navTargets[i] && !navTargets[i].hidden) { k = i; break; }
      }
    }
    navLinks.forEach((a, i) => a.classList.toggle('on', i === k));
  };
  window.addEventListener('scroll', markNav, { passive: true });
  window.addEventListener('resize', markNav);
  markNav();
})();
