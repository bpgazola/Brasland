/* Brasland — interações da home */
(() => {
  'use strict';
  document.documentElement.classList.add('js');

  const $ = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => Array.from(c.querySelectorAll(s));
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const easeInOut = (t) => (t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
  const mqDesktopNav = window.matchMedia('(min-width: 1100px)');
  const mqDesktop = window.matchMedia('(min-width: 900px)');
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ------------------------------------------------------------
     HEADER: drawer mobile, mega menus (Escavadeiras / Peças), busca
     ------------------------------------------------------------ */
  const header = $('#header');
  const nav = $('#nav');
  const burger = $('.burger');
  const backdrop = $('.mega-backdrop');
  const searchBtn = $('.search-toggle');
  const search = $('#search');
  const toggles = $$('.nav__toggle');
  const megas = $$('.mega');

  // No mobile o painel vai para dentro do item do menu (acordeão); no desktop fica sob o header.
  function placeMegas() {
    toggles.forEach((btn) => {
      const panel = document.getElementById(btn.dataset.mega);
      if (mqDesktopNav.matches) header.insertBefore(panel, search);
      else btn.parentElement.appendChild(panel);
    });
    closeMegas();
  }

  function closeMegas() {
    toggles.forEach((b) => b.setAttribute('aria-expanded', 'false'));
    megas.forEach((m) => (m.hidden = true));
    backdrop.hidden = true;
  }

  function openMega(btn) {
    const panel = document.getElementById(btn.dataset.mega);
    const isOpen = btn.getAttribute('aria-expanded') === 'true';
    closeMegas();
    closeSearch();
    if (isOpen) return;
    btn.setAttribute('aria-expanded', 'true');
    panel.hidden = false;
    if (mqDesktopNav.matches) backdrop.hidden = false;
  }

  toggles.forEach((btn) => btn.addEventListener('click', (e) => { e.stopPropagation(); openMega(btn); }));

  function setDrawer(open) {
    document.body.classList.toggle('nav-open', open);
    burger.setAttribute('aria-expanded', String(open));
    burger.setAttribute('aria-label', open ? 'Fechar menu' : 'Abrir menu');
    if (!open) closeMegas();
  }
  burger.addEventListener('click', () => { closeSearch(); setDrawer(!document.body.classList.contains('nav-open')); });

  function closeSearch() { search.hidden = true; searchBtn.setAttribute('aria-expanded', 'false'); }
  searchBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    const open = search.hidden;
    closeMegas();
    setDrawer(false);
    search.hidden = !open;
    searchBtn.setAttribute('aria-expanded', String(open));
    if (open) $('#search-input').focus();
  });
  search.addEventListener('submit', (e) => { e.preventDefault(); closeSearch(); });

  // Fechar ao clicar fora / ESC / navegar por âncora
  document.addEventListener('click', (e) => {
    if (!header.contains(e.target)) { closeMegas(); closeSearch(); }
  });
  backdrop.addEventListener('click', closeMegas);
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    closeMegas(); closeSearch(); setDrawer(false);
  });
  $$('a[href^="#"]', header).forEach((a) => a.addEventListener('click', () => { closeMegas(); setDrawer(false); }));

  mqDesktopNav.addEventListener('change', () => { setDrawer(false); placeMegas(); });
  placeMegas();

  /* ------------------------------------------------------------
     HERO: sequência de quadros do vídeo controlada pelo scroll
     ------------------------------------------------------------ */
  const hero = $('.hero');
  const track = $('.hero__track');
  const stage = $('.hero__stage');
  const canvas = $('.hero__canvas');
  const ctx = canvas.getContext('2d', { alpha: false });
  const wordmark = $('.hero__wordmark');
  const heroTitle = $('.hero__title');
  const heroAside = $('.hero__aside');

  const FRAME_COUNT = 96;
  const FLOOR_STOPS = [[0, '#ec792e'], [0.16, '#f17e30'], [0.5, '#f38332'], [0.78, '#f27f32'], [1, '#ee7b30']];
  const SRC_W = 1280, SRC_H = 720;
  const frameSet = mqDesktop.matches ? 'lg' : 'sm';
  const frames = new Array(FRAME_COUNT);
  const loaded = new Array(FRAME_COUNT).fill(false);
  const frameUrl = (i) => `assets/frames/${frameSet}/f${String(i + 1).padStart(3, '0')}.webp`;

  let geo = null;
  let lastKey = '';
  let ticking = false;

  function loadFrame(i) {
    return new Promise((resolve) => {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => { frames[i] = img; loaded[i] = true; resolve(); requestDraw(); };
      img.onerror = () => resolve();
      img.src = frameUrl(i);
    });
  }

  // Primeiro quadro com prioridade; depois o restante em lotes (primeiro um a cada 4, depois o resto)
  async function preload() {
    await loadFrame(0);
    const order = [];
    for (let i = 4; i < FRAME_COUNT; i += 4) order.push(i);
    for (let i = 1; i < FRAME_COUNT; i++) if (i % 4 !== 0) order.push(i);
    let k = 0;
    const worker = async () => { while (k < order.length) await loadFrame(order[k++]); };
    await Promise.all(Array.from({ length: 6 }, worker));
  }

  function nearestLoaded(i) {
    if (loaded[i]) return frames[i];
    for (let d = 1; d < FRAME_COUNT; d++) {
      if (i - d >= 0 && loaded[i - d]) return frames[i - d];
      if (i + d < FRAME_COUNT && loaded[i + d]) return frames[i + d];
    }
    return null;
  }

  function layout() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const vw = stage.clientWidth;
    const ch = stage.clientHeight;                       // altura total do canvas
    const floorH = mqDesktop.matches ? Math.max(0, ch - window.innerHeight) : 0;
    const vh = ch - floorH;                              // área visível enquanto a seção está fixa
    const hh = header.offsetHeight;
    canvas.width = Math.round(vw * dpr);
    canvas.height = Math.round(ch * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingQuality = 'high';

    let fw, fh, x, yStart, yEnd;
    if (mqDesktop.matches) {
      // Máquina inteira visível (aprox. 7%–93% da altura do quadro)
      // No fim do scroll o quadro inteiro (com a sombra) fica dentro do palco,
      // para o piso laranja continuar sem emenda até a próxima seção
      const s = Math.min((vw * 1.04) / SRC_W, (vh - hh - 6) / (0.95 * SRC_H));
      fw = SRC_W * s; fh = SRC_H * s;
      x = (vw - fw) / 2;
      yEnd = Math.max(hh - 0.05 * fh, vh - fh - 2);
      yStart = Math.max(yEnd, Math.min(0.17 * vw, vh - 0.62 * fh)); // composição do Figma no início
    } else {
      // Mobile: título, texto e CTA em cima; máquina ocupando o espaço restante
      const sTop = stage.getBoundingClientRect().top;
      const contentBottom = heroAside.getBoundingClientRect().bottom - sTop + 6;
      const fhMax = (vh - contentBottom) / 0.9;
      fw = Math.max(vw * 1.02, Math.min(vw * 1.22, fhMax * 16 / 9));
      fh = fw * 9 / 16;
      x = vw * 0.5 - 0.5 * fw;
      const y = Math.max(contentBottom - 0.05 * fh, contentBottom + (vh - contentBottom - 0.9 * fh) * 0.42 - 0.05 * fh);
      yStart = yEnd = y;
    }
    geo = { vw, vh: ch, fw, fh, x, yStart, yEnd };
    lastKey = '';
  }

  function heroProgress() {
    const rect = track.getBoundingClientRect();
    const total = track.offsetHeight - stage.offsetHeight;
    return clamp(-rect.top / (total || 1));
  }

  function drawFrame(img, x, y, w, h) {
    const { vw, vh } = geo;
    const iw = img.naturalWidth, ih = img.naturalHeight;
    // Fundo azul acima do quadro e laterais esticando as bordas
    if (y > 0) ctx.drawImage(img, 0, 0, iw, 1, 0, 0, vw, y + 1);
    if (x > 0) ctx.drawImage(img, 0, 0, 1, ih, 0, y, x + 1, h);
    if (x + w < vw) ctx.drawImage(img, iw - 1, 0, 1, ih, x + w - 1, y, vw - (x + w) + 1, h);

    // Piso laranja uniforme abaixo do quadro
    const bottom = y + h;
    if (bottom < vh) {
      const floor = ctx.createLinearGradient(0, 0, vw, 0);
      FLOOR_STOPS.forEach(([o, c]) => floor.addColorStop(o, c));
      ctx.fillStyle = floor;
      ctx.fillRect(0, bottom - 1, vw, vh - bottom + 1);
    }
    ctx.drawImage(img, x, y, w, h);

    // A sombra continua abaixo do quadro (última linha esticada) e se dissolve no piso
    if (bottom < vh) {
      const L = Math.max(vh - bottom, h * 0.14);
      const steps = 40;
      for (let i = 0; i < steps; i++) {
        const t = i / steps;
        ctx.globalAlpha = 1 - t * t * (3 - 2 * t);
        const sy = bottom - 1 + (L * i) / steps, sh = L / steps + 1;
        ctx.drawImage(img, 0, ih - 3, iw, 1, x, sy, w, sh);
        if (x > 0) ctx.drawImage(img, 0, ih - 3, 1, 1, 0, sy, x + 1, sh);
        if (x + w < vw) ctx.drawImage(img, iw - 1, ih - 3, 1, 1, x + w - 1, sy, vw - (x + w) + 1, sh);
      }
      ctx.globalAlpha = 1;
    }
  }

  function render() {
    ticking = false;
    if (!geo) layout();
    const p = heroProgress();
    const desktop = mqDesktop.matches;

    // 0 → 18%: quadro sobe e textos saem · 12% → 92%: vídeo explode a máquina
    const move = easeInOut(clamp(p / 0.18));
    const y = lerp(geo.yStart, geo.yEnd, move);
    const vp = clamp((p - (desktop ? 0.12 : 0.06)) / (desktop ? 0.8 : 0.84));
    const idx = Math.round(vp * (FRAME_COUNT - 1));

    const key = `${idx}|${y.toFixed(1)}|${loaded[idx]}`;
    if (key !== lastKey) {
      const img = nearestLoaded(idx);
      if (img) { drawFrame(img, geo.x, y, geo.fw, geo.fh); lastKey = key; }
    }

    wordmark.style.top = `${y + 0.627 * geo.fh}px`;
    wordmark.style.opacity = String(1 - clamp((p - 0.14) / 0.22));
    const o = desktop ? String(1 - clamp((p - 0.02) / 0.14)) : '';
    heroTitle.style.opacity = o;
    heroAside.style.opacity = o;
    heroAside.style.visibility = o === '0' ? 'hidden' : '';
  }

  function requestDraw() {
    if (!ticking) { ticking = true; requestAnimationFrame(render); }
  }

  if (hero && canvas) {
    preload();
    window.addEventListener('scroll', requestDraw, { passive: true });
    let rT;
    const onResize = () => { clearTimeout(rT); rT = setTimeout(() => { layout(); requestDraw(); }, 80); };
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { layout(); requestDraw(); });
    layout();
    requestDraw();
  }

  /* ------------------------------------------------------------
     UNIDADES: acordeão + pinos do mapa
     ------------------------------------------------------------ */
  const accItems = $$('.acc__item');
  const pins = $$('.pin');
  function openUnit(id, toggle = true) {
    accItems.forEach((item) => {
      const willOpen = item.id === id ? (toggle ? !item.classList.contains('is-open') : true) : false;
      item.classList.toggle('is-open', willOpen);
      $('.acc__head', item).setAttribute('aria-expanded', String(willOpen));
    });
    const openId = (accItems.find((i) => i.classList.contains('is-open')) || {}).id;
    pins.forEach((p) => p.classList.toggle('is-active', p.dataset.unit === openId));
  }
  accItems.forEach((item) => $('.acc__head', item).addEventListener('click', () => openUnit(item.id)));
  pins.forEach((pin) => pin.addEventListener('click', () => {
    openUnit(pin.dataset.unit, false);
    if (!mqDesktop.matches) document.getElementById(pin.dataset.unit).scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'center' });
  }));

  /* ------------------------------------------------------------
     Reveal, vídeo de fundo e modal
     ------------------------------------------------------------ */
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => { if (en.isIntersecting) { en.target.classList.add('is-in'); io.unobserve(en.target); } });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    $$('.reveal').forEach((el) => io.observe(el));

    // Vídeos de fundo em loop (porte ideal e Hitachi): tocam só quando visíveis
    if (!reduceMotion) {
      const vio = new IntersectionObserver((entries) => {
        entries.forEach((en) => {
          const v = en.target;
          if (en.isIntersecting) { v.preload = 'auto'; v.play().catch(() => {}); }
          else v.pause();
        });
      }, { threshold: 0.1 });
      $$('.porte__bg, .brand__video').forEach((v) => vio.observe(v));
    }
  } else {
    $$('.reveal').forEach((el) => el.classList.add('is-in'));
  }

  const modal = $('#vmodal');
  const modalVideo = $('.vmodal__video');
  $$('[data-video]').forEach((btn) => btn.addEventListener('click', () => {
    modalVideo.src = btn.dataset.video;
    if (typeof modal.showModal === 'function') modal.showModal(); else modal.setAttribute('open', '');
    modalVideo.play().catch(() => {});
  }));
  const closeModal = () => { modalVideo.pause(); modalVideo.removeAttribute('src'); modalVideo.load(); modal.close ? modal.close() : modal.removeAttribute('open'); };
  $('.vmodal__close').addEventListener('click', closeModal);
  modal.addEventListener('click', (e) => { if (e.target === modal) closeModal(); });
  modal.addEventListener('cancel', () => { modalVideo.pause(); });
})();
