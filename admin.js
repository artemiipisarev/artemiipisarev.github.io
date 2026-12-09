(() => {
  'use strict';

  /* Where your site lives on GitHub */
  const CFG = { owner: 'artemiipisarev', repo: 'artemiipisarev.github.io', branch: 'main' };
  const MAX_SIDE = 1800;                       // uploaded photos are shrunk to this many pixels on the long side
  const SIZES = [['auto', 'Auto: every photo the same height'], ['s', 'Small'], ['m', 'Medium'], ['l', 'Large'], ['xl', 'Extra large'], ['f', 'Full screen height'], ['custom', 'Custom (slider)']];
  const TOKEN_KEY = 'siteEditorSession';

  const $ = (s, r = document) => r.querySelector(s);
  const h = (tag, attrs = {}, ...kids) => {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === 'class') e.className = v;
      else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else if (v === true) e.setAttribute(k, '');
      else if (v !== false && v != null) e.setAttribute(k, v);
    }
    kids.flat().forEach((c) => e.append(c && c.nodeType ? c : document.createTextNode(c == null ? '' : c)));
    return e;
  };
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch (_) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (_) {} },
    del(k) { try { localStorage.removeItem(k); } catch (_) {} },
  };

  /* ---------- State ---------- */
  const normalize = (s) => {
    s = s || {};
    return {
      cover: (s.cover || []).filter(Boolean),
      coverFit: s.coverFit === 'fill' ? 'fill' : 'height',
      coverHeight: [100, 90, 80, 70, 60].includes(+s.coverHeight) ? +s.coverHeight : 100,
      rows: (s.rows || []).map((r) => ({
        title: r.title || '',
        size: SIZES.some((x) => x[0] === r.size) ? r.size : 'auto',
        height: Math.max(20, Math.min(100, Math.round(+r.height || 60))),
        photos: (r.photos || []).filter(Boolean),
      })),
      collections: (s.collections || []).map((c) => ({ title: c.title || '', photos: (c.photos || []).filter(Boolean) })),
      credits: (s.credits || []).map((c) => ({ role: c.role || '', name: c.name || '', url: c.url || '' })),
      contact: {
        email: (s.contact && s.contact.email) || '',
        links: ((s.contact && s.contact.links) || []).map((l) => ({ label: l.label || '', url: l.url || '' })),
      },
    };
  };
  let site = normalize(window.SITE);
  const pending = new Map();                   // photo path -> { blob, url, uploaded }
  let dirty = false;
  let busy = false;
  let token = '';

  const thumbSrc = (p) => {
    const pend = pending.get(p);
    if (pend) return pend.url;
    return 'images/' + String(p).split('/').map(encodeURIComponent).join('/');
  };

  /* ---------- Status bar ---------- */
  function setStatus(msg, kind) {
    const s = $('#status');
    s.textContent = msg || '';
    s.className = kind || '';
  }
  function updateBar() {
    $('#state').textContent = dirty ? 'Unpublished changes' : 'Up to date';
    $('#state').className = 'state' + (dirty ? ' dirty' : '');
    $('#publish').disabled = !dirty || busy;
  }
  function touch() { dirty = true; updateBar(); }
  function changed() { dirty = true; renderAll(); updateBar(); }

  /* ---------- Reordering ---------- */
  let drag = null;
  function move(list, i, j) {
    if (j < 0 || j >= list.length) return;
    const [x] = list.splice(i, 1);
    list.splice(j, 0, x);
    changed();
  }
  function moveTo(src, i, dst, j) {
    const [x] = src.splice(i, 1);
    dst.splice(j, 0, x);             // the photo takes the place of the one it is dropped on
    changed();
  }

  /* ---------- Adding photos ---------- */
  const slug = (s) => s.toLowerCase().replace(/\.[^.]+$/, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'photo';
  const rand = () => Math.random().toString(36).slice(2, 6);

  function decodeViaImg(file) {
    return new Promise((res, rej) => {
      const url = URL.createObjectURL(file);
      const im = new Image();
      im.onload = () => { URL.revokeObjectURL(url); res(im); };
      im.onerror = () => { URL.revokeObjectURL(url); rej(new Error('decode')); };
      im.src = url;
    });
  }
  async function prepare(file) {
    const base = slug(file.name) + '-' + rand();
    if (/^video\//.test(file.type) || /\.(mp4|m4v|webm)$/i.test(file.name)) {
      if (file.size > 50e6) throw new Error('video too large');
      return { name: base + (/webm/i.test(file.type + file.name) ? '.webm' : '.mp4'), blob: file, big: file.size > 20e6, video: true };
    }
    if (file.type === 'image/gif' || /\.gif$/i.test(file.name)) return { name: base + '.gif', blob: file, big: file.size > 3e6 };
    let bmp;
    try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); }
    catch (_) { bmp = await decodeViaImg(file); }
    const bw = bmp.width || bmp.naturalWidth, bh = bmp.height || bmp.naturalHeight;
    const k = Math.min(1, MAX_SIDE / Math.max(bw, bh));
    const w = Math.max(1, Math.round(bw * k)), hh = Math.max(1, Math.round(bh * k));
    const c = document.createElement('canvas');
    c.width = w; c.height = hh;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, w, hh);
    ctx.drawImage(bmp, 0, 0, w, hh);
    const blob = await new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('encode'))), 'image/jpeg', 0.85));
    return { name: base + '.jpg', blob, big: false };
  }
  async function addFiles(list, files, front) {
    files = files.filter((f) => /^(image|video)\//.test(f.type) || /\.(jpe?g|png|webp|gif|heic|heif|mp4|m4v|webm)$/i.test(f.name));
    if (!files.length) return;
    busy = true; updateBar();
    setStatus(`Preparing ${files.length} file${files.length > 1 ? 's' : ''}...`, 'busy');
    let failed = 0, bigGif = false;
    for (const f of files) {
      try {
        const r = await prepare(f);
        pending.set(r.name, { blob: r.blob, url: URL.createObjectURL(r.blob), uploaded: false });
        if (front) list.unshift(r.name); else list.push(r.name);   // new photos go in front; the first one added ends up furthest along
        if (r.big) bigGif = true;
      } catch (_) { failed++; }
    }
    busy = false;
    changed();
    if (failed) setStatus(`${failed} file${failed > 1 ? 's' : ''} could not be read. iPhone HEIC photos: export as JPEG first. Videos must be MP4 and under 50 MB.`, 'warn');
    else if (bigGif) setStatus('One file is large (GIF over 3 MB or video over 20 MB). It will work but may load slowly.', 'warn');
    else setStatus('');
  }

  /* ---------- Photo strip (drag to reorder, or use the arrow buttons) ---------- */
  function strip(list, front = true) {
    const wrap = h('div', { class: 'strip' });
    list.forEach((p, i) => {
      const vid = /\.(mp4|m4v|webm)$/i.test(p);
      const img = vid ? h('video', { src: thumbSrc(p) + '#t=0.1', muted: '', playsinline: '', preload: 'metadata', draggable: 'false' }) : h('img', { src: thumbSrc(p), alt: '', draggable: 'false' });
      if (vid) img.muted = true;
      const t = h('div', { class: 'thumb', draggable: 'true', title: p },
        img,
        h('span', { class: 'num' }, String(i + 1)),
        h('div', { class: 'tools' },
          h('button', { type: 'button', title: 'Move left', 'aria-label': 'Move left', disabled: i === 0, onclick: () => move(list, i, i - 1) }, '‹'),
          h('button', { type: 'button', title: 'Move right', 'aria-label': 'Move right', disabled: i === list.length - 1, onclick: () => move(list, i, i + 1) }, '›'),
          h('button', { type: 'button', class: 'x', title: 'Remove from site', 'aria-label': 'Remove', onclick: () => { list.splice(i, 1); changed(); } }, '×')));
      img.addEventListener('error', () => t.classList.add('missing'));
      t.addEventListener('dragstart', (e) => {
        drag = { list, i };
        t.classList.add('dragging');
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', String(i));
      });
      t.addEventListener('dragend', () => {
        drag = null;
        t.classList.remove('dragging');
        document.querySelectorAll('.over').forEach((x) => x.classList.remove('over'));
      });
      t.addEventListener('dragover', (e) => { if (drag) { e.preventDefault(); t.classList.add('over'); } });
      t.addEventListener('dragleave', () => t.classList.remove('over'));
      t.addEventListener('drop', (e) => {
        if (!drag) return;
        e.preventDefault();
        e.stopPropagation();
        moveTo(drag.list, drag.i, list, i);
      });
      wrap.append(t);
    });

    const input = h('input', { type: 'file', accept: 'image/*,video/mp4,video/webm,.mp4', multiple: true, hidden: true });
    input.addEventListener('change', () => { const f = [...input.files]; input.value = ''; addFiles(list, f, front); });
    wrap.append(h('label', { class: 'add' }, input, h('span', {}, '+ Add photos')));

    // Dropping on empty space moves a photo to the end; dropping files from your computer uploads them
    wrap.addEventListener('dragover', (e) => {
      if (drag || (e.dataTransfer && [...e.dataTransfer.types].includes('Files'))) {
        e.preventDefault();
        if (!drag) wrap.classList.add('filedrop');
      }
    });
    wrap.addEventListener('dragleave', (e) => { if (e.target === wrap) wrap.classList.remove('filedrop'); });
    wrap.addEventListener('drop', (e) => {
      wrap.classList.remove('filedrop');
      if (drag) { e.preventDefault(); moveTo(drag.list, drag.i, list, list.length); return; }
      if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length) {
        e.preventDefault();
        addFiles(list, [...e.dataTransfer.files], front);
      }
    });
    return wrap;
  }

  /* ---------- Sections ---------- */
  const section = (title, blurb, ...body) =>
    h('section', { class: 'section' },
      h('div', { class: 'section-head' }, h('h2', {}, title), blurb ? h('p', {}, blurb) : ''),
      ...body);

  /* "Make a collection from these photos": moves them out of the cover or row into a new collection */
  function toCollection(list) {
    const wrap = h('span', { class: 'inline' });
    const showButton = () => {
      wrap.replaceChildren(h('button', { type: 'button', class: 'small ghost', disabled: !list.length, title: list.length ? '' : 'Add photos first', onclick: showForm }, 'Create collection from these photos'));
    };
    const showForm = () => {
      const name = h('input', { type: 'text', placeholder: 'New collection name, e.g. Phuket 2026', 'aria-label': 'Collection name' });
      const pick = h('select', { 'aria-label': 'Which collection', onchange: () => { name.hidden = pick.value !== 'new'; if (!name.hidden) name.focus(); } },
        h('option', { value: 'new' }, '+ New collection'),
        site.collections.map((c, i) => h('option', { value: String(i) }, c.title || `Untitled collection ${i + 1}`)));
      const go = () => {
        const n = list.length;
        let title;
        if (pick.value === 'new') {
          title = name.value.trim();
          if (!title) { name.focus(); return; }
          site.collections.push({ title, photos: [...list] });
        } else {
          const c = site.collections[+pick.value];
          title = c.title || 'the collection';
          c.photos.push(...list);             // added at the end of that collection
        }
        list.length = 0;                      // the cover or row is now empty, ready for different photos
        changed();
        setStatus(`Moved ${n} photo${n === 1 ? '' : 's'} into "${title}". Publish to save it.`, 'good');
      };
      name.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); if (e.key === 'Escape') showButton(); });
      wrap.replaceChildren(pick, name,
        h('button', { type: 'button', class: 'small', onclick: go }, 'Move photos'),
        h('button', { type: 'button', class: 'small ghost', onclick: showButton }, 'Cancel'));
      name.focus();
    };
    showButton();
    return wrap;
  }

  /* Height slider for a row set to Custom: 20-100% of the screen's height */
  function heightSlider(r) {
    const out = h('span', { class: 'hint' }, `${r.height}% of the screen`);
    const range = h('input', { type: 'range', min: 20, max: 100, step: 5, value: r.height, 'aria-label': 'Row height',
      oninput: (e) => { r.height = +e.target.value; out.textContent = `${r.height}% of the screen`; touch(); } });
    return h('label', { class: 'inline' }, range, out);
  }

  function rowsSection() {
    const box = h('div', { class: 'stack' });
    site.rows.forEach((r, ri) => {
      const sel = h('select', { onchange: (e) => { r.size = e.target.value; changed(); } },
        SIZES.map(([k, label]) => h('option', { value: k, selected: r.size === k }, label)));
      box.append(h('div', { class: 'card' },
        h('div', { class: 'card-head' },
          h('strong', {}, `Row ${ri + 1}`),
          h('label', { class: 'inline' }, 'Name ', h('input', { type: 'text', value: r.title, placeholder: 'optional', oninput: (e) => { r.title = e.target.value; touch(); } })),
          h('label', { class: 'inline' }, 'Height ', sel),
          r.size === 'custom' ? heightSlider(r) : '',
          h('span', { class: 'spacer' }),
          toCollection(r.photos),
          h('button', { type: 'button', class: 'small ghost', disabled: ri === 0, title: 'Move row up', onclick: () => move(site.rows, ri, ri - 1) }, '↑'),
          h('button', { type: 'button', class: 'small ghost', disabled: ri === site.rows.length - 1, title: 'Move row down', onclick: () => move(site.rows, ri, ri + 1) }, '↓'),
          h('button', { type: 'button', class: 'small ghost danger', onclick: () => { if (!r.photos.length || confirm('Remove this row from the site? Your uploaded photos stay in the repo.')) { site.rows.splice(ri, 1); changed(); } } }, 'Remove row')),
        strip(r.photos)));
    });
    box.append(h('div', {}, h('button', { type: 'button', class: 'ghost', onclick: () => { site.rows.push({ title: '', size: 'auto', height: 60, photos: [] }); changed(); } }, '+ Add row')));
    return section('Rows', 'Rows of photos under the cover. They loop sideways. Photos are never cropped; with "Auto" every photo in a row gets the same height (smaller ones are scaled up to match), or pick a size yourself.', box);
  }

  function collectionsSection() {
    const box = h('div', { class: 'stack' });
    site.collections.forEach((c, ci) => {
      box.append(h('div', { class: 'card' },
        h('div', { class: 'card-head' },
          h('input', { type: 'text', class: 'title-input', value: c.title, placeholder: 'Collection name, e.g. Bali 2026 or Maya', oninput: (e) => { c.title = e.target.value; touch(); } }),
          h('button', { type: 'button', class: 'small ghost', disabled: ci === 0, title: 'Move up', onclick: () => move(site.collections, ci, ci - 1) }, '↑'),
          h('button', { type: 'button', class: 'small ghost', disabled: ci === site.collections.length - 1, title: 'Move down', onclick: () => move(site.collections, ci, ci + 1) }, '↓'),
          h('button', { type: 'button', class: 'small ghost danger', onclick: () => { if (!c.photos.length || confirm('Remove this collection from the site? Your uploaded photos stay in the repo.')) { site.collections.splice(ci, 1); changed(); } } }, 'Remove')),
        strip(c.photos, false),
        h('p', { class: 'hint' }, 'The first photo is the collection cover.')));
    });
    box.append(h('div', {}, h('button', { type: 'button', class: 'ghost', onclick: () => { site.collections.push({ title: '', photos: [] }); changed(); } }, '+ Add collection')));
    return section('Collections', 'Name them after trips or people. Visitors open a collection from the Collections part of the site.', box);
  }

  function contactSection() {
    const C = site.contact;
    const links = h('div', { class: 'fields' });
    C.links.forEach((l, li) => {
      links.append(h('div', { class: 'line' },
        h('input', { type: 'text', value: l.label, placeholder: 'Label, e.g. Instagram', oninput: (e) => { l.label = e.target.value; touch(); } }),
        h('input', { type: 'url', value: l.url, placeholder: 'https://...', oninput: (e) => { l.url = e.target.value; touch(); } }),
        h('button', { type: 'button', class: 'small ghost danger', onclick: () => { C.links.splice(li, 1); changed(); } }, 'Remove')));
    });
    return section('Contact', 'Shown in the Contact part of the site.',
      h('div', { class: 'fields' },
        h('input', { type: 'email', value: C.email, placeholder: 'Your email address', oninput: (e) => { C.email = e.target.value; touch(); } }),
        links,
        h('div', {}, h('button', { type: 'button', class: 'ghost', onclick: () => { C.links.push({ label: '', url: '' }); changed(); } }, '+ Add link'))));
  }

  function creditsSection() {
    const list = site.credits;
    const rows = h('div', { class: 'fields' });
    list.forEach((c, i) => {
      rows.append(h('div', { class: 'line' },
        h('input', { type: 'text', value: c.role, placeholder: 'Role, e.g. Photography', oninput: (e) => { c.role = e.target.value; touch(); } }),
        h('input', { type: 'text', value: c.name, placeholder: 'Name', oninput: (e) => { c.name = e.target.value; touch(); } }),
        h('input', { type: 'url', value: c.url, placeholder: 'Link (optional) https://...', oninput: (e) => { c.url = e.target.value; touch(); } }),
        h('button', { type: 'button', class: 'small ghost', title: 'Move up', disabled: i === 0, onclick: () => move(list, i, i - 1) }, '\u2191'),
        h('button', { type: 'button', class: 'small ghost', title: 'Move down', disabled: i === list.length - 1, onclick: () => move(list, i, i + 1) }, '\u2193'),
        h('button', { type: 'button', class: 'small ghost danger', onclick: () => { list.splice(i, 1); changed(); } }, 'Remove')));
    });
    return section('Credits', 'Shown at the bottom of the site, centred. Leave it empty to hide the Credits part.',
      rows,
      h('div', {}, h('button', { type: 'button', class: 'ghost', onclick: () => { list.push({ role: '', name: '', url: '' }); changed(); } }, '+ Add credit')));
  }

  function coverControls() {
    const fit = h('select', { onchange: (e) => { site.coverFit = e.target.value; touch(); } },
      h('option', { value: 'height', selected: site.coverFit === 'height' }, 'Fill the height, keep each photo\'s own width'),
      h('option', { value: 'fill', selected: site.coverFit === 'fill' }, 'Fill the whole screen (crops the photo)'));
    const hs = h('select', { onchange: (e) => { site.coverHeight = +e.target.value; touch(); } },
      [100, 90, 80, 70, 60].map((n) => h('option', { value: n, selected: site.coverHeight === n }, n === 100 ? 'Full screen height' : n + '% of the screen height')));
    return h('div', { class: 'card-head' },
      h('label', { class: 'inline' }, 'Shape ', fit),
      h('label', { class: 'inline' }, 'Size ', hs),
      toCollection(site.cover));
  }

  function renderAll() {
    const y = window.scrollY;
    $('#app').replaceChildren(
      section('Cover', 'The big photos at the very top. Drag to reorder, or use the arrows on each photo.', coverControls(), strip(site.cover)),
      rowsSection(),
      collectionsSection(),
      contactSection(),
      creditsSection());
    window.scrollTo(0, y);
  }

  /* ---------- GitHub ---------- */
  const API = `https://api.github.com/repos/${CFG.owner}/${CFG.repo}`;
  async function gh(path, opts = {}) {
    const r = await fetch(API + path, {
      ...opts,
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${token}`,
        'X-GitHub-Api-Version': '2022-11-28',
        ...(opts.body ? { 'Content-Type': 'application/json' } : {}),
      },
    });
    if (!r.ok) {
      let m = '';
      try { m = (await r.json()).message || ''; } catch (_) {}
      const err = new Error(m || r.statusText);
      err.status = r.status;
      throw err;
    }
    return r.status === 204 ? null : r.json();
  }
  const toB64 = (blob) => new Promise((res, rej) => {
    const fr = new FileReader();
    fr.onload = () => res(String(fr.result).split(',')[1]);
    fr.onerror = () => rej(fr.error);
    fr.readAsDataURL(blob);
  });

  const HEADER =
    '// This file controls everything on your site: which photos show, in what order, the collections and your contact details.\n' +
    '// The easiest way to change it is the photo builder: open admin.html on your site (see images/README.md).\n' +
    '// You can also edit it by hand. Photo names are files inside the "images" folder.\n';
  function contentText() {
    const out = {
      cover: site.cover,
      coverFit: site.coverFit,
      coverHeight: site.coverHeight,
      rows: site.rows.map((r) => ({ title: r.title || undefined, size: r.size, height: r.size === 'custom' ? r.height : undefined, photos: r.photos })),
      collections: site.collections.map((c) => ({ title: c.title, photos: c.photos })),
      credits: site.credits.filter((c) => c.name || c.role).map((c) => ({ role: c.role || undefined, name: c.name, url: c.url || undefined })),
      contact: { email: site.contact.email, links: site.contact.links.filter((l) => l.url) },
    };
    return HEADER + 'window.SITE = ' + JSON.stringify(out, null, 2) + ';\n';
  }

  /* Saves files to the repo in ONE commit. items: [{ path, blob? , text? }] */
  async function commitFiles(items, message, onStep) {
    const ref = await gh(`/git/ref/heads/${CFG.branch}`);
    const headSha = ref.object.sha;
    const head = await gh(`/git/commits/${headSha}`);
    const entries = [];
    let n = 0;
    for (const it of items) {
      if (onStep) onStep(++n, items.length);
      const body = it.blob
        ? { content: await toB64(it.blob), encoding: 'base64' }
        : { content: it.text, encoding: 'utf-8' };
      const b = await gh('/git/blobs', { method: 'POST', body: JSON.stringify(body) });
      entries.push({ path: it.path, mode: '100644', type: 'blob', sha: b.sha });
    }
    const tree = await gh('/git/trees', { method: 'POST', body: JSON.stringify({ base_tree: head.tree.sha, tree: entries }) });
    const commit = await gh('/git/commits', { method: 'POST', body: JSON.stringify({ message, tree: tree.sha, parents: [headSha] }) });
    await gh(`/git/refs/heads/${CFG.branch}`, { method: 'PATCH', body: JSON.stringify({ sha: commit.sha }) });
  }

  const usedPhotos = () => new Set([...site.cover, ...site.rows.flatMap((r) => r.photos), ...site.collections.flatMap((c) => c.photos)]);

  async function publish() {
    busy = true; updateBar();
    try {
      const used = usedPhotos();
      const uploads = [...pending].filter(([p, v]) => used.has(p) && !v.uploaded);
      setStatus('Publishing...', 'busy');
      const items = uploads.map(([p, v]) => ({ path: 'images/' + p, blob: v.blob }));
      items.push({ path: 'content.js', text: contentText() });
      await commitFiles(items, 'Update photos and order from the photo builder',
        (i, n) => setStatus(`Publishing... saving ${i} of ${n}`, 'busy'));
      uploads.forEach(([, v]) => { v.uploaded = true; });
      dirty = false;
      busy = false;
      updateBar();
      setStatus('Published. Your site updates in about a minute (then refresh the page).', 'good');
    } catch (e) {
      busy = false;
      updateBar();
      if (e.status === 401) { setStatus('GitHub rejected the saved key. It may have expired. Sign out and set it up again.', 'bad'); }
      else if (e.status === 403 || e.status === 404) setStatus('The key cannot write to your site. It needs "Contents: Read and write" for this repository.', 'bad');
      else setStatus('Could not publish: ' + e.message + ' (nothing was changed).', 'bad');
    }
  }

  /* ---------- Preview (opens the real site with your unpublished changes) ---------- */
  function preview() {
    const urls = {};
    for (const p of usedPhotos()) { const v = pending.get(p); if (v) urls[p] = v.url; }
    try {
      localStorage.setItem('sitePreview', JSON.stringify({ site: JSON.parse(contentText().replace(/^(\/\/.*\n)+window\.SITE = /, '').replace(/;\s*$/, '')), urls }));
    } catch (_) { setStatus('Could not start the preview in this browser.', 'warn'); return; }
    window.open('index.html?preview=1', '_blank');
  }

  /* ---------- Password: the GitHub key is locked inside vault.json ----------
     vault.json is public but encrypted (PBKDF2 + AES-GCM). Without the password it is unreadable. */
  const ITER = 600000;
  const b64 = {
    enc: (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))),
    dec: (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0)),
  };
  async function deriveKey(password, salt, iter) {
    const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: iter, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }
  async function lock(password, secret) {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const key = await deriveKey(password, salt, ITER);
    const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(secret));
    return JSON.stringify({ v: 1, iter: ITER, salt: b64.enc(salt), iv: b64.enc(iv), data: b64.enc(data) }, null, 2) + '\n';
  }
  async function unlock(password, vault) {
    const key = await deriveKey(password, b64.dec(vault.salt), vault.iter);
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64.dec(vault.iv) }, key, b64.dec(vault.data));
    return new TextDecoder().decode(plain);
  }

  const parseContent = (txt) => {
    const m = txt.match(/window\.SITE\s*=\s*([\s\S]*?);\s*$/);
    if (!m) throw new Error('parse');
    return JSON.parse(m[1]);
  };
  async function loadLatest() {
    try {
      const r = await fetch(`${API}/contents/content.js?ref=${CFG.branch}`, {
        headers: { Accept: 'application/vnd.github.raw+json', Authorization: `Bearer ${token}`, 'X-GitHub-Api-Version': '2022-11-28' },
        cache: 'no-store',
      });
      if (!r.ok) throw new Error(String(r.status));
      site = normalize(parseContent(await r.text()));
      dirty = false;
      renderAll(); updateBar();
    } catch (_) { /* keep the copy this page was loaded with */ }
  }

  /* ---------- Sign-in screen ---------- */
  const gate = $('#gate');
  async function readVault() {
    try {
      const r = await fetch('vault.json?t=' + Date.now(), { cache: 'no-store' });
      if (!r.ok) return null;
      const v = await r.json();
      return v && v.data ? v : null;
    } catch (_) { return null; }
  }
  function enter(t) {
    token = t;
    try { sessionStorage.setItem(TOKEN_KEY, t); localStorage.setItem('siteOwner', '1'); } catch (_) {}
    document.body.classList.remove('locked');
    gate.replaceChildren();
    renderAll(); updateBar();
    loadLatest();
  }
  function signOut() {
    token = '';
    try { sessionStorage.removeItem(TOKEN_KEY); localStorage.removeItem('siteOwner'); } catch (_) {}
    location.href = 'admin.html';
  }

  function showLogin(vault) {
    const pw = h('input', { type: 'password', placeholder: 'Password', autocomplete: 'current-password', 'aria-label': 'Password' });
    const msg = h('p', { class: 'gate-msg', role: 'status' });
    const go = h('button', { type: 'button' }, 'Sign in');
    const submit = async () => {
      if (!pw.value) return;
      go.disabled = true; msg.className = 'gate-msg'; msg.textContent = 'Checking...';
      let t;
      try { t = await unlock(pw.value, vault); }
      catch (_) { msg.className = 'gate-msg bad'; msg.textContent = 'Wrong password.'; go.disabled = false; pw.select(); return; }
      try { token = t; await gh(''); }
      catch (e) {
        token = '';
        msg.className = 'gate-msg bad';
        msg.textContent = e.status === 401 || e.status === 403 || e.status === 404
          ? 'The saved GitHub key has expired. Use "Forgot password or key expired" below to set up again.'
          : 'Could not reach GitHub: ' + e.message;
        go.disabled = false; return;
      }
      enter(t);
    };
    go.addEventListener('click', submit);
    pw.addEventListener('keydown', (e) => { if (e.key === 'Enter') submit(); });
    gate.replaceChildren(h('div', { class: 'card gate-card' },
      h('h2', {}, 'Photo builder'),
      h('p', {}, 'Only you can edit this site. Enter your password.'),
      pw, go, msg,
      h('button', { type: 'button', class: 'linklike', onclick: () => showSetup(true) }, 'Forgot password or key expired')));
    pw.focus();
  }

  function showSetup(reset) {
    const tok = h('input', { type: 'password', placeholder: 'Paste your GitHub token', autocomplete: 'off', 'aria-label': 'GitHub token' });
    const p1 = h('input', { type: 'password', placeholder: 'Choose a password (10+ characters)', autocomplete: 'new-password', 'aria-label': 'New password' });
    const p2 = h('input', { type: 'password', placeholder: 'Repeat the password', autocomplete: 'new-password', 'aria-label': 'Repeat password' });
    const msg = h('p', { class: 'gate-msg', role: 'status' });
    const go = h('button', { type: 'button' }, reset ? 'Save new password' : 'Create password');
    const fail = (t) => { msg.className = 'gate-msg bad'; msg.textContent = t; go.disabled = false; };
    const submit = async () => {
      const t = tok.value.trim();
      if (!t) return fail('Paste your GitHub token first.');
      if (p1.value.length < 10) return fail('Use a password of at least 10 characters. A few random words is best.');
      if (p1.value !== p2.value) return fail('The two passwords do not match.');
      go.disabled = true; msg.className = 'gate-msg'; msg.textContent = 'Checking the token...';
      token = t;
      try { await gh(''); }
      catch (e) {
        token = '';
        return fail(e.status === 401 || e.status === 404 ? 'GitHub did not accept that token for ' + CFG.repo + '.' : 'Could not reach GitHub: ' + e.message);
      }
      try {
        msg.textContent = 'Locking it with your password...';
        const text = await lock(p1.value, t);
        await commitFiles([{ path: 'vault.json', text }], 'Set the photo builder password');
      } catch (e) {
        token = '';
        return fail(e.status === 403 ? 'The token cannot write to this repository. Set "Contents" to "Read and write".' : 'Could not save: ' + e.message);
      }
      enter(t);
    };
    go.addEventListener('click', submit);
    [tok, p1, p2].forEach((i) => i.addEventListener('keydown', (e) => { if (e.key === 'Enter') submit(); }));
    gate.replaceChildren(h('div', { class: 'card gate-card' },
      h('h2', {}, reset ? 'Set a new password' : 'Create your password (one time)'),
      h('p', {}, 'The builder saves to GitHub using a private key (a token). You give it to the site once, and it is locked behind a password only you know. After this, you only need the password.'),
      h('ol', {},
        h('li', {}, 'Open ', h('a', { class: 'link', href: 'https://github.com/settings/personal-access-tokens/new', target: '_blank', rel: 'noopener' }, 'GitHub: new fine-grained token'), '.'),
        h('li', {}, 'Name it ', h('b', {}, 'Photo builder'), ', expiry up to 1 year.'),
        h('li', {}, 'Repository access: ', h('b', {}, 'Only select repositories'), ' then ', h('b', {}, CFG.repo), '.'),
        h('li', {}, 'Permissions > Repository permissions > ', h('b', {}, 'Contents: Read and write'), '.'),
        h('li', {}, 'Generate the token, copy it, paste it below.')),
      tok, p1, p2, go, msg,
      h('p', { class: 'hint' }, 'Pick a long password nobody could guess. Anyone who guesses it could edit your site.'),
      reset ? h('button', { type: 'button', class: 'linklike', onclick: init }, 'Back to sign in') : ''));
    tok.focus();
  }

  async function init() {
    gate.replaceChildren(h('p', { class: 'gate-msg' }, 'Loading...'));
    if (!(window.crypto && crypto.subtle)) {
      gate.replaceChildren(h('div', { class: 'card gate-card' }, h('p', { class: 'gate-msg bad' }, 'This page needs a secure connection (https). Open it from your https:// address.')));
      return;
    }
    const saved = (() => { try { return sessionStorage.getItem(TOKEN_KEY); } catch (_) { return null; } })();
    if (saved) { token = saved; try { await gh(''); return enter(saved); } catch (_) { token = ''; } }
    const vault = await readVault();
    if (vault) showLogin(vault); else showSetup(false);
  }

  /* ---------- Go ---------- */
  $('#publish').addEventListener('click', publish);
  $('#preview').addEventListener('click', preview);
  $('#signout').addEventListener('click', signOut);
  window.addEventListener('beforeunload', (e) => { if (dirty) { e.preventDefault(); e.returnValue = ''; } });
  init();
})();
