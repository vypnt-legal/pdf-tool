/* Màn hình chỉnh trang scan: kéo 4 góc tờ giấy, chọn bộ lọc, xem trước kết quả.
   ScanEditor.open({ items, index, onChange(it), onApplyAll(filter) })
   Mỗi ảnh có it.scan = { corners: [[x,y]×4], filter } (toạ độ 0…1 trên ảnh đã xoay). */
(function () {
  'use strict';

  const NAMES = ['trên trái', 'trên phải', 'dưới phải', 'dưới trái'];
  let dlg, st;

  function build() {
    dlg = Util.el('dialog', 'scan-dlg');
    dlg.setAttribute('aria-label', 'Chỉnh trang scan');
    dlg.innerHTML =
      '<div class="se-head">' +
        '<button type="button" class="icon-btn se-prev" aria-label="Trang trước">' + Icons.svg('left', 22) + '</button>' +
        '<span class="se-title"></span>' +
        '<button type="button" class="icon-btn se-next" aria-label="Trang sau">' + Icons.svg('right', 22) + '</button>' +
        '<span class="se-spacer"></span>' +
        '<button type="button" class="btn btn-primary se-done">Xong</button>' +
      '</div>' +
      '<div class="se-body">' +
        '<section class="se-left">' +
          '<p class="se-hint">Kéo 4 nút tròn vào đúng 4 góc tờ giấy.</p>' +
          '<div class="se-stage"><canvas class="se-src"></canvas>' +
            '<svg class="se-overlay" aria-hidden="true"><path class="se-shade" fill-rule="evenodd"></path><polygon class="se-poly"></polygon></svg>' +
            '<canvas class="se-loupe" width="120" height="120" hidden></canvas>' +
          '</div>' +
          '<div class="btn-row se-tools">' +
            '<button type="button" class="btn btn-ghost btn-sm se-auto">' + Icons.svg('scan', 16) + '<span>Tự nhận góc</span></button>' +
            '<button type="button" class="btn btn-ghost btn-sm se-reset">' + Icons.svg('restore', 16) + '<span>Về mép ảnh</span></button></div>' +
        '</section>' +
        '<section class="se-right">' +
          '<div class="se-filters"></div>' +
          '<div class="se-result"><canvas class="se-out"></canvas><span class="se-busy" hidden>Đang xử lý…</span></div>' +
          '<button type="button" class="btn btn-ghost btn-sm se-all">Áp dụng bộ lọc này cho tất cả trang</button>' +
        '</section>' +
      '</div>';
    document.body.appendChild(dlg);

    st = {
      stage: dlg.querySelector('.se-stage'),
      src: dlg.querySelector('.se-src'),
      svg: dlg.querySelector('.se-overlay'),
      shade: dlg.querySelector('.se-shade'),
      poly: dlg.querySelector('.se-poly'),
      loupe: dlg.querySelector('.se-loupe'),
      out: dlg.querySelector('.se-out'),
      busy: dlg.querySelector('.se-busy'),
      title: dlg.querySelector('.se-title'),
      prev: dlg.querySelector('.se-prev'),
      next: dlg.querySelector('.se-next'),
      handles: []
    };

    for (let k = 0; k < 4; k++) {
      const h = Util.el('button', 'se-handle');
      h.type = 'button';
      h.setAttribute('aria-label', 'Góc ' + NAMES[k] + '. Dùng phím mũi tên để dịch chuyển.');
      st.stage.appendChild(h);
      st.handles.push(h);
      dragHandle(h, k);
    }

    st.filter = Util.choice({ label: 'Bộ lọc', value: 'color', options: Scan.FILTERS, onChange: function (v) {
      st.it.scan.filter = v;
      changed();
    } });
    dlg.querySelector('.se-filters').appendChild(st.filter.el);

    dlg.querySelector('.se-done').addEventListener('click', function () { dlg.close(); });
    dlg.addEventListener('close', function () { if (st.onClose) st.onClose(); });
    st.prev.addEventListener('click', function () { go(st.index - 1); });
    st.next.addEventListener('click', function () { go(st.index + 1); });
    dlg.querySelector('.se-reset').addEventListener('click', function () {
      st.it.scan.corners = Scan.FULL.map(function (p) { return p.slice(); });
      layout();
      changed();
    });
    dlg.querySelector('.se-auto').addEventListener('click', function () {
      const found = Scan.detect(st.source);
      st.it.scan.auto = !!found;
      if (found) st.it.scan.corners = found;
      setHint();
      layout();
      changed();
    });
    dlg.querySelector('.se-all').addEventListener('click', function () {
      if (st.onApplyAll) st.onApplyAll(st.it.scan.filter);
      const b = dlg.querySelector('.se-all');
      b.textContent = 'Đã áp dụng cho tất cả trang';
      setTimeout(function () { b.textContent = 'Áp dụng bộ lọc này cho tất cả trang'; }, 1800);
    });
    window.addEventListener('resize', function () { if (dlg.open) layout(); });
  }

  function go(i) {
    if (i < 0 || i >= st.items.length) return;
    st.index = i;
    st.it = st.items[i];
    st.title.textContent = 'Trang ' + (i + 1) + ' / ' + st.items.length;
    st.prev.disabled = i === 0;
    st.next.disabled = i === st.items.length - 1;
    st.filter.set(st.it.scan.filter);
    st.source = Scan.source(st.it);
    setHint();
    layout();
    preview();
  }

  function setHint() {
    const hint = st.stage.parentElement.querySelector('.se-hint');
    const auto = st.it.scan.auto;
    hint.classList.toggle('is-warn', auto === false);
    hint.textContent = auto
      ? 'Đã tự nhận mép giấy. Kéo 4 nút tròn nếu cần chỉnh lại.'
      : auto === false
        ? 'Chưa nhận ra mép giấy, hãy kéo 4 nút tròn vào đúng 4 góc tờ giấy.'
        : 'Kéo 4 nút tròn vào đúng 4 góc tờ giấy.';
  }

  /* Vẽ ảnh gốc vừa khung, đặt 4 nút góc */
  function layout() {
    const src = st.source;
    const box = st.stage.parentElement;
    const maxW = Math.max(200, box.clientWidth - 8);
    const maxH = Math.max(240, window.innerHeight - (window.innerWidth < 860 ? 420 : 210));
    const s = Math.min(maxW / src.width, maxH / src.height);
    const w = Math.round(src.width * s), h = Math.round(src.height * s);
    const ratio = window.devicePixelRatio || 1;
    st.src.width = Math.round(w * ratio);
    st.src.height = Math.round(h * ratio);
    st.src.style.width = w + 'px';
    st.src.style.height = h + 'px';
    st.stage.style.width = w + 'px';
    st.stage.style.height = h + 'px';
    const ctx = st.src.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(src, 0, 0, st.src.width, st.src.height);
    st.view = { w: w, h: h };
    st.svg.setAttribute('viewBox', '0 0 ' + w + ' ' + h);
    st.svg.setAttribute('width', w);
    st.svg.setAttribute('height', h);
    drawCorners();
  }

  function drawCorners() {
    const c = st.it.scan.corners;
    const w = st.view.w, h = st.view.h;
    const pts = c.map(function (p) { return [p[0] * w, p[1] * h]; });
    st.handles.forEach(function (el, k) {
      el.style.left = pts[k][0] + 'px';
      el.style.top = pts[k][1] + 'px';
    });
    const poly = pts.map(function (p) { return p[0].toFixed(1) + ',' + p[1].toFixed(1); }).join(' ');
    st.poly.setAttribute('points', poly);
    st.shade.setAttribute('d', 'M0,0H' + w + 'V' + h + 'H0Z M' + pts.map(function (p) { return p[0].toFixed(1) + ',' + p[1].toFixed(1); }).join(' L') + 'Z');
  }

  function dragHandle(el, k) {
    let active = false;
    el.addEventListener('pointerdown', function (e) {
      active = true;
      el.setPointerCapture(e.pointerId);
      el.classList.add('is-active');
      e.preventDefault();
    });
    el.addEventListener('pointermove', function (e) {
      if (!active) return;
      const r = st.src.getBoundingClientRect();
      const x = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
      const y = Math.min(1, Math.max(0, (e.clientY - r.top) / r.height));
      st.it.scan.corners[k] = [x, y];
      drawCorners();
      showLoupe(x, y);
    });
    function end() {
      if (!active) return;
      active = false;
      el.classList.remove('is-active');
      st.loupe.hidden = true;
      changed();
    }
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    el.addEventListener('keydown', function (e) {
      const step = e.shiftKey ? 0.05 : 0.01;
      const p = st.it.scan.corners[k];
      const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
      if (!d) return;
      e.preventDefault();
      st.it.scan.corners[k] = [Math.min(1, Math.max(0, p[0] + d[0])), Math.min(1, Math.max(0, p[1] + d[1]))];
      drawCorners();
      changed();
    });
  }

  /* Kính lúp: phóng to chỗ đang kéo để đặt góc chính xác */
  function showLoupe(x, y) {
    const L = st.loupe;
    const ctx = L.getContext('2d');
    const src = st.source;
    const zoom = 3;
    const size = 120;
    const sx = x * src.width, sy = y * src.height;
    const span = size / zoom * (src.width / st.view.w);
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, size, size);
    ctx.drawImage(src, sx - span / 2, sy - span / 2, span, span, 0, 0, size, size);
    ctx.strokeStyle = '#8E4A5C';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(size / 2, 0); ctx.lineTo(size / 2, size);
    ctx.moveTo(0, size / 2); ctx.lineTo(size, size / 2);
    ctx.stroke();
    L.hidden = false;
    // Đặt kính lúp ở góc đối diện để không che ngón tay
    L.style.left = (x > 0.5 ? 8 : st.view.w - size - 8) + 'px';
    L.style.top = (y > 0.5 ? 8 : st.view.h - size - 8) + 'px';
  }

  let timer = null;
  function changed() {
    if (st.onChange) st.onChange(st.it);
    clearTimeout(timer);
    timer = setTimeout(preview, 60);
  }

  function preview() {
    st.busy.hidden = false;
    // Chờ một nhịp để chữ "Đang xử lý…" hiện ra trước khi tính
    requestAnimationFrame(function () {
      setTimeout(function () {
        const it = st.it;
        const box = st.out.parentElement;
        const maxW = Math.max(200, box.clientWidth - 4);
        const c = Scan.process(st.source, it.scan.corners, it.scan.filter, 1000);
        const maxH = Math.max(240, window.innerHeight - (window.innerWidth < 860 ? 420 : 260));
        const s = Math.min(maxW / c.width, maxH / c.height);
        st.out.width = c.width;
        st.out.height = c.height;
        st.out.style.width = Math.round(c.width * s) + 'px';
        st.out.style.height = Math.round(c.height * s) + 'px';
        st.out.getContext('2d').drawImage(c, 0, 0);
        st.busy.hidden = true;
      }, 0);
    });
  }

  window.ScanEditor = {
    open: function (o) {
      if (!dlg) build();
      st.items = o.items;
      st.onChange = o.onChange;
      st.onApplyAll = o.onApplyAll;
      st.onClose = o.onClose;
      if (!dlg.open) dlg.showModal();
      go(o.index || 0);
    }
  };
})();
