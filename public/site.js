'use strict';
(async function () {
  const $ = (id) => document.getElementById(id);
  const ARROW = 'M4 12h15M13 6l6 6-6 6';
  const PLUS = 'M12 4v16M4 12h16';
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let C = JSON.parse($('content-data').textContent || '{}');
  if (!C.hero) {
    try { C = await (await fetch('/api/content')).json(); } catch { return; }
  }

  const read = (path) => path.split('.').reduce((o, k) => (o == null ? o : o[k]), C);

  function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function icon(d) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'ico');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    p.setAttribute('d', d);
    svg.append(p);
    return svg;
  }
  function iconButton(cls, label, d) {
    const b = el('button', cls);
    b.type = 'button';
    b.setAttribute('aria-label', label);
    b.append(icon(d));
    return b;
  }
  const CLOSE = 'M5 5l14 14M19 5 5 19';
  const PREV = 'M15 5l-7 7 7 7';
  const NEXT = 'M9 5l7 7-7 7';

  // foto ampliada, com anterior e seguinte; abre por cima do álbum.
  // Quando a foto tem o antes, um botão por baixo troca entre antes e depois.
  function makePhotoViewer(list) {
    const dialog = el('dialog', 'works-view');
    dialog.setAttribute('aria-label', 'Foto ampliada');
    const frame = el('div', 'works-frame');
    const pic = el('div', 'works-pic');
    const img = el('img');
    const tag = el('span', 'works-tag', 'Antes');
    pic.append(img, tag);
    const swap = el('button', 'btn btn-ghost works-swap');
    swap.type = 'button';
    frame.append(pic, swap);
    const count = el('p', 'works-count');
    const close = iconButton('works-close', 'Fechar', CLOSE);
    const prev = iconButton('works-step works-prev', 'Foto anterior', PREV);
    const next = iconButton('works-step works-next', 'Foto seguinte', NEXT);
    dialog.append(frame, count, prev, next, close);
    document.body.append(dialog);
    let at = 0;
    let seq = [...list.keys()];
    let early = false;
    const paint = () => {
      const photo = list[seq[at]];
      const side = early && photo.before ? photo.before : photo;
      img.src = side.full;
      img.alt = side.alt;
      tag.hidden = side === photo;
      swap.hidden = !photo.before;
      swap.textContent = early ? 'Ver depois' : 'Ver antes';
      frame.classList.toggle('has-swap', !!photo.before);
    };
    const show = (i) => {
      at = (i + seq.length) % seq.length;
      early = false;
      paint();
      count.textContent = `${at + 1} de ${seq.length}`;
    };
    swap.addEventListener('click', () => { early = !early; paint(); });
    close.addEventListener('click', () => dialog.close());
    prev.addEventListener('click', () => show(at - 1));
    next.addEventListener('click', () => show(at + 1));
    dialog.addEventListener('click', (e) => { if (e.target === dialog || e.target === frame) dialog.close(); });
    dialog.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft') show(at - 1);
      if (e.key === 'ArrowRight') show(at + 1);
    });
    let x0 = null;
    img.addEventListener('pointerdown', (e) => { x0 = e.clientX; });
    img.addEventListener('pointerup', (e) => {
      if (x0 !== null && Math.abs(e.clientX - x0) > 40) show(at + (e.clientX < x0 ? 1 : -1));
      x0 = null;
    });
    // order: a sequência de índices que anterior e seguinte percorrem
    return (i, order) => {
      seq = order || [...list.keys()];
      show(Math.max(0, seq.indexOf(i)));
      if (!dialog.open) dialog.showModal();
    };
  }

  // "Ver mais": todas as fotos pela ordem da lista e, à parte, os vídeos
  function makeAlbum(list, videos, view) {
    const dialog = el('dialog', 'album');
    dialog.setAttribute('aria-labelledby', 'albumTitle');
    const head = el('div', 'album-head');
    const title = el('h2', 'album-title', C.gallery.title || 'Trabalhos');
    title.id = 'albumTitle';
    const close = iconButton('works-close album-close', 'Fechar', CLOSE);
    const counts = [`${list.length} fotos`];
    if (videos.length) counts.push(`${videos.length} ${videos.length === 1 ? 'vídeo' : 'vídeos'}`);
    head.append(title, el('p', 'album-count', counts.join(' · ')), close);
    dialog.append(head);
    const part = (name) => {
      const box = el('section', 'album-part');
      const h = el('h3', 'album-sub', name);
      const grid = el('div', 'album-grid');
      box.append(h, grid);
      dialog.append(box);
      return grid;
    };
    const photos = list.length ? part('Fotos') : null;
    const clips = videos.length ? part('Vídeos') : null;
    const playing = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (e.isIntersecting) e.target.play().catch(() => {});
        else e.target.pause();
      }
    }, { root: dialog, threshold: 0.4 });
    let filled = false;
    const fill = () => {
      if (filled) return;
      filled = true;
      const order = [...list.keys()];
      if (photos) photos.append(...order.map((i) => {
        const btn = el('button', 'gallery-shot');
        btn.type = 'button';
        btn.setAttribute('aria-label', `${C.gallery.open || 'Ver foto'}: ${list[i].alt}`);
        const img = el('img');
        img.src = list[i].src;
        img.alt = '';
        img.loading = 'lazy';
        img.decoding = 'async';
        btn.append(img);
        if (list[i].before) btn.append(el('span', 'shot-tag', 'Antes e depois'));
        btn.addEventListener('click', () => view(i, order));
        return btn;
      }));
      if (clips) clips.append(...videos.map((v) => {
        const video = el('video', 'gallery-clip');
        video.src = v.src;
        if (v.poster) video.poster = v.poster;
        video.muted = true;
        video.loop = true;
        video.playsInline = true;
        video.preload = 'none';
        video.setAttribute('aria-label', v.alt || 'Vídeo de um trabalho');
        if (reduceMotion) video.controls = true;
        else playing.observe(video);
        return video;
      }));
    };
    close.addEventListener('click', () => dialog.close());
    document.body.append(dialog);
    dialog.addEventListener('close', () => {
      document.documentElement.classList.remove('is-locked');
      dialog.querySelectorAll('video').forEach((v) => v.pause());
    });
    return () => {
      fill();
      dialog.showModal();
      dialog.scrollTop = 0;
      document.documentElement.classList.add('is-locked');
    };
  }

  // ---------- texto e imagens editáveis ----------
  document.querySelectorAll('[data-c]').forEach((n) => {
    const v = read(n.dataset.c);
    if (typeof v === 'string') n.textContent = v;
  });
  document.querySelectorAll('[data-c-src]').forEach((n) => {
    const v = read(n.dataset.cSrc);
    if (n.id === 'heroPortrait' && v === '') { n.hidden = true; return; }
    if (typeof v === 'string' && v && n.getAttribute('src') !== v) {
      n.removeAttribute('srcset');
      n.removeAttribute('sizes');
      n.src = v;
    }
  });
  document.querySelectorAll('[data-c-alt]').forEach((n) => {
    const v = read(n.dataset.cAlt);
    if (typeof v === 'string') n.alt = v;
  });

  // a última palavra do lema leva o sublinhado no telemóvel
  const heroTag = document.querySelector('.h-tag');
  const heroTagText = heroTag.textContent.trim();
  const heroTagCut = heroTagText.search(/\S+$/);
  if (heroTagCut > 0) heroTag.replaceChildren(heroTagText.slice(0, heroTagCut), el('span', 'h-tag-last', heroTagText.slice(heroTagCut)));

  const heroList = $('heroServices');
  heroList.replaceChildren(...(C.hero.services || []).map((s) => el('li', '', s)));

  // ---------- portas homens / mulheres ----------
  const DOORS = ['homens', 'mulheres'];
  $('doorsRow').append(...DOORS.map((key) => {
    const d = C.doors[key];
    const door = el('article', `door ${key === 'homens' ? 'door-h' : 'door-m'}`);
    door.append(el('h3', 'door-word', d.word), el('p', 'door-text', d.text));
    const ul = el('ul', 'door-list');
    for (const s of d.services || []) {
      const li = el('li');
      li.append(el('span', '', s.name));
      if (s.price) li.append(el('span', 'price', s.price));
      ul.append(li);
    }
    const cta = el('a', 'btn btn-ghost door-cta');
    cta.href = '#agendar';
    cta.dataset.book = '';
    cta.append(el('span', '', d.cta), icon(ARROW));
    door.append(ul, cta);
    return door;
  }));

  // ---------- equipa ----------
  // um nome entre parênteses retos é um marcador por preencher, não uma pessoa
  const isReal = (s) => Boolean(s) && !String(s).startsWith('[');
  const members = (C.team.members || []).filter((m) => m.photo || m.name || m.role);
  if (C.team.visible === false || !members.length) {
    $('equipa').hidden = true;
    document.querySelectorAll('[data-nav="team"]').forEach((n) => { n.hidden = true; });
  } else {
    $('teamPeople').append(...members.map((m) => {
      const f = el('figure', 'member');
      const name = isReal(m.name) ? m.name : '';
      const role = isReal(m.role) ? m.role : '';
      if (m.photo) {
        const img = el('img');
        img.src = m.photo;
        img.alt = name ? `Retrato de ${name}` : `Retrato da equipa da Royal Lion Studio${role ? `: ${role}` : ''}`;
        img.loading = 'lazy';
        f.append(img);
      } else {
        // lugar à espera da fotografia
        const empty = el('div', 'member-empty');
        const star = el('img');
        star.src = '/img/asterisk.png';
        star.alt = '';
        star.loading = 'lazy';
        empty.append(star);
        f.append(empty);
      }
      if (name || role) {
        const cap = el('figcaption');
        if (name) cap.append(el('p', 'member-name', name));
        if (role) cap.append(el('p', name ? 'member-role' : 'member-name', role));
        f.append(cap);
      }
      return f;
    }));
  }

  // ---------- trabalhos ----------
  // sem fotos, a secção mostra lugares à espera; nunca imagens que não sejam da casa
  const WORK_ALT = 'Trabalho da Royal Lion Studio';
  // as primeiras fotos da lista vão para a animação; o "Ver mais" mostra todas
  const HOME_MAX = 24;
  // a versão grande só vale enquanto corresponder à pequena (o painel troca só o src)
  const bigOf = (g) => (g.full && g.src.replace(/-480(\.\w+)$/, '$1') === g.full ? g.full : g.src);
  const images = (C.gallery.images || []).filter((g) => g.src)
    .map((g) => ({
      src: g.src,
      full: bigOf(g),
      alt: g.alt || WORK_ALT,
      before: g.before && g.before.full && g.full === bigOf(g) ? { full: g.before.full, alt: g.before.alt || 'Antes' } : null,
    }));
  const videos = (C.gallery.videos || []).filter((v) => v.src);
  const home = images.slice(0, HOME_MAX);
  if (C.gallery.visible !== false) {
    const section = $('trabalhos');
    section.hidden = false;
    section.classList.toggle('is-empty', !images.length);
    const line = images.length ? C.gallery.text : C.gallery.pending;
    if (isReal(line)) {
      $('galleryText').textContent = line;
      $('galleryText').hidden = false;
    }
    const viewer = images.length ? makePhotoViewer(images) : null;
    const album = images.length > home.length || videos.length ? makeAlbum(images, videos, viewer) : null;
    if (album) {
      $('worksMore').hidden = false;
      $('worksMore').addEventListener('click', album);
    }
    let animated = false;
    if (!reduceMotion && typeof window.mountWorks === 'function') {
      try {
        window.mountWorks({
          section, stage: $('worksStage'), layer: $('worksCards'), head: $('worksHead'), title: $('galleryTitle'),
          text: $('worksExtra'), bar: $('bar'), dock: $('dock'),
          images: home,
          view: viewer ? (photo) => viewer(images.indexOf(photo)) : null,
          openLabel: C.gallery.open || 'Ver foto',
        });
        animated = true;
      } catch { /* fica a grelha simples */ }
    }
    if (!animated) {
      section.classList.add('is-static');
      $('galleryGrid').append(...home.map((g, i) => {
        const btn = el('button', 'gallery-shot');
        btn.type = 'button';
        btn.setAttribute('aria-label', `${C.gallery.open || 'Ver foto'}: ${g.alt}`);
        const img = el('img');
        img.src = g.src;
        img.alt = '';
        img.loading = 'lazy';
        btn.append(img);
        btn.addEventListener('click', () => viewer(i));
        return btn;
      }));
      if (album) $('worksMoreStatic').append($('worksMore'));
    }
  } else {
    document.querySelectorAll('[data-nav="works"]').forEach((n) => { n.hidden = true; });
  }

  // "há 3 meses", contado a partir da data para não ficar desatualizado
  function timeAgo(date) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date || '');
    if (!m) return '';
    const from = new Date(+m[1], m[2] - 1, +m[3]);
    const now = new Date();
    const days = Math.floor((now - from) / 864e5);
    if (days < 0) return '';
    const months = (now.getFullYear() - from.getFullYear()) * 12 + now.getMonth() - from.getMonth() - (now.getDate() < from.getDate() ? 1 : 0);
    const years = Math.floor(months / 12);
    if (years) return years === 1 ? 'há um ano' : `há ${years} anos`;
    if (months > 0) return months === 1 ? 'há um mês' : `há ${months} meses`;
    const weeks = Math.floor(days / 7);
    if (weeks) return weeks === 1 ? 'há uma semana' : `há ${weeks} semanas`;
    if (!days) return 'hoje';
    return days === 1 ? 'há um dia' : `há ${days} dias`;
  }

  // colunas de opiniões a subir, cada uma à sua velocidade; o rato abranda-as
  function mountQuoteWall(list, items, make) {
    const SPEEDS = [30, 42, 35]; // píxeis por segundo
    const wide = window.matchMedia('(min-width: 1000px)');
    const medium = window.matchMedia('(min-width: 640px)');
    let watch = null;
    const build = () => {
      if (watch) watch.disconnect();
      const cols = wide.matches ? 3 : medium.matches ? 2 : 1;
      // com poucas opiniões, cada coluna leva todas e começa numa diferente
      const split = items.length >= cols * 3;
      list.classList.toggle('is-tall', split && items.length >= 9);
      const tracks = Array.from({ length: cols }, (_, c) => {
        const own = split
          ? items.filter((_q, i) => i % cols === c)
          : items.map((_q, i) => items[(i + c) % items.length]);
        const col = el('div', 'quotes-col');
        const track = el('div', 'quotes-track');
        const first = el('div', 'quotes-set');
        first.append(...own.map(make));
        track.append(first);
        col.append(track);
        // os leitores de ecrã leem cada opinião uma só vez
        if (!split && c > 0) col.setAttribute('aria-hidden', 'true');
        return { col, track, first, own, speed: SPEEDS[c] };
      });
      list.replaceChildren(...tracks.map((t) => t.col));
      const measure = () => tracks.forEach((t) => {
        const unit = t.first.offsetHeight;
        if (!unit) return;
        // cópias que cheguem para nunca se ver o fim da coluna
        const need = 1 + Math.ceil(list.clientHeight / unit);
        while (t.track.children.length < need) {
          const copy = t.first.cloneNode(true);
          copy.setAttribute('aria-hidden', 'true');
          t.track.append(copy);
        }
        t.track.style.setProperty('--unit', `${-unit}px`);
        t.track.style.setProperty('--time', `${(unit / t.speed).toFixed(2)}s`);
      });
      measure();
      watch = new ResizeObserver(measure);
      watch.observe(list);
      tracks.forEach((t) => {
        watch.observe(t.first);
        const pace = (rate) => t.track.getAnimations().forEach((a) => a.updatePlaybackRate(rate));
        t.col.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') pace(0.5); });
        t.col.addEventListener('pointerleave', () => pace(1));
      });
    };
    build();
    wide.addEventListener('change', build);
    medium.addEventListener('change', build);
  }

  // ---------- opiniões: só aparecem com conteúdo ----------
  const quotes = (C.testimonials.items || []).filter((q) => q.text);
  const rating = parseFloat(String(C.testimonials.rating || '').replace(',', '.'));
  if (C.testimonials.visible !== false && (quotes.length || rating > 0)) {
    $('opinioes').hidden = false;
    if (rating > 0) {
      const stars = el('span', 'stars');
      stars.setAttribute('aria-hidden', 'true');
      stars.style.setProperty('--fill', `${Math.min(100, rating * 20)}%`);
      const note = el('strong', '', C.testimonials.rating);
      note.append(el('span', 'sr', ' em 5 estrelas'));
      $('quotesRate').append(note, stars, el('span', '', C.testimonials.count || ''));
      $('quotesRate').hidden = false;
    }
    if (/^https:\/\//i.test(C.testimonials.url || '')) {
      $('quotesMore').href = C.testimonials.url;
      $('quotesMore').hidden = false;
    }
    const makeQuote = (q) => {
      const f = el('figure', 'quote');
      const b = el('blockquote');
      b.append(el('p', '', q.text));
      f.append(b);
      if (q.name) {
        const by = el('figcaption');
        const face = el('span', 'quote-face', q.name.trim().charAt(0).toUpperCase());
        face.setAttribute('aria-hidden', 'true');
        const who = el('span', 'quote-who');
        who.append(el('cite', '', q.name));
        const when = [timeAgo(q.date), q.note].filter(Boolean).join(', ');
        if (when) who.append(el('span', '', when));
        by.append(face, who);
        f.append(by);
      }
      return f;
    };
    // uma só opinião fica em destaque, ao centro; com mais, sobem em colunas sem fim
    const list = $('quotesList');
    if (quotes.length < 2 || reduceMotion) {
      list.classList.toggle('is-single', quotes.length === 1);
      list.append(...quotes.map(makeQuote));
    } else {
      list.classList.add('is-wall');
      mountQuoteWall(list, quotes, makeQuote);
    }
  }

  // ---------- perguntas ----------
  const faqs = (C.faq.items || []).filter((f) => f.q);
  if (C.faq.visible === false || !faqs.length) {
    $('perguntas').hidden = true;
  } else {
    $('faqList').append(...faqs.map((f) => {
      const d = el('details');
      const s = el('summary');
      s.append(el('span', '', f.q), icon(PLUS));
      d.append(s, el('p', '', f.a));
      return d;
    }));
  }

  // ---------- contacto ----------
  const contact = C.contact;
  if (contact.mapsUrl) $('mapsLink').href = contact.mapsUrl; else $('mapsLink').hidden = true;
  if (/^https:\/\/www\.google\.com\/maps/i.test(contact.mapEmbed || '')) {
    // o mapa do Google só carrega quando o cartão abre
    const box = $('mapBox');
    const frame = $('mapFrame');
    const face = $('mapFace');
    const close = $('mapClose');
    const DRAW_MS = reduceMotion ? 0 : 900;
    let loaded = false;
    let openedAt = 0;
    let timer = 0;
    const reveal = () => {
      clearTimeout(timer);
      if (!loaded || box.dataset.open !== 'true') return;
      timer = setTimeout(() => { box.dataset.ready = 'true'; }, Math.max(0, DRAW_MS - (performance.now() - openedAt)));
    };
    frame.addEventListener('load', () => { if (frame.getAttribute('src')) { loaded = true; reveal(); } });
    const setOpen = (open) => {
      clearTimeout(timer);
      box.dataset.open = String(open);
      face.setAttribute('aria-expanded', String(open));
      face.inert = open;
      if (open) {
        openedAt = performance.now();
        box.style.setProperty('--rx', '0deg');
        box.style.setProperty('--ry', '0deg');
        if (!frame.getAttribute('src')) frame.src = contact.mapEmbed;
        reveal();
        close.focus({ preventScroll: true });
        setTimeout(() => box.scrollIntoView({ block: 'nearest', behavior: reduceMotion ? 'auto' : 'smooth' }), reduceMotion ? 0 : 560);
      } else {
        delete box.dataset.ready;
        face.focus({ preventScroll: true });
      }
    };
    face.addEventListener('click', () => setOpen(true));
    close.addEventListener('click', () => setOpen(false));
    box.addEventListener('keydown', (e) => { if (e.key === 'Escape' && box.dataset.open === 'true') setOpen(false); });
    if (!reduceMotion && window.matchMedia('(pointer: fine)').matches) {
      box.addEventListener('pointermove', (e) => {
        if (box.dataset.open === 'true') return;
        const r = box.getBoundingClientRect();
        box.style.setProperty('--ry', (((e.clientX - r.left) / r.width - .5) * 8).toFixed(2) + 'deg');
        box.style.setProperty('--rx', ((.5 - (e.clientY - r.top) / r.height) * 8).toFixed(2) + 'deg');
      });
      box.addEventListener('pointerleave', () => {
        box.style.setProperty('--rx', '0deg');
        box.style.setProperty('--ry', '0deg');
      });
    }
    box.hidden = false;
  }
  const reach = [];
  const phoneDigits = (s) => String(s || '').replace(/[^\d+]/g, '');
  if (contact.phone) {
    const digits = phoneDigits(contact.phone);
    reach.push({ href: 'tel:' + (/^\d{9}$/.test(digits) ? '+351' + digits : digits), label: contact.phone });
  }
  if (contact.email) reach.push({ href: 'mailto:' + contact.email, label: contact.email });
  if (contact.whatsapp) reach.push({ href: 'https://wa.me/' + phoneDigits(contact.whatsapp).replace('+', ''), label: 'WhatsApp' });
  if (contact.instagram) {
    const handle = contact.instagram.replace(/^.*instagram\.com\//, '').replace(/^@/, '').replace(/\/.*$/, '');
    reach.push({ href: 'https://instagram.com/' + handle, label: '@' + handle });
  }
  const external = (a, href) => {
    if (!/^(tel|mailto):/.test(href)) { a.target = '_blank'; a.rel = 'noopener'; }
  };
  // sem contacto preenchido, aparece o aviso do painel; vazio ou entre [ ], nada aparece
  const reachList = reach.length
    ? reach.map(({ href, label }) => {
      const li = el('li');
      const a = el('a', '', label);
      a.href = href;
      external(a, href);
      li.append(a);
      return li;
    })
    : isReal(contact.reachPlaceholder) ? [el('li', 'is-placeholder', contact.reachPlaceholder)] : [];
  $('contactReach').hidden = !reachList.length;
  $('reachList').append(...reachList);

  // ---------- marcação ----------
  const STEP_ICONS = [
    'M6 3a3 3 0 1 0 0 6 3 3 0 0 0 0-6ZM6 15a3 3 0 1 0 0 6 3 3 0 0 0 0-6ZM20 4 8.12 15.88M14.47 14.48 20 20M8.12 8.12 12 12',
    'M8 2v4M16 2v4M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2ZM3 10h18',
    'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20ZM12 6v6l4 2',
  ];
  const steps = (C.booking.steps || []).filter((s) => s.title);
  $('bookSteps').hidden = !steps.length;
  $('bookStepsList').append(...steps.map((s, i) => {
    const li = el('li');
    const tile = el('span', 'step-ico');
    tile.append(icon(STEP_ICONS[i % STEP_ICONS.length]));
    const body = el('div');
    body.append(el('p', 'step-name', `${String(i + 1).padStart(2, '0')} — ${s.title}`));
    if (s.text) body.append(el('p', 'step-text', s.text));
    li.append(tile, body);
    return li;
  }));

  // sem página de marcação, os botões ficam nos cartões de localização e marcação
  const bookUrl = C.booking.pageUrl || '';
  if (/^(\/(?!\/)|https:\/\/)/i.test(bookUrl)) {
    document.querySelectorAll('[data-book]').forEach((a) => { a.href = bookUrl; });
  }

  // ---------- rodapé ----------
  if (/^https:\/\//i.test(C.nav.complaintsUrl || '')) $('complaintsLink').href = C.nav.complaintsUrl;

  // ---------- palavra líquida no hero ----------
  // qualquer falha deixa a imagem original, que já lá está
  if (!reduceMotion && C.hero.image === '/img/hero-word.webp' && typeof window.mountLiquidWord === 'function') {
    window.mountLiquidWord($('heroPlate')).catch(() => {});
  }

  // ---------- doca ----------
  const dock = $('dock');
  let pastHero = false;
  let inBook = false;
  const syncDock = () => dock.classList.toggle('on', pastHero && !inBook);
  new IntersectionObserver(([e]) => {
    pastHero = !e.isIntersecting;
    syncDock();
  }, { rootMargin: '-40% 0px 0px 0px' }).observe($('inicio'));
  new IntersectionObserver(([e]) => { inBook = e.isIntersecting; syncDock(); }).observe($('agendar'));
  // com o telemóvel deitado, o styles.css esconde a doca enquanto as fotos estão no ecrã
  new IntersectionObserver(([e]) => { dock.classList.toggle('over-works', e.isIntersecting); }, { rootMargin: '-45% 0px' }).observe($('trabalhos'));

  // ---------- entrada das secções, a mesma da equipa ----------
  // o título desce, o conteúdo sobe em sequência
  // só o script esconde, por isso sem ele tudo fica visível
  if (!reduceMotion && 'IntersectionObserver' in window) {
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        e.target.classList.add('in');
        io.unobserve(e.target);
        // o atraso é só da entrada: sem isto, o hover dos cartões ficava atrasado
        setTimeout(() => { e.target.style.transitionDelay = ''; }, 1200);
      }
    }, { threshold: 0.15 });
    const riseHead = (selector) => document.querySelectorAll(selector).forEach((h) => {
      h.classList.add('rv', 'rv-down');
      io.observe(h);
    });
    const riseItems = (selector) => document.querySelectorAll(selector).forEach((el, i) => {
      el.classList.add('rv');
      // limitado, para os últimos de uma lista longa não chegarem tarde
      el.style.transitionDelay = `${Math.min(i, 5) * 0.1}s`;
      io.observe(el);
    });
    riseHead('.doors-head, #teamHead, #quotesHead, .faq-head');
    riseItems('#doorsRow .door');
    riseItems('#teamPeople .member');
    riseItems('#quotesList:not(.is-wall) .quote, #quotesList.is-wall, #quotesMore');
    riseItems('#agendar .panel');
    riseItems('#faqList details');
    riseItems('.foot');
    // a galeria animada já tem a sua própria entrada: isto é só para a versão estática
    riseHead('.works.is-static .works-head');
    riseItems('.works.is-static #galleryGrid > *');

    // o pincel do hero pinta-se quando aparece
    const wipeIo = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        e.target.classList.add('wipe');
        wipeIo.unobserve(e.target);
      }
    }, { threshold: 0.6 });
    document.querySelectorAll('.brush').forEach((b) => wipeIo.observe(b));
  }

})();
