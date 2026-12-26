'use strict';
// Trabalhos: os cartões espalham-se, formam uma linha e um círculo à volta do título;
// o scroll abre o círculo num arco que percorre as fotos. O scroll da página nunca é retido.
// No telemóvel não há círculo: o arco já está aberto e o scroll só passa as fotos.
(function () {
  const MORPH_END = 0.22;
  const TO_LINE_MS = 300;
  const TO_CIRCLE_MS = 1500;
  const INTRO_END_MS = 2700;
  const SVG_NS = 'http://www.w3.org/2000/svg';

  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const rad = (d) => (d * Math.PI) / 180;
  const deg = (r) => (r * 180) / Math.PI;

  function spring(s, key, velKey, target, k, d, dt) {
    s[velKey] += (k * (target - s[key]) - d * s[velKey]) * dt;
    s[key] += s[velKey] * dt;
    if (Math.abs(target - s[key]) < 0.01 && Math.abs(s[velKey]) < 0.01) {
      s[key] = target;
      s[velKey] = 0;
      return true;
    }
    return false;
  }

  // telemóvel deitado: o mesmo corte do styles.css
  const SHORT = window.matchMedia('(orientation: landscape) and (max-height: 499px)');

  // ponto de um anel de cantos redondos com meia-largura a e meia-altura b;
  // u vai de 0 a 1 no sentido dos ponteiros, a partir do topo
  function ringPoint(a, b, u) {
    const r = Math.min(a, b);
    const lx = a - r;
    const ly = b - r;
    const q = (Math.PI * r) / 2;
    let s = u * 4 * (q + lx + ly);
    const legs = [
      [lx, (d) => [d, -b, 0]],
      [q, (d) => [lx + r * Math.sin(d / r), -ly - r * Math.cos(d / r), deg(d / r)]],
      [2 * ly, (d) => [a, d - ly, 90]],
      [q, (d) => [lx + r * Math.cos(d / r), ly + r * Math.sin(d / r), 90 + deg(d / r)]],
      [2 * lx, (d) => [lx - d, b, 180]],
      [q, (d) => [-lx - r * Math.sin(d / r), ly + r * Math.cos(d / r), 180 + deg(d / r)]],
      [2 * ly, (d) => [-a, ly - d, 270]],
      [q, (d) => [-lx - r * Math.cos(d / r), -ly - r * Math.sin(d / r), 270 + deg(d / r)]],
      [lx, (d) => [d - lx, -b, 360]],
    ];
    for (const [len, at] of legs) {
      if (s <= len) return at(s);
      s -= len;
    }
    return [0, -b, 360];
  }

  function makeViewer() {
    const dialog = document.createElement('dialog');
    dialog.className = 'works-view';
    const img = document.createElement('img');
    img.alt = '';
    const close = document.createElement('button');
    close.className = 'works-close';
    close.type = 'button';
    close.setAttribute('aria-label', 'Fechar');
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('class', 'ico');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', 'M5 5l14 14M19 5 5 19');
    svg.append(path);
    close.append(svg);
    dialog.append(img, close);
    close.addEventListener('click', () => dialog.close());
    dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });
    document.body.append(dialog);
    return (photo) => {
      img.src = photo.src;
      img.alt = photo.alt;
      dialog.showModal();
    };
  }

  function makeCard(photo, isOriginal, openLabel, view) {
    const face = document.createElement('span');
    face.className = 'work-face work-front';
    const img = document.createElement('img');
    img.alt = '';
    img.decoding = 'async';
    face.append(img);

    if (!photo) {
      const box = document.createElement('div');
      box.className = 'work-card';
      box.setAttribute('aria-hidden', 'true');
      const flip = document.createElement('span');
      flip.className = 'work-flip';
      img.className = 'work-star';
      flip.append(face);
      box.append(flip);
      return { node: box, img, src: '/img/asterisk.png' };
    }

    const btn = document.createElement('button');
    btn.className = 'work-card';
    btn.type = 'button';
    btn.setAttribute('aria-label', `${openLabel}: ${photo.alt}`);
    if (!isOriginal) {
      btn.setAttribute('aria-hidden', 'true');
      btn.tabIndex = -1;
    }
    const flip = document.createElement('span');
    flip.className = 'work-flip';
    const back = document.createElement('span');
    back.className = 'work-face work-back';
    back.textContent = openLabel;
    flip.append(face, back);
    btn.append(flip);
    btn.addEventListener('click', () => view(photo));
    return { node: btn, img, src: photo.src };
  }

  window.mountWorks = function mountWorks({ section, stage, layer, head, title, text, bar, dock, images, openLabel, view: openPhoto }) {
    // no telemóvel e no tablet entram menos fotos, para nenhuma tapar outra
    const isPhone = () => window.innerWidth < 700 || SHORT.matches;
    let phone = isPhone();
    const touch = window.matchMedia('(pointer: coarse)').matches;
    const n = phone ? 12 : touch ? 16 : Math.min(36, Math.max(images.length, 24));
    const view = images.length ? (openPhoto || makeViewer()) : null;

    const cards = [];
    for (let i = 0; i < n; i += 1) {
      const photo = images.length ? images[i % images.length] : null;
      const card = makeCard(photo, i < images.length, openLabel, view);
      Object.assign(card, {
        i,
        rx: Math.random(), ry: Math.random(), rr: Math.random(),
        x: 0, y: 0, r: 0, s: 0.6, o: 0,
        vx: 0, vy: 0, vr: 0, vs: 0, vo: 0,
        side: 'ring', arrived: true, k: 0,
      });
      cards.push(card);
    }
    layer.append(...cards.map((c) => c.node));

    let w = 0; let h = 0; let cardW = 0; let cardH = 0; let circleR = 0; let circleS = 0.3;
    let stepPx = 0; let stepAng = 0; let arcR = 0; let cStart = 0; let cEnd = 0;
    let headFrom = 0; let headTo = 0; let apexY = 0;
    let compact = false; let ringA = 0; let ringB = 0; let midY = 0;

    // o palco tem a altura do ecrã sem as barras do browser; a composição usa só a parte visível
    function measureCompact() {
      const short = SHORT.matches;
      if (!window.visualViewport || window.visualViewport.scale < 1.01) h = Math.min(stage.clientHeight, window.innerHeight);
      const barH = bar.offsetHeight;
      const floor = h - (short ? 0 : dock.offsetHeight);
      midY = (barH + floor) / 2;
      headFrom = midY - title.offsetHeight / 2;
      headTo = barH + (short ? 8 : 16);

      const gap = short ? 12 : 24;
      const roomTop = headTo + head.offsetHeight + gap;
      const room = Math.max(90, floor - gap - roomTop);
      cardH = phone
        ? (short ? room * 0.86 : Math.min(room * 0.7, w * 0.49))
        : Math.min(room * 0.8, w * 0.72, 340);
      cardW = cardH * 0.71;
      apexY = short ? roomTop + cardH / 2 : roomTop + room / 2;

      // arco: a distância conta-se na base dos cartões, onde ficam mais juntos, e nunca dá a volta
      arcR = short ? w * 3.5 : Math.max(w * (phone ? 2.3 : 1.8), h * 0.9);
      const angle = () => 2 * Math.atan((cardW + 12) / 2 / (arcR - cardH / 2));
      while (n * angle() > rad(300)) arcR *= 1.1;
      stepAng = angle();
      stepPx = arcR * stepAng;
      if (phone) return;

      // roda: o maior cartão que cabe no ecrã, à volta do título e sem tocar no vizinho
      const maxX = Math.min(w / 2 - 8, (floor - barH) * 1.5);
      const maxY = Math.min((floor - barH) / 2 - 8, maxX * 1.7);
      // a largura do texto, porque o título ocupa a linha toda
      const words = document.createRange();
      words.selectNodeContents(title);
      const tw = words.getBoundingClientRect().width / 2 + 10;
      const th = title.offsetHeight / 2 + 8;
      let ch = 180;
      for (; ch > 28; ch -= 1) {
        ringA = maxX - ch / 2;
        ringB = maxY - ch / 2;
        const r = Math.min(ringA, ringB);
        const clear = ringA < ringB ? ringA - ch / 2 >= tw : ringB - ch / 2 >= th;
        const space = (2 * Math.PI * r + 4 * Math.abs(ringA - ringB)) / n;
        if (clear && ch * 0.71 <= space * ((r - ch / 2) / r) * 0.94) break;
      }
      circleS = Math.min(1, ch / cardH);
    }

    function measure() {
      w = stage.clientWidth;
      h = stage.clientHeight;
      phone = isPhone();
      compact = phone || touch;
      if (phone) { morph.x = 1; morph.v = 0; }
      if (compact) {
        measureCompact();
      } else {
        cardH = clamp(h * 0.34, 180, 320);
        cardW = cardH * 0.71;
        circleR = Math.min(Math.min(w, h) * 0.35, 350);
        circleS = Math.min(0.5, ((2 * Math.PI * circleR) / n) * 0.8 / cardW);
        stepPx = cardW + 16;
        arcR = Math.min(w, h * 1.5) * 1.1;
        stepAng = 2 * Math.asin(Math.min(1, stepPx / (2 * arcR)));
        headFrom = h / 2 - title.offsetHeight / 2;
        headTo = bar.offsetHeight + 16;
        const headBottom = headTo + head.offsetHeight;
        const floor = h - dock.offsetHeight;
        apexY = Math.max((headBottom + floor) / 2, headBottom + cardH / 2 + 24);
      }
      layer.style.setProperty('--card-w', `${cardW}px`);
      layer.style.setProperty('--card-h', `${cardH}px`);
      // o arco começa e acaba cheio: o centro nunca chega às pontas da fila
      const halfVisible = Math.ceil(w / 2 / stepPx);
      cStart = Math.min(halfVisible, (n - 1) / 2);
      cEnd = Math.max(n - 1 - halfVisible, (n - 1) / 2);
      if (phone) { cStart = 0; cEnd = n - 1; }
    }

    function progress() {
      const rect = section.getBoundingClientRect();
      return clamp(-rect.top / Math.max(1, rect.height - stage.offsetHeight));
    }

    // que parte do scroll abre a roda, e que parte passa as fotos
    const morphAt = (p) => (phone ? 1 : clamp(p / MORPH_END));
    const spinStart = () => (phone ? 0 : MORPH_END);
    const spinAt = (p) => clamp((p - spinStart()) / (1 - spinStart()));

    const morph = { x: 0, v: 0 };
    const spin = { x: 0, v: 0 };
    const mouse = { x: 0, v: 0 };
    let mouseTarget = 0;
    let phase = 'scatter';
    let introDone = false;
    let near = false;
    let started = false;
    let raf = 0;
    let last = 0;
    let focusT = null;

    // a roda abre a partir da foto do topo: as da direita saem para a direita, as da esquerda
    // para a esquerda. As que teriam de atravessar o ecrã apagam-se e reaparecem já no lugar.
    function compactTarget(c, m, t, out) {
      const k = ((c.i - cStart + n * 1.5) % n) - n / 2;
      if (phase === 'line') {
        out.x = w / 2 + k * (cardW * circleS + 8);
        out.y = midY;
        out.r = 0;
        out.s = circleS;
        out.o = 1;
        return;
      }
      const [px, py, pr] = ringPoint(ringA, ringB, (k + n) % n / n);
      const theta = (c.i - lerp(cStart, cEnd, t)) * stepAng;
      const wraps = k < 0 && c.i > cStart;
      const at = wraps ? Number(m >= 0.2) : m;
      out.x = lerp(w / 2 + px, w / 2 + arcR * Math.sin(theta) + mouse.x, at);
      out.y = lerp(midY + py, apexY + arcR * (1 - Math.cos(theta)), at);
      out.r = lerp(k < 0 ? pr - 360 : pr, deg(theta), at);
      // primeiro afastam-se, só depois crescem
      out.s = lerp(circleS, 1, at * at);
      out.o = 1;
      if (!wraps) return;
      const side = at ? 'arc' : 'ring';
      if (c.side !== side) {
        c.side = side;
        c.arrived = false;
        c.o = 0;
        c.vo = 0;
      }
      if (Math.hypot(c.x - out.x, c.y - out.y) < 24) c.arrived = true;
      if (!c.arrived) out.o = 0;
      else out.o = at ? Number(m > 0.9) : clamp(1 - m / 0.1);
    }

    // telemóvel: sempre no arco; antes da entrada, um pouco abaixo e invisível
    function phoneTarget(c, t, out) {
      // a fila dá a volta: começa na primeira foto, com a última à esquerda, e acaba na última
      const at = c.i - t * (n - 1);
      const k = at - n * Math.round(at / n);
      const theta = k * stepAng;
      out.x = w / 2 + arcR * Math.sin(theta);
      out.y = apexY + arcR * (1 - Math.cos(theta)) + (started ? 0 : 60);
      out.r = deg(theta);
      out.s = 1;
      out.o = started ? 1 : 0;
      // ao passar de uma ponta para a outra muda de lugar fora do ecrã, sem o atravessar
      if (Math.abs(k - c.k) > n / 2) Object.assign(c, { x: out.x, y: out.y, r: out.r, vx: 0, vy: 0, vr: 0 });
      c.k = k;
    }

    function targetOf(c, m, t, out) {
      if (phone) { phoneTarget(c, t, out); return; }
      if (phase === 'scatter') {
        out.x = w / 2 + (c.rx - 0.5) * w * 1.5;
        out.y = h / 2 + (c.ry - 0.5) * h * 1.5;
        out.r = (c.rr - 0.5) * 180;
        out.s = 0.6;
        out.o = 0;
        return;
      }
      if (compact) { compactTarget(c, m, t, out); return; }
      if (phase === 'line') {
        out.x = w / 2 + (c.i - (n - 1) / 2) * (cardW * circleS + 8);
        out.y = h / 2;
        out.r = 0;
        out.s = circleS;
        out.o = 1;
        return;
      }
      const angle = -90 + (c.i / n) * 360;
      let cr = angle + 90;
      if (cr > 180) cr -= 360;
      const circleX = w / 2 + circleR * Math.cos(rad(angle));
      const circleY = h / 2 + circleR * Math.sin(rad(angle));
      const theta = (c.i - lerp(cStart, cEnd, t)) * stepAng;
      const arcX = w / 2 + arcR * Math.sin(theta) + mouse.x;
      const arcY = apexY + arcR * (1 - Math.cos(theta));
      out.x = lerp(circleX, arcX, m);
      out.y = lerp(circleY, arcY, m);
      out.r = lerp(cr, deg(theta), m);
      out.s = lerp(circleS, 1, m);
      out.o = 1;
    }

    const paint = (c) => {
      c.node.style.transform = `translate3d(${(c.x - cardW / 2).toFixed(2)}px,${(c.y - cardH / 2).toFixed(2)}px,0) rotate(${c.r.toFixed(2)}deg) scale(${c.s.toFixed(4)})`;
      c.node.style.opacity = c.o.toFixed(3);
    };

    function paintHead(m) {
      head.style.transform = `translate3d(0,${lerp(headFrom, headTo, m).toFixed(2)}px,0)`;
      text.style.opacity = clamp((m - 0.6) / 0.4).toFixed(3);
      stage.classList.toggle('is-open', m > 0.5);
    }

    function frame(now) {
      raf = 0;
      const dt = Math.min((now - last) / 1000, 1 / 30);
      last = now;
      const p = progress();
      let settled = spring(morph, 'x', 'v', morphAt(p), 60, 20, dt);
      const spinTarget = focusT !== null ? focusT : spinAt(p);
      settled = spring(spin, 'x', 'v', spinTarget, 60, 20, dt) && settled;
      settled = spring(mouse, 'x', 'v', mouseTarget, 30, 20, dt) && settled;

      const k = introDone ? 180 : 70;
      const d = introDone ? 27 : 16;
      const out = {};
      for (const c of cards) {
        targetOf(c, morph.x, spin.x, out);
        settled = spring(c, 'x', 'vx', out.x, k, d, dt) && settled;
        settled = spring(c, 'y', 'vy', out.y, k, d, dt) && settled;
        settled = spring(c, 'r', 'vr', out.r, k, d, dt) && settled;
        settled = spring(c, 's', 'vs', out.s, k, d, dt) && settled;
        settled = spring(c, 'o', 'vo', out.o, k, d, dt) && settled;
        paint(c);
      }
      paintHead(morph.x);
      if (!settled && near) raf = requestAnimationFrame(frame);
    }

    function wake() {
      if (raf || !near) return;
      last = performance.now();
      raf = requestAnimationFrame(frame);
    }

    function snapToScroll() {
      phase = 'circle';
      introDone = true;
      stage.classList.add('is-circle');
      const p = progress();
      morph.x = morphAt(p);
      spin.x = spinAt(p);
      const out = {};
      for (const c of cards) {
        targetOf(c, morph.x, spin.x, out);
        Object.assign(c, { x: out.x, y: out.y, r: out.r, s: out.s });
        // já no lugar: a segunda passagem dá a opacidade certa às que dão a volta
        targetOf(c, morph.x, spin.x, out);
        c.o = out.o;
        paint(c);
      }
      paintHead(morph.x);
    }

    function start() {
      if (started) return;
      started = true;
      if (progress() > 0.05) { snapToScroll(); return; }
      if (phone) {
        phase = 'circle';
        stage.classList.add('is-circle');
        setTimeout(() => { introDone = true; }, 900);
        wake();
        return;
      }
      // o título aparece só no círculo, para a linha não lhe passar por cima
      const setPhase = (next) => { phase = next; wake(); };
      setTimeout(() => setPhase('line'), TO_LINE_MS);
      setTimeout(() => { stage.classList.add('is-circle'); setPhase('circle'); }, TO_CIRCLE_MS);
      setTimeout(() => { introDone = true; wake(); }, INTRO_END_MS);
      wake();
    }

    measure();
    const seed = {};
    for (const c of cards) {
      targetOf(c, 0, 0, seed);
      Object.assign(c, { x: seed.x, y: seed.y, r: seed.r, s: seed.s, o: seed.o });
      paint(c);
    }
    paintHead(morph.x);

    new IntersectionObserver(([e]) => {
      near = e.isIntersecting;
      if (near) {
        for (const c of cards) {
          if (!c.img.src) c.img.src = c.src;
        }
        wake();
      }
    }, { rootMargin: '100% 0px' }).observe(section);

    new IntersectionObserver(([e]) => { if (e.isIntersecting) start(); }, { threshold: 0.4 }).observe(stage);

    window.addEventListener('scroll', wake, { passive: true });
    const remeasure = () => { measure(); wake(); };
    new ResizeObserver(remeasure).observe(stage);
    // as barras do browser abrem e fecham sem mudar o palco
    window.addEventListener('resize', remeasure);
    if (document.fonts) document.fonts.ready.then(remeasure);

    if (window.matchMedia('(pointer: fine)').matches) {
      stage.addEventListener('pointermove', (e) => {
        mouseTarget = (e.clientX / w - 0.5) * 200;
        wake();
      });
      stage.addEventListener('pointerleave', () => { mouseTarget = 0; wake(); });
    }

    // quem navega por teclado leva o cartão focado ao centro do arco
    layer.addEventListener('focusin', (e) => {
      const node = e.target.closest('button.work-card');
      if (!node || !node.matches(':focus-visible')) return;
      const card = cards.find((c) => c.node === node);
      const span = cEnd - cStart;
      // sem limitar: as originais ficam antes do início do percurso de scroll
      focusT = span > 0 ? (card.i - cStart) / span : 0;
      const p = clamp(progress(), spinStart(), 1);
      const top = section.getBoundingClientRect().top + window.scrollY;
      window.scrollTo({ top: top + p * (section.offsetHeight - stage.offsetHeight), behavior: 'instant' });
      wake();
    });
    layer.addEventListener('focusout', () => { focusT = null; wake(); });
  };
})();
