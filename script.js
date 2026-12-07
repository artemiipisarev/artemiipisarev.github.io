(() => {
  document.documentElement.classList.add('js');

  /* ---------- Photo loader ----------
     Put a file called images/a1.jpg (or .png / .webp) in the repo and it
     replaces the gradient on that slide. No HTML edits needed. */
  const exts = ['jpg', 'png', 'webp', 'gif'];
  let onPhoto = null;
  function loadPhoto(el) {
    const base = el.dataset.img;
    if (!base) return;
    let n = 0;
    const tryNext = () => {
      if (n >= exts.length) return;
      const url = `${base}.${exts[n++]}`;
      const img = new Image();
      img.onload = () => {
        el.style.backgroundImage = `url("${url}")`;
        el.dataset.full = url;
        // Show the photo at its own shape (any size or ratio works)
        if (img.naturalWidth && img.naturalHeight) {
          el.style.setProperty('--ar', (img.naturalWidth / img.naturalHeight).toFixed(4));
        }
        if (onPhoto) onPhoto(el);
        window.dispatchEvent(new Event('resize')); // let each row refresh its arrows and bar
      };
      img.onerror = tryNext;
      img.src = url;
    };
    tryNext();
  }

  /* ---------- Albums (names and photo counts come from albums.js) ---------- */
  let openAlbum = () => {};
  const albums = window.ALBUMS || [];
  const albumsSection = document.querySelector('.albums');
  const grid = albumsSection.querySelector('.albums-grid');
  if (!albums.length) albumsSection.hidden = true;

  albums.forEach((a, ai) => {
    const hue = (ai * 67 + 28) % 360;
    const fig = document.createElement('figure');
    fig.className = 'album';
    fig.tabIndex = 0;
    fig.setAttribute('role', 'button');
    fig.setAttribute('aria-label', a.title);

    const cover = document.createElement('div');
    cover.className = 'slide cover';
    cover.style.setProperty('--h', hue);
    cover.dataset.img = `${a.folder}/1`;

    const cap = document.createElement('figcaption');
    const t = document.createElement('span');
    t.textContent = a.title;
    const c = document.createElement('small');
    c.textContent = a.photos;
    cap.append(t, c);

    // Hidden photo elements: loaded only when the album is opened
    const box = document.createElement('div');
    box.hidden = true;
    const items = [];
    for (let k = 1; k <= a.photos; k++) {
      const p = document.createElement('div');
      p.className = 'slide';
      p.style.setProperty('--h', (hue + k * 9) % 360);
      p.dataset.src = `${a.folder}/${k}`;
      box.appendChild(p);
      items.push(p);
    }

    fig.append(cover, cap, box);
    fig.addEventListener('click', () => openAlbum(a, items));
    fig.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openAlbum(a, items); }
    });
    grid.appendChild(fig);
  });

  const slides = [...document.querySelectorAll('.slide')];
  document.querySelectorAll('[data-img]').forEach(loadPhoto);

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

  /* ---------- Lightbox ---------- */
  const lb = document.querySelector('.lb');
  const stage = lb.querySelector('.lb-stage');
  const lbTitle = lb.querySelector('.lb-title');
  let group = [];
  let idx = 0;
  let title = '';

  const show = (i) => {
    idx = (i + group.length) % group.length;
    const s = group[idx];
    const full = s.dataset.full;
    stage.classList.toggle('photo', !!full);
    stage.style.backgroundImage = full
      ? `url("${full}")`
      : getComputedStyle(s).backgroundImage;
    lbTitle.textContent = title;
    if (title) {
      const n = document.createElement('small');
      n.textContent = `${idx + 1} / ${group.length}`;
      lbTitle.appendChild(n);
    }
  };
  const openLb = (g, i, t = '') => {
    group = g;
    title = t;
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

  // Opening an album loads its photos; a photo that finishes loading refreshes the viewer
  openAlbum = (a, items) => {
    items.forEach((el) => {
      if (!el.dataset.img) { el.dataset.img = el.dataset.src; loadPhoto(el); }
    });
    openLb(items, 0, a.title);
  };
  onPhoto = (el) => { if (!lb.hidden && group[idx] === el) show(idx); };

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
      if (!thumb) return;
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

  /* ---------- Contact (details come from contact.js) ---------- */
  const C = window.CONTACT || {};
  const contact = document.querySelector('.contact');
  const mail = contact.querySelector('.big-link');
  const linkBox = contact.querySelector('.contact-links');
  if (C.email) {
    mail.href = `mailto:${C.email}`;
    mail.textContent = C.email;
  } else {
    mail.remove();
  }
  (C.links || []).forEach((l) => {
    const a = document.createElement('a');
    a.href = l.url;
    a.textContent = l.label;
    a.target = '_blank';
    a.rel = 'noopener';
    linkBox.appendChild(a);
  });
  if (!C.email && !(C.links || []).length) contact.hidden = true;

  /* ---------- Top bar: highlight the section you are in ---------- */
  const navLinks = [...document.querySelectorAll('.topbar a')];
  const navTargets = navLinks.map((a) => document.querySelector(a.getAttribute('href')));
  navLinks.forEach((a, i) => {
    if (!navTargets[i] || navTargets[i].hidden) a.hidden = true;
  });
  const markNav = () => {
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
