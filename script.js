// Each ".group" has its own carousel with prev/next buttons.
document.querySelectorAll('.group').forEach((group) => {
  const track = group.querySelector('.carousel');
  const prev = group.querySelector('.prev');
  const next = group.querySelector('.next');

  const step = () => {
    const slide = track.querySelector('.slide');
    const gap = parseFloat(getComputedStyle(track).columnGap) || 16;
    return slide.getBoundingClientRect().width + gap;
  };

  const updateButtons = () => {
    const max = track.scrollWidth - track.clientWidth - 2;
    prev.disabled = track.scrollLeft <= 2;
    next.disabled = track.scrollLeft >= max;
  };

  prev.addEventListener('click', () => track.scrollBy({ left: -step(), behavior: 'smooth' }));
  next.addEventListener('click', () => track.scrollBy({ left: step(), behavior: 'smooth' }));
  track.addEventListener('scroll', updateButtons, { passive: true });
  window.addEventListener('resize', updateButtons);

  // Keyboard arrows when the carousel is focused
  track.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight') { e.preventDefault(); next.click(); }
    if (e.key === 'ArrowLeft')  { e.preventDefault(); prev.click(); }
  });

  // Click-and-drag with a mouse
  let down = false, startX = 0, startLeft = 0;
  track.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse') return;
    down = true;
    startX = e.clientX;
    startLeft = track.scrollLeft;
    track.classList.add('dragging');
  });
  window.addEventListener('pointermove', (e) => {
    if (!down) return;
    track.scrollLeft = startLeft - (e.clientX - startX);
  });
  window.addEventListener('pointerup', () => {
    if (!down) return;
    down = false;
    track.classList.remove('dragging');
  });

  updateButtons();
});
