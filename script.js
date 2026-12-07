(() => {
  document.documentElement.classList.add('js');

  const slides = [...document.querySelectorAll('.slide')];

  /* ---------- Auto-load photos from /images ----------
     Put a file called images/a1.jpg (or .png / .webp) in the repo and it
     replaces the gradient on the first slide of row one. No HTML edits needed. */
  const exts = ['jpg', 'png', 'webp'];
  document.querySelectorAll('[data-img]').forEach((slide) => {
    const base = slide.dataset.img;
    if (!base) return;
    let n = 0;
    const tryNext = () => {
      if (n >= exts.length) return;
      const url = `${base}.${exts[n++]}`;
      const img = new Image();
      img.onload = () => {
        slide.style.backgroundImage = `url("${url}")`;
        slide.dataset.full = url;
      };
      img.onerror = tryNext;
      img.src = url;
    };
    tryNext();
  });

  /* ---------- Fade slides in as they enter view ---------- */
  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (e.isIntersecting) {
        e.target.classList.add('in');
        io.unobserve(e.target);
      }
    });
  }, { threshold: 0.12 });
  slides.forEach((s) => io.observe(s));

  /* ---------- Cover: name intro (letters fade in, then it disappears) ---------- */
  const hero = document.querySelector('.hero');
  const intro = hero.querySelector('.intro');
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

  /* ---------- Cover: slideshow ---------- */
  const hs = [...hero.querySelectorAll('.hslide')];
  const dotsBox = hero.querySelector('.dots');
  const DUR = 5500;
  const auto = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  hero.style.setProperty('--dur', `${DUR}ms`);

  const dots = hs.map((_, k) => {
    const b = document.createElement('button');
    b.setAttribute('aria-label', `Slide ${k + 1}`);
    b.appendChild(document.createElement('i'));
    b.addEventListener('click', () => go(k));
    dotsBox.appendChild(b);
    return b;
  });

  let cur = 0;
  let timer = null;
  const restart = () => {
    clearInterval(timer);
    if (auto && !document.hidden) timer = setInterval(() => go(cur + 1), DUR);
  };
  const go = (i) => {
    cur = (i + hs.length) % hs.length;
    hs.forEach((s, k) => s.classList.toggle('active', k === cur));
    dots.forEach((d, k) => {
      d.classList.remove('on');
      if (k === cur) { void d.offsetWidth; d.classList.add('on'); }
    });
    restart();
  };

  hero.querySelector('.prev').addEventListener('click', () => go(cur - 1));
  hero.querySelector('.next').addEventListener('click', () => go(cur + 1));
  document.addEventListener('visibilitychange', () => (document.hidden ? clearInterval(timer) : go(cur)));

  // Swipe / drag on the cover
  let sx = null;
  hero.addEventListener('pointerdown', (e) => { if (!e.target.closest('button')) sx = e.clientX; });
  window.addEventListener('pointerup', (e) => {
    if (sx === null) return;
    const dx = e.clientX - sx;
    sx = null;
    if (Math.abs(dx) > 50) go(cur + (dx < 0 ? 1 : -1));
  });

  go(0);

  /* ---------- Lightbox ---------- */
  const lb = document.querySelector('.lb');
  const stage = lb.querySelector('.lb-stage');
  let group = [];
  let idx = 0;

  const show = (i) => {
    idx = (i + group.length) % group.length;
    const s = group[idx];
    const full = s.dataset.full;
    stage.classList.toggle('photo', !!full);
    stage.style.backgroundImage = full
      ? `url("${full}")`
      : getComputedStyle(s).backgroundImage;
  };
  const openLb = (g, i) => {
    group = g;
    show(i);
    lb.hidden = false;
    document.body.classList.add('lock');
    lb.querySelector('.lb-close').focus();
  };
  const closeLb = () => {
    lb.hidden = true;
    document.body.classList.remove('lock');
  };

  lb.querySelector('.lb-close').addEventListener('click', closeLb);
  lb.querySelector('.lb-prev').addEventListener('click', () => show(idx - 1));
  lb.querySelector('.lb-next').addEventListener('click', () => show(idx + 1));
  stage.addEventListener('click', closeLb);
  document.addEventListener('keydown', (e) => {
    if (lb.hidden) return;
    if (e.key === 'Escape') closeLb();
    if (e.key === 'ArrowLeft') show(idx - 1);
    if (e.key === 'ArrowRight') show(idx + 1);
  });

  /* ---------- Each row: arrows, progress bar, drag ---------- */
  document.querySelectorAll('.row').forEach((row) => {
    const track = row.querySelector('.track');
    const prev = row.querySelector('.prev');
    const next = row.querySelector('.next');
    const thumb = row.querySelector('.bar i');
    const items = [...track.querySelectorAll('.slide')];

    const step = () => {
      const w = items[0].getBoundingClientRect().width;
      const gap = parseFloat(getComputedStyle(track).columnGap) || 14;
      const fit = Math.max(1, Math.floor((track.clientWidth * 0.7) / (w + gap)));
      return (w + gap) * fit;
    };

    const update = () => {
      const max = track.scrollWidth - track.clientWidth;
      const left = track.scrollLeft;
      prev.disabled = left <= 2;
      next.disabled = left >= max - 2;
      const ratio = track.clientWidth / track.scrollWidth;
      thumb.style.width = `${ratio * 100}%`;
      const t = max > 0 ? (left / max) * (1 / ratio - 1) * 100 : 0;
      thumb.style.transform = `translateX(${t}%)`;
    };

    prev.addEventListener('click', () => track.scrollBy({ left: -step(), behavior: 'smooth' }));
    next.addEventListener('click', () => track.scrollBy({ left: step(), behavior: 'smooth' }));
    track.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    track.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight') { e.preventDefault(); next.click(); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); prev.click(); }
    });

    // Click-and-drag with a mouse
    let down = false, moved = false, startX = 0, startLeft = 0;
    track.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'mouse' || e.button !== 0) return;
      down = true;
      moved = false;
      startX = e.clientX;
      startLeft = track.scrollLeft;
    });
    window.addEventListener('pointermove', (e) => {
      if (!down) return;
      const dx = e.clientX - startX;
      if (!moved && Math.abs(dx) > 5) {
        moved = true;
        track.classList.add('dragging');
      }
      if (moved) track.scrollLeft = startLeft - dx;
    });
    window.addEventListener('pointerup', () => {
      if (!down) return;
      down = false;
      track.classList.remove('dragging');
    });

    // Click a slide to open it full-screen (ignored after a drag)
    items.forEach((slide, i) => {
      slide.addEventListener('click', () => {
        if (moved) { moved = false; return; }
        openLb(items, i);
      });
    });

    update();
  });
})();
