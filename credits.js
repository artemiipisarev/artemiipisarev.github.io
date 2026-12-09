(() => {
  const SITE = window.SITE || {};
  const box = document.querySelector('.credit-list');
  const credits = (SITE.credits || []).filter((c) => c && (c.name || c.role));
  if (!credits.length) {
    const p = document.createElement('p');
    p.className = 'credits-empty';
    p.textContent = 'Nothing here yet';
    box.appendChild(p);
  }
  credits.forEach((c) => {
    const row = document.createElement('div');
    row.className = 'credit';
    if (c.role) {
      const r = document.createElement('small');
      r.textContent = c.role;
      row.appendChild(r);
    }
    const n = c.url ? document.createElement('a') : document.createElement('span');
    n.textContent = c.name || c.url || '';
    if (c.url) { n.href = c.url; n.target = '_blank'; n.rel = 'noopener'; }
    row.appendChild(n);
    box.appendChild(row);
  });
  const hasCollections = (SITE.collections || []).some((c) => c && (c.photos || []).some(Boolean));
  const a = document.querySelector('.to-albums');
  if (a && hasCollections) a.hidden = false;
})();
