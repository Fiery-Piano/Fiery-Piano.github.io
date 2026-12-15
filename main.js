// Renders the galleries from data.js. Each category page has
// <div id="gallery" data-category="..."> and the home page has <div id="cards">.
(function () {
  const data = window.PORTFOLIO || [];
  const byId = Object.fromEntries(data.map((c) => [c.id, c]));

  const el = (tag, attrs = {}, children = []) => {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === 'text') node.textContent = v;
      else node.setAttribute(k, v);
    }
    for (const c of children) node.append(c);
    return node;
  };

  // Highlight the current page in the nav
  const here = location.pathname.split('/').pop() || 'index.html';
  document.querySelectorAll('.nav a').forEach((a) => {
    if (a.getAttribute('href') === here) a.setAttribute('aria-current', 'page');
  });

  // Home page cards: cover = chosen image, or first image in the category
  const cards = document.getElementById('cards');
  if (cards) {
    cards.querySelectorAll('.card').forEach((card) => {
      const cat = byId[card.dataset.category];
      if (!cat) return;
      const items = cat.sections.flatMap((s) => s.items);
      const count = items.length;
      const media = card.querySelector('.card-media');
      const cover = card.dataset.cover;
      const pick = items.find((i) => cover && i.src.endsWith(cover)) || items.find((i) => i.type === 'image');
      if (pick && pick.type === 'video') {
        media.append(el('video', { src: pick.src + '#t=2', muted: '', playsinline: '', preload: 'metadata' }));
      } else if (pick) {
        media.append(el('img', { src: pick.thumb, alt: cat.title, loading: 'lazy' }));
      }
      card.querySelector('.card-label span').textContent = count + (count === 1 ? ' piece' : ' pieces');
    });
  }

  // Category gallery
  const gallery = document.getElementById('gallery');
  const lightboxItems = [];
  if (gallery) {
    const cat = byId[gallery.dataset.category];
    for (const section of cat ? cat.sections : []) {
      const wrap = el('section', { class: 'section' });
      if (section.title) wrap.append(el('h2', { class: 'section-title', text: section.title }));

      // Videos, PDFs and animated GIFs sit in a wide grid; project groups each get a row;
      // remaining still images go in a masonry grid
      const isWide = (i) => i.type !== 'image' || i.src.endsWith('.gif');
      const wide = section.items.filter(isWide);
      const stills = section.items.filter((i) => !isWide(i) && !i.group);

      const addTile = (grid, item) => {
        const index = lightboxItems.push(item) - 1;
        const img = el('img', { src: item.thumb, alt: item.title || '', loading: 'lazy' });
        if (item.w && item.h) { img.width = item.w; img.height = item.h; }
        const tile = el('button', { class: 'tile', type: 'button', 'aria-label': 'View ' + (item.title || 'image') }, [img]);
        if (item.title) tile.append(el('div', { class: 'caption', text: item.title }));
        tile.addEventListener('click', () => openLightbox(index));
        grid.append(tile);
      };

      if (wide.length) {
        const grid = el('div', { class: 'media-grid' });
        for (const item of wide) {
          let body;
          if (item.type === 'video') {
            body = el('video', { src: item.src + '#t=0.5', controls: '', preload: 'metadata', playsinline: '' });
          } else if (item.type === 'pdf') {
            body = el('a', { class: 'pdf-card', href: item.src, target: '_blank', rel: 'noopener' }, [
              el('div', {}, [el('strong', { text: item.title || 'Document' }), el('span', { text: 'Open PDF ↗' })]),
            ]);
          } else {
            body = el('img', { src: item.src, alt: item.title || '', loading: 'lazy' });
          }
          const fig = el('figure', { style: 'margin:0' }, [body]);
          if (item.title && item.type !== 'pdf') fig.append(el('figcaption', { class: 'caption', text: item.title }));
          grid.append(fig);
        }
        wrap.append(grid);
      }

      for (const group of section.groups || []) {
        const box = el('div', { class: 'group' }, [el('h3', { class: 'group-title', text: group.title })]);
        if (group.note) box.append(el('p', { class: 'group-note', text: group.note }));
        const grid = el('div', { class: 'group-grid' });
        for (const item of section.items.filter((i) => i.group === group.id)) addTile(grid, item);
        box.append(grid);
        wrap.append(box);
      }

      if (stills.length) {
        const grid = el('div', { class: 'masonry' });
        for (const item of stills) addTile(grid, item);
        wrap.append(grid);
      }
      gallery.append(wrap);
    }
  }

  // Lightbox
  let lb, lbImg, lbCap, current = 0;
  function buildLightbox() {
    lbImg = el('img', { alt: '' });
    lbCap = el('div', { class: 'lb-caption' });
    const close = el('button', { class: 'lb-btn lb-close', 'aria-label': 'Close', text: '×' });
    const prev = el('button', { class: 'lb-btn lb-prev', 'aria-label': 'Previous', text: '‹' });
    const next = el('button', { class: 'lb-btn lb-next', 'aria-label': 'Next', text: '›' });
    lb = el('div', { class: 'lightbox', role: 'dialog', 'aria-modal': 'true' }, [close, prev, lbImg, lbCap, next]);
    close.addEventListener('click', closeLightbox);
    prev.addEventListener('click', () => show(current - 1));
    next.addEventListener('click', () => show(current + 1));
    lb.addEventListener('click', (e) => { if (e.target === lb) closeLightbox(); });
    document.addEventListener('keydown', (e) => {
      if (!lb.classList.contains('open')) return;
      if (e.key === 'Escape') closeLightbox();
      if (e.key === 'ArrowLeft') show(current - 1);
      if (e.key === 'ArrowRight') show(current + 1);
    });
    let startX = null;
    lb.addEventListener('touchstart', (e) => { startX = e.touches[0].clientX; }, { passive: true });
    lb.addEventListener('touchend', (e) => {
      if (startX === null) return;
      const dx = e.changedTouches[0].clientX - startX;
      if (Math.abs(dx) > 50) show(current + (dx < 0 ? 1 : -1));
      startX = null;
    });
    document.body.append(lb);
  }
  function show(i) {
    const n = lightboxItems.length;
    current = (i + n) % n;
    const item = lightboxItems[current];
    lbImg.src = item.src;
    lbImg.alt = item.title || '';
    lbCap.textContent = item.title || '';
  }
  function openLightbox(i) {
    if (!lb) buildLightbox();
    show(i);
    lb.classList.add('open');
    document.body.style.overflow = 'hidden';
  }
  function closeLightbox() {
    lb.classList.remove('open');
    document.body.style.overflow = '';
  }
})();
