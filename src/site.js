/* Kannada Library — one rAF loop, springs everywhere. */
(() => {
  const BOOKS = /*BOOKS*/[];

  const $ = (s, r = document) => r.querySelector(s);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const stage = $('#stage');
  const hero = $('.hero');
  const tip = document.createElement('div');
  tip.className = 'tip';
  document.body.appendChild(tip);

  /* ───────────────────────────── geometry ───────────────────────────── */
  let W = innerWidth, H = innerHeight, BW = 180, BH = 239, D = 15, MOB = false;
  function measure() {
    W = innerWidth; H = innerHeight; MOB = W < 760;
    BW = MOB ? Math.min(W * .30, 140) : clamp(W * .128, 130, 230);
    BH = BW * 1.327; D = BW * .085;
    document.documentElement.style.setProperty('--w', BW + 'px');
    document.documentElement.style.setProperty('--h', BH + 'px');
    document.documentElement.style.setProperty('--d', D + 'px');
    books.forEach(b => b.el.style.setProperty('--w', BW + 'px'));
  }

  /* ───────────────────────────── spring ───────────────────────────── */
  const K = { x: 120, y: 120, z: 140, rx: 160, ry: 160, rz: 120, s: 170, o: 90, open: 110 };
  const DP = { x: 17, y: 17, z: 20, rx: 18, ry: 18, rz: 15, s: 21, o: 19, open: 20 };
  const KEYS = ['x', 'y', 'z', 'rx', 'ry', 'rz', 's', 'o', 'open'];

  function step(b, dt) {
    const t = b.t, p = b.p, v = b.v;
    for (let i = 0; i < KEYS.length; i++) {
      const k = KEYS[i];
      const a = (t[k] - p[k]) * K[k] - v[k] * DP[k];
      v[k] += a * dt;
      p[k] += v[k] * dt;
    }
  }

  /* ───────────────────────────── ring ───────────────────────────── */
  const RING_N = 720;
  let ring = { x: [], y: [], len: [] }, ringTotal = 1, ringKey = '';
  function buildRing() {
    const key = W + 'x' + H + 'x' + BH;
    if (key === ringKey) return;
    ringKey = key;
    const cx = W / 2, cy = H * .53;
    const radX = (MOB ? .5 : .42) * W, radY = (MOB ? .42 : .43) * H;
    const xs = [], ys = [], len = [0];
    for (let i = 0; i <= RING_N; i++) {
      const a = i / RING_N * Math.PI * 2;
      const c = Math.cos(a), s = Math.sin(a);
      // superellipse, exponent .5 per axis → rounded rectangle
      xs.push(cx + radX * Math.sign(c) * Math.pow(Math.abs(c), .5));
      ys.push(cy + radY * Math.sign(s) * Math.pow(Math.abs(s), .5));
    }
    for (let i = 1; i <= RING_N; i++) {
      len.push(len[i - 1] + Math.hypot(xs[i] - xs[i - 1], ys[i] - ys[i - 1]));
    }
    ring = { x: xs, y: ys, len };
    ringTotal = len[RING_N];
  }
  function atArc(u) {
    u = ((u % 1) + 1) % 1;
    const d = u * ringTotal, L = ring.len;
    let lo = 0, hi = RING_N;
    while (lo < hi - 1) { const mid = (lo + hi) >> 1; if (L[mid] <= d) lo = mid; else hi = mid; }
    const span = L[hi] - L[lo] || 1, f = (d - L[lo]) / span;
    return { x: lerp(ring.x[lo], ring.x[hi], f), y: lerp(ring.y[lo], ring.y[hi], f) };
  }

  /* ───────────────────────────── state ───────────────────────────── */
  const ui = {
    mode: 'orbit',
    focus: -1,
    phase: 0,
    phaseV: 0,
    mx: .5, my: .45,
    cats: new Set(),
    q: '',
    shelf: new Set(),
    dragging: -1,
    hover: -1,
    intro: 0,
    shuffle: 0,
    t: 0,
  };
  try { ui.shelf = new Set(JSON.parse(localStorage.getItem('kn-shelf') || '[]')); } catch (e) {}

  const books = [];

  function seeded(i) { return Math.sin(i * 91.7) * .5 + .5; }

  function build() {
    BOOKS.forEach((b, i) => {
      const el = document.createElement('div');
      el.className = 'book';
      el.style.setProperty('--cv', b.cv);
      el.style.setProperty('--sp', b.sp);
      el.style.setProperty('--ep', b.ep);
      el.style.setProperty('--ac', b.ac);
      el.style.opacity = '0';
      el.tabIndex = 0;
      el.setAttribute('role', 'button');
      el.setAttribute('aria-label',
        `${b.short} — ${b.cat}${b.level ? ' ' + b.level : ''}, ${b.pages} pages, ${b.mb} MB`);
      el.innerHTML = `
        <div class="b3d">
          <div class="face front">
            <div class="cv"><img src="${b.cover}" alt=""><i class="hinge"></i><i class="sheen"></i></div>
            <div class="inside"></div>
          </div>
          <div class="face page1">
            <div class="cat">${b.cat}${b.level ? ' · ' + b.level : ''}</div>
            <div class="ttl">${b.short}</div>
            <div class="rule"></div>
            <div class="nt">${b.blurb}</div>
            <div class="foot"><span>${b.author.split(' ')[0]}</span><span>${b.year}</span></div>
          </div>
          <div class="face back"></div>
          <div class="face spine"><span>${b.short}</span></div>
          <div class="face fore"></div>
          <div class="face top-edge"></div>
          <div class="face bottom-edge"></div>
        </div>`;
      const sh = document.createElement('div');
      sh.className = 'bshadow';
      stage.appendChild(sh);
      stage.appendChild(el);
      el.style.setProperty('--w', BW + 'px');
      el.style.setProperty('--h', BH + 'px');

      const seed = seeded(i);
      const b0 = {
        i, data: b, el, sh, seed, depth: .6 + seed * .8, tilt: b.tilt,
        p: { x: W / 2, y: H * .53, z: 0, rx: 0, ry: 0, rz: b.tilt, s: .15, o: 0, open: 0 },
        v: { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, s: 0, o: 0, open: 0 },
        t: { x: W / 2, y: H * .53, z: 0, rx: 0, ry: 0, rz: b.tilt, s: .15, o: 0, open: 0 },
      };
      b0.releaseAt = REDUCED ? 0 : .25 + i * .07;
      books.push(b0);
      el.addEventListener('pointerenter', () => { if (ui.focus < 0 && ui.dragging < 0) ui.hover = i; });
      el.addEventListener('pointerleave', () => { if (ui.hover === i) ui.hover = -1; });
      el.addEventListener('focus', () => { if (ui.focus < 0) ui.hover = i; });
      el.addEventListener('blur', () => { if (ui.hover === i) ui.hover = -1; });
      el.addEventListener('keydown', e => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openFocus(i, true); }
      });
    });
  }

  function activeList() {
    const q = ui.q.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    return books.filter(b => {
      const d = b.data;
      if (ui.cats.size && !ui.cats.has(d.cat)) return false;
      if (!q) return true;
      const hay = (d.short + ' ' + d.title + ' ' + d.author + ' ' + d.cat + ' ' + d.level + ' ' + d.kan).toLowerCase()
        .normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      return hay.includes(q);
    }).map(b => b.i);
  }

  /* ───────────────────────────── targets ───────────────────────────── */
  function targets(dt) {
    buildRing();
    const active = new Set(activeList());
    const focused = ui.focus >= 0 ? books[ui.focus] : null;
    const nActive = Math.max(1, active.size);

    // orbit phase
    if (ui.focus < 0) {
      ui.phase += .035 * dt + ui.phaseV;
      ui.phaseV *= .93;
    }

    let slot = 0;
    const gridCols = MOB ? 3 : 6;
    const gScale = Math.min(.78, (H * .24) / BH);
    const gGap = MOB ? 12 : 22;

    books.forEach(b => {
      const t = b.t;
      const inActive = active.has(b.i);
      const isFocus = focused === b;
      const isDrag = ui.dragging === b.i;

      if (ui.focus >= 0 && !isFocus) {
        // fly outward and fade
        const ang = -Math.PI / 2 + (b.i / books.length) * Math.PI * 2;
        t.x = W / 2 + Math.cos(ang) * W * .62;
        t.y = H / 2 + Math.sin(ang) * H * .62;
        t.z = -60; t.rz = b.tilt * 2; t.ry = Math.cos(ang) * 40;
        t.s = .9; t.o = 0; t.open = 0;
        return;
      }

      if (isFocus) {
        const s = Math.min(1.6, (H * .56) / BH);
        const maxX = BW * s * 1.5 + 30;
        t.x = Math.max(maxX, W * .53 - BW * s / 2 - (MOB ? 0 : 24));
        t.y = MOB ? H * .34 : H * .5;
        t.s = MOB ? Math.min(1.25, (H * .34) / BH) : s;
        t.z = 120; t.rz = 0;
        t.ry = -12 + (ui.mx - .5) * 10;
        t.rx = (ui.my - .5) * -6;
        t.o = 1;
        t.open = 0;
        return;
      }

      if (!inActive) {
        t.y = H + BH * 1.2;
        t.x = W * (b.i / books.length);
        t.z = -120; t.s = .8; t.o = 0; t.rz = b.tilt * 2.2; t.rx = 0; t.ry = 0;
        t.open = 0;
        return;
      }

      slot++;

      if (ui.mode === 'grid') {
        const idx = b.gridIndex = (() => {
          let k = 0;
          for (const o of books) { if (o.i === b.i) break; if (active.has(o.i)) k++; }
          return k;
        })();
        const col = idx % gridCols, row = Math.floor(idx / gridCols);
        const rows = Math.ceil(nActive / gridCols);
        const inRow = Math.min(gridCols, nActive - row * gridCols);   // last row may be short
        const cellW = BW * gScale + gGap, cellH = BH * gScale + gGap;
        const gx = W / 2 + (col - (inRow - 1) / 2) * cellW;
        const gy = H * .66 + (row - (rows - 1) / 2) * cellH;
        t.x = gx + (ui.mx - .5) * -10;
        t.y = gy + (ui.my - .5) * -7;
        t.z = 0; t.rz = 0; t.rx = 0;
        t.ry = (ui.mx - .5) * 8;
        t.s = gScale; t.o = 1; t.open = 0;
        return;
      }

      // orbit
      const u = ui.phase / (Math.PI * 2) + slot / nActive + (ui.shuffle ? b.jitter : 0);
      const pt = atArc(u);
      let x = pt.x, y = pt.y;
      x += (ui.mx - .5) * -38 * b.depth;
      y += (ui.my - .5) * -26 * b.depth;
      y += Math.sin(ui.t * .7 + b.i * 1.7) * 5;

      // clearance: the copy in the middle owns the middle. Books crossing it at the top rise
      // behind the wordmark; books crossing it at the foot dip below the chips.
      const centred = clamp(1 - Math.abs(x - W / 2) / (.30 * W), 0, 1);
      const above = y < H * .42, below = y > H * .62;
      if (above) y = lerp(y, Math.min(y, -BH * .5 - 8), centred);
      else if (below) y = lerp(y, Math.max(y, H + BH * .42), centred * .8);

      let s = 1 - .25 * centred;
      let z = 0;

      // hover
      const hov = ui.hover === b.i || ui.dragging === b.i;
      if (hov) { z = 70; s *= 1.07; }

      // repel
      const dx = x - ui.mx * W, dy = y - ui.my * H;
      const dist = Math.hypot(dx, dy);
      if (dist < BW * 1.25 && dist > 1) {
        const push = (1 - dist / (BW * 1.25)) * BW * .35;
        x += dx / dist * push;
        y += dy / dist * push;
      }

      t.x = x; t.y = y; t.z = z;
      t.s = s;
      t.o = 1;
      t.rx = (ui.my - .5) * -16;
      t.ry = (ui.mx - .5) * 22;
      t.rz = b.tilt * (hov ? .45 : 1) + Math.sin(ui.t * .9 + b.i) * 1.6;
      t.open = hov ? .06 : 0;

      if (isDrag) { /* handled by pointer */ }
    });
  }

  /* ───────────────────────────── frame ───────────────────────────── */
  let last = performance.now();
  function frame(now) {
    const dtRaw = (now - last) / 1000;
    last = now;
    const dt = Math.min(dtRaw, .033);
    ui.t += dt;

    if (ui.intro) ui.intro = Math.min(1, ui.intro + dt / 2.4);
    targets(dt);

    for (const b of books) {
      // intro release
      if (REscheduled(b)) { /* noop */ }
      if (ui.t < b.releaseAt) { b.t.o = 0; }

      if (REDUCED) { Object.assign(b.p, b.t); for (const k of KEYS) b.v[k] = 0; }
      else {
        const sub = 4, h = dt / sub;
        for (let s = 0; s < sub; s++) step(b, h);
      }

      const p = b.p;
      b.el.style.transform =
        `translate3d(${p.x - BW / 2}px, ${p.y - BH / 2}px, ${p.z}px) rotateZ(${p.rz}deg) rotateX(${p.rx}deg) rotateY(${p.ry}deg) scale(${p.s})`;
      b.el.style.opacity = Math.max(0, Math.min(1, p.o));
      b.el.style.zIndex = String(Math.round(1000 + p.z + p.y * .01));
      b.el.style.setProperty('--open', p.open.toFixed(4));

      const sheen = b.el.querySelector('.sheen');
      if (sheen) sheen.style.setProperty('--gx', ((ui.mx - .5) * 34 * b.depth).toFixed(1) + 'px');

      // shadow
      const liftK = clamp(1 - (p.z + 60) / 200, .35, 1);
      b.sh.style.transform = `translate3d(${p.x - BW / 2}px, ${p.y + BH * .46}px, 0) scale(${(p.s * (1.02 + (1 - liftK) * .35)).toFixed(3)}, ${(p.s * .9).toFixed(3)})`;
      b.sh.style.opacity = String((p.o * (.55 - p.z / 500)) * liftK);
      b.sh.style.zIndex = String(Math.round(900 + p.y * .01));
    }
    requestAnimationFrame(frame);
  }
  function REscheduled() { return false; }

  /* ───────────────────────────── pointer ───────────────────────────── */
  let down = null;

  stage.addEventListener('pointerdown', e => {
    if (e.button !== 0) return;
    const el = e.target.closest('.book');
    if (!el) { dragStage = { x: e.clientX, py: ui.phase, moved: 0 }; return; }
    const b = books.find(b => b.el === el);
    if (!b) return;
    down = { b, x: e.clientX, y: e.clientY, moved: 0, px: e.clientX, py: e.clientY, t: performance.now() };
    ui.dragging = b.i;
    b.v.x = b.v.y = 0;
    el.setPointerCapture(e.pointerId);
  });

  let dragStage = null;
  addEventListener('pointermove', e => {
    ui.mx = e.clientX / W; ui.my = e.clientY / H;
    if (down) {
      const b = down.b;
      const dx = e.clientX - down.px, dy = e.clientY - down.py;
      down.px = e.clientX; down.py = e.clientY;
      down.moved += Math.hypot(dx, dy);
      const vx = dx / 16, vy = dy / 16;
      b.t.x = e.clientX; b.t.y = e.clientY;
      b.t.z = 110; b.t.s = 1.1;
      b.t.rz = b.tilt + vx * 2.2;
      b.t.ry = vx * 3;
      b.t.rx = -vy * 3;
      b.t.o = 1;
      b.vx = vx; b.vy = vy;
    } else if (dragStage) {
      const dx = e.clientX - dragStage.x;
      dragStage.moved += Math.abs(dx - (dragStage.last || 0));
      ui.phaseV = (e.clientX - dragStage.x) * -0.00002;
      dragStage.last = e.clientX - dragStage.x;
    }
    hoverTip(e);
  });

  addEventListener('pointerup', e => {
    dragStage = null;
    if (!down) return;
    const b = down.b;
    ui.dragging = -1;
    if (down.moved < 6) {
      openFocus(b.i);
    } else {
      b.v.x = (b.vx || 0) * 60;
      b.v.y = (b.vy || 0) * 60;
      b.v.rz += (b.vx || 0) * 40;
      toast(['Nice throw.', 'It always comes back.', 'Gravity: optional.'][Math.floor(Math.random() * 3)]);
    }
    down = null;
  });

  function hoverTip(e) {
    if (ui.focus >= 0) { tip.classList.remove('on'); return; }
    const el = document.elementFromPoint(e.clientX, e.clientY)?.closest('.book');
    if (!el) { tip.classList.remove('on'); return; }
    const b = books.find(b => b.el === el);
    if (!b) return;
    tip.innerHTML = `${b.data.short} <i>${b.data.author}</i>`;
    tip.style.left = e.clientX + 'px';
    tip.style.top = e.clientY + 'px';
    tip.classList.add('on');
  }
  addEventListener('pointerleave', () => tip.classList.remove('on'));

  addEventListener('wheel', e => {
    if (ui.focus >= 0) return;
    ui.phaseV += e.deltaY * .00009;
  }, { passive: true });

  addEventListener('keydown', e => {
    if (e.key === '/' && document.activeElement !== q) { e.preventDefault(); q.focus(); }
    if (e.key === 'Escape') { closeFocus(); q.blur(); results.hidden = true; }
    if (ui.focus >= 0 && e.key === 'ArrowRight') step2(1);
    if (ui.focus >= 0 && e.key === 'ArrowLeft') step2(-1);
  });

  /* ───────────────────────────── focus ───────────────────────────── */
  const panel = $('#panel');
  function openFocus(i, byKeyboard) {
    if (ui.focus === i) return;
    ui.focus = i; ui.focusOpen = false;
    document.body.classList.add('focus');
    panel.hidden = false; $('#close').hidden = false; $('#pager').hidden = false;
    const b = books[i], d = b.data;
    $('#pCat').textContent = d.cat + (d.level ? ' · ' + d.level : '');
    $('#pYear').textContent = d.year;
    $('#pTitle').innerHTML = `${d.short}<span class="kn">${d.kan}</span>`;
    $('#pAuthor').textContent = d.author;
    $('#pMeta').innerHTML = `
      <div><b>${d.pages}</b>pages</div>
      <div><b>${d.words}</b>${d.cat === 'Picture guide' ? 'glossed' : 'words'}</div>
      <div><b>${d.mb} MB</b>PDF · free</div>`;
    $('#pNote').textContent = d.note;
    $('#pRead').href = d.pdf;
    $('#pDl').href = d.pdf;
    const onShelf = ui.shelf.has(d.id);
    $('#pShelf').classList.toggle('ok', onShelf);
    $('#pShelfTxt').textContent = onShelf ? 'On your shelf ✓' : 'Add to shelf';
    $('#pShelf').dataset.id = d.id;
    if (byKeyboard) setTimeout(() => { $('#pRead').focus({ preventScroll: true }); }, 700);
    if (ui.mode === 'grid') setMode('orbit', true);
    tip.classList.remove('on');
  }
  function closeFocus() {
    if (ui.focus < 0) return;
    const back = books[ui.focus];
    ui.focus = -1; ui.focusOpen = false;
    document.body.classList.remove('focus');
    panel.hidden = true; $('#close').hidden = true; $('#pager').hidden = true;
    if (back && document.activeElement !== document.body) back.el.focus({ preventScroll: true });
  }
  function step2(dir) {
    const list = activeList();
    if (!list.length) return;
    let k = list.indexOf(ui.focus);
    k = (k + dir + list.length) % list.length;
    openFocus(list[k]);
  }
  $('#close').addEventListener('click', closeFocus);
  $('#prev').addEventListener('click', () => step2(-1));
  $('#next').addEventListener('click', () => step2(1));
  addEventListener('pointerdown', e => {
    if (ui.focus >= 0 && !e.target.closest('.book') && !e.target.closest('.panel') && !e.target.closest('.close') && !e.target.closest('.pager')) closeFocus();
  });

  /* ───────────────────────────── shelf ───────────────────────────── */
  const shelfDd = $('#shelfDd');
  $('#shelfBtn').addEventListener('click', () => {
    shelfDd.hidden = !shelfDd.hidden;
    $('#shelfBtn').setAttribute('aria-expanded', String(!shelfDd.hidden));
    renderShelf();
  });
  document.addEventListener('click', e => {
    if (!e.target.closest('#shelfDd') && !e.target.closest('#shelfBtn')) shelfDd.hidden = true;
    if (!e.target.closest('.searchwrap')) results.hidden = true;
  });
  function renderShelf() {
    const items = books.filter(b => ui.shelf.has(b.data.id));
    shelfDd.innerHTML = items.length
      ? `<div class="e">${items.length} on your shelf</div>` + items.map(b =>
          `<button data-i="${b.i}" title="${b.data.short}"><img src="${b.data.cover}" alt=""></button>`).join('')
      : `<div class="e">Nothing yet. Open a book and add it.</div>`;
  }
  shelfDd.addEventListener('click', e => {
    const btn = e.target.closest('button');
    if (!btn) return;
    shelfDd.hidden = true;
    openFocus(+btn.dataset.i);
  });

  $('#pShelf').addEventListener('click', e => {
    const d = books[ui.focus].data;
    if (ui.shelf.has(d.id)) {
      ui.shelf.delete(d.id);
    } else {
      ui.shelf.add(d.id);
      fly(d.cover);
      const num = $('#shelfNum');
      num.classList.add('bump');
      setTimeout(() => num.classList.remove('bump'), 320);
    }
    localStorage.setItem('kn-shelf', JSON.stringify([...ui.shelf]));
    const on = ui.shelf.has(d.id);
    e.currentTarget.classList.toggle('ok', on);
    $('#pShelfTxt').textContent = on ? 'On your shelf ✓' : 'Add to shelf';
    $('#shelfNum').textContent = ui.shelf.size;
    renderShelf();
  });

  function fly(cover) {
    const from = books[ui.focus].el.getBoundingClientRect();
    const to = $('#shelfBtn').getBoundingClientRect();
    const el = document.createElement('div');
    el.className = 'fly';
    el.style.cssText = `left:${from.left}px;top:${from.top}px;width:${from.width}px;height:${from.height}px;background-image:url('${cover}')`;
    document.body.appendChild(el);
    const t0 = performance.now();
    const dur = 900;
    (function anim(now) {
      const k = Math.min(1, (now - t0) / dur);
      const e = 1 - Math.pow(1 - k, 3);
      const x = lerp(from.left, to.left + to.width / 2 - 8, e);
      const y = lerp(from.top, to.top, e) - Math.sin(e * Math.PI) * 160;
      const s = lerp(1, .06, e);
      el.style.transform = `translate(${x - from.left}px,${y - from.top}px) rotate(${e * 24}deg) scale(${s})`;
      if (k < 1) requestAnimationFrame(anim); else el.remove();
    })(t0);
    setTimeout(() => toast('Added to My Shelf.'), 620);
  }

  /* ───────────────────────────── search ───────────────────────────── */
  const q = $('#q'), results = $('#results');
  let sel = 0;

  const norm = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  function hits() {
    const s = norm(q.value.trim());
    if (!s) return [];
    return books.filter(b => {
      const d = b.data;
      return norm([d.short, d.title, d.author, d.cat, d.level, d.kan].join(' ')).includes(s);
    }).slice(0, 6);
  }
  function mark(text, s) {
    if (!s) return text;
    const i = norm(text).indexOf(s);
    if (i < 0) return text;
    return text.slice(0, i) + '<mark>' + text.slice(i, i + s.length) + '</mark>' + text.slice(i + s.length);
  }
  function renderResults() {
    const s = norm(q.value.trim());
    const list = hits();
    if (!s) { results.hidden = true; return; }
    sel = Math.min(sel, Math.max(0, list.length - 1));
    results.hidden = false;
    results.innerHTML = list.length
      ? list.map((b, i) => `<div class="row" data-i="${b.i}" aria-selected="${i === sel}">
          <img src="${b.data.cover}" alt=""><div class="t">${mark(b.data.short, s)}<i>${b.data.cat}${b.data.level ? ' · ' + b.data.level : ''} · ${b.data.pages} pp</i></div></div>`).join('')
      : `<div class="none">No books match “${q.value.trim()}”.</div>`;
  }
  q.addEventListener('input', () => { ui.q = q.value; sel = 0; renderResults(); });
  q.addEventListener('keydown', e => {
    const list = hits();
    if (e.key === 'ArrowDown') { e.preventDefault(); sel = Math.min(sel + 1, list.length - 1); renderResults(); }
    if (e.key === 'ArrowUp') { e.preventDefault(); sel = Math.max(sel - 1, 0); renderResults(); }
    if (e.key === 'Enter' && list[sel]) { results.hidden = true; openFocus(list[sel].i); }
  });
  results.addEventListener('click', e => {
    const row = e.target.closest('.row');
    if (!row) return;
    results.hidden = true;
    openFocus(+row.dataset.i);
  });

  /* ───────────────────────────── chips ───────────────────────────── */
  const cats = [...new Set(BOOKS.map(b => b.cat))];
  const chipBox = $('#chips');
  chipBox.innerHTML = cats.map(c =>
    `<button class="chip" data-cat="${c}">${c}<b>${BOOKS.filter(b => b.cat === c).length}</b></button>`).join('');
  chipBox.addEventListener('click', e => {
    const c = e.target.closest('.chip');
    if (!c) return;
    const cat = c.dataset.cat;
    if (ui.cats.has(cat)) ui.cats.delete(cat); else ui.cats.add(cat);
    c.classList.toggle('on', ui.cats.has(cat));
    kick();
  });

  /* ───────────────────────────── mode ───────────────────────────── */
  const sw = $('#switch');
  function setMode(m, silent) {
    if (ui.mode === m) return;
    ui.mode = m;
    hero.classList.toggle('grid', m === 'grid');
    [...sw.children].forEach(b => b.classList.toggle('on', b.dataset.mode === m));
    $('#cta').innerHTML = m === 'grid'
      ? 'Back to Orbit <svg viewBox="0 0 16 16"><path d="M3 13 13 3M6 3h7v7"/></svg>'
      : 'View Collections <svg viewBox="0 0 16 16"><path d="M3 13 13 3M6 3h7v7"/></svg>';
    if (!silent) kick();
  }
  function kick() {
    books.forEach((b, i) => {
      b.v.rz += (i % 2 ? 1 : -1) * 60;
      b.v.z += 220;
    });
  }
  sw.addEventListener('click', e => {
    const btn = e.target.closest('button');
    if (btn) setMode(btn.dataset.mode);
  });
  $('#cta').addEventListener('click', () => setMode(ui.mode === 'grid' ? 'orbit' : 'grid'));

  /* ───────────────────────────── mini book ───────────────────────────── */
  const mini = $('#mini3d');
  function paintMini(i) {
    const a = BOOKS[i % BOOKS.length], b = BOOKS[(i + 1) % BOOKS.length];
    mini.innerHTML = `<i class="f" style="background-image:url('${a.cover}')"></i>
      <i class="b" style="background-image:url('${b.cover}')"></i><i class="s"></i>`;
  }
  let miniI = 5;
  paintMini(miniI);
  let miniFlip = 0;
  setInterval(() => {
    if (REDUCED) return;
    miniFlip++;
    mini.style.transform = `rotate(-9deg) rotateY(${miniFlip * 180}deg)`;
    if (miniFlip % 2 === 0) { miniI++; paintMini(miniI); }
  }, 1300);
  $('#mini').addEventListener('click', () => {
    ui.shuffle++;
    books.forEach((b, i) => {
      b.jitter = (Math.random() - .5) * .9;
      b.tilt = (Math.random() - .5) * 36;
      b.v.rz += (Math.random() - .5) * 120;
      b.v.z += 120;
    });
    ui.phase += .4;
    toast('Shelf shuffled');
  });

  /* ───────────────────────────── toast ───────────────────────────── */
  let toastT;
  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg;
    t.classList.add('on');
    clearTimeout(toastT);
    toastT = setTimeout(() => t.classList.remove('on'), 1900);
  }

  /* ───────────────────────────── boot ───────────────────────────── */
  const WORDS = /*WORDS*/4050;
  $('#count').innerHTML = `<b>${BOOKS.length} books</b> · ${WORDS.toLocaleString('en-US')} distinct words`;
  q.placeholder = `Search ${BOOKS.length} books, levels, words`;
  books.length = 0;
  measure();
  build();
  measure();
  $('#shelfNum').textContent = ui.shelf.size;
  const hash = decodeURIComponent(location.hash.replace('#', ''));
  if (hash === 'grid') setMode('grid', true);
  const fm = /^focus=(\d+)$/.exec(hash);
  if (fm) setTimeout(() => openFocus(+fm[1]), 60);

  requestAnimationFrame(t => { last = t; frame(t); });

  addEventListener('resize', () => {
    measure();
    ringKey = '';
  });
})();
