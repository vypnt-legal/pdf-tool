/* Công cụ Ghép ảnh: 2–9 ảnh vào một khung, chọn bố cục, khoảng cách, bo góc, màu nền, chú thích.
   Trong khung xem trước: kéo ảnh trong ô để chọn phần giữ lại; kéo sang ô khác để đổi chỗ. */
(function () {
  'use strict';

  window.ToolPages = window.ToolPages || {};

  // Kích thước xuất (px, tương đương 200 điểm ảnh/inch cho khổ A4)
  const FRAMES = {
    a4p: { text: 'A4 dọc', w: 1654, h: 2339 },
    a4l: { text: 'A4 ngang', w: 2339, h: 1654 },
    sq: { text: 'Vuông 1:1', w: 2000, h: 2000 },
    wide: { text: '16:9', w: 2400, h: 1350 },
    std: { text: '4:3', w: 2400, h: 1800 }
  };
  const BGS = [
    { value: '#FFFFFF', text: 'Trắng' }, { value: '#F6F1E7', text: 'Kem' }, { value: '#1F1A1C', text: 'Đen' }
  ];
  const PT_PER_PX = 72 / 200;

  /* ----- Bố cục: mỗi ô là [x, y, rộng, cao] trên khung 1×1 ----- */
  function rows(counts) {
    const cells = [];
    const h = 1 / counts.length;
    counts.forEach(function (c, r) {
      for (let i = 0; i < c; i++) cells.push([i / c, r * h, 1 / c, h]);
    });
    return cells;
  }
  function cols(counts) {
    return rows(counts).map(function (c) { return [c[1], c[0], c[3], c[2]]; });
  }
  function bigLeft(n) {
    const cells = [[0, 0, 0.6, 1]];
    for (let i = 0; i < n - 1; i++) cells.push([0.6, i / (n - 1), 0.4, 1 / (n - 1)]);
    return cells;
  }
  function bigTop(n) {
    const cells = [[0, 0, 1, 0.6]];
    for (let i = 0; i < n - 1; i++) cells.push([i / (n - 1), 0.6, 1 / (n - 1), 0.4]);
    return cells;
  }
  function layoutsFor(n) {
    const L = {
      1: [['Một ảnh', [[0, 0, 1, 1]]]],
      2: [['2 cột', rows([2])], ['2 hàng', rows([1, 1])]],
      3: [['3 cột', rows([3])], ['3 hàng', rows([1, 1, 1])], ['1 lớn trái + 2', bigLeft(3)], ['1 lớn trên + 2', bigTop(3)]],
      4: [['Lưới 2×2', rows([2, 2])], ['1 lớn trái + 3', bigLeft(4)], ['1 lớn trên + 3', bigTop(4)], ['4 cột', rows([4])]],
      5: [['2 trên + 3 dưới', rows([2, 3])], ['3 trên + 2 dưới', rows([3, 2])], ['1 lớn trên + 4', bigTop(5)], ['2 cột trái + 3 cột phải', cols([2, 3])]],
      6: [['Lưới 3×2', rows([3, 3])], ['Lưới 2×3', rows([2, 2, 2])], ['1 lớn trên + 5', bigTop(6)]],
      7: [['3 trên + 4 dưới', rows([3, 4])], ['2 + 3 + 2', rows([2, 3, 2])], ['4 trên + 3 dưới', rows([4, 3])]],
      8: [['Lưới 4×2', rows([4, 4])], ['Lưới 2×4', rows([2, 2, 2, 2])], ['3 + 2 + 3', rows([3, 2, 3])]],
      9: [['Lưới 3×3', rows([3, 3, 3])], ['2 + 3 + 4', rows([2, 3, 4])]]
    };
    return (L[n] || []).map(function (x) { return { name: x[0], cells: x[1] }; });
  }

  function layoutIcon(cells) {
    let s = '<svg viewBox="0 0 40 40" width="40" height="40" aria-hidden="true">';
    cells.forEach(function (c) {
      s += '<rect x="' + (c[0] * 40 + 1.5) + '" y="' + (c[1] * 40 + 1.5) + '" width="' + Math.max(1, c[2] * 40 - 3) +
        '" height="' + Math.max(1, c[3] * 40 - 3) + '" rx="1.5" fill="currentColor"/>';
    });
    return s + '</svg>';
  }

  let ui = null;

  function render(box) {
    ui = { layout: 0 };
    ui.errors = Util.el('div', 'notice-list');
    const err = function (m) { Util.notice(ui.errors, m); };
    const reject = function (bad) { bad.forEach(function (f) { err(FileDrop.imageRejectText(f)); }); };

    ui.drop = FileDrop.create({ kind: 'image', multiple: true,
      title: 'Kéo thả 2–9 ảnh vào đây hoặc bấm để chọn', hint: 'JPG, PNG, WEBP.',
      onFiles: function (f) { ui.list.add(f); }, onReject: reject });
    ui.list = ImageList.create({ max: 9, onChange: update, onError: err });
    ui.more = FileDrop.create({ kind: 'image', multiple: true, compact: true, title: 'Thêm ảnh',
      onFiles: function (f) { ui.list.add(f); }, onReject: reject });

    // Khu chỉnh sửa: cột trái tùy chọn, cột phải xem trước
    const studio = Util.el('section', 'studio');
    const side = Util.el('div', 'studio-side');

    ui.layoutBox = Util.el('fieldset', 'choice');
    ui.layoutBox.appendChild(Util.el('legend', 'field-label', 'Bố cục'));
    ui.layoutRow = Util.el('div', 'layout-row');
    ui.layoutBox.appendChild(ui.layoutRow);

    ui.frame = Util.choice({ label: 'Khung', value: 'a4p', onChange: draw,
      options: Object.keys(FRAMES).map(function (k) { return { value: k, text: FRAMES[k].text }; }) });

    ui.gap = slider('Khoảng cách', 0, 60, 16);
    ui.radius = slider('Bo góc ảnh', 0, 60, 0);

    const bgBox = Util.el('fieldset', 'choice');
    bgBox.appendChild(Util.el('legend', 'field-label', 'Màu nền'));
    const bgRow = Util.el('div', 'choice-row');
    ui.bg = '#FFFFFF';
    const bgName = 'bg' + Math.random().toString(36).slice(2);
    BGS.forEach(function (b) {
      const lab = Util.el('label', 'choice-pill');
      const r = document.createElement('input');
      r.type = 'radio'; r.name = bgName; r.value = b.value; r.checked = b.value === ui.bg;
      r.addEventListener('change', function () { ui.bg = b.value; draw(); });
      const sw = Util.el('span', 'swatch');
      sw.dataset.bg = b.text;
      lab.append(r, sw, Util.el('span', null, b.text));
      bgRow.appendChild(lab);
    });
    const custom = Util.el('label', 'choice-pill');
    const cr = document.createElement('input');
    cr.type = 'radio'; cr.name = bgName; cr.value = 'custom';
    ui.color = document.createElement('input');
    ui.color.type = 'color';
    ui.color.value = '#E9DDD0';
    ui.color.className = 'color-input';
    ui.color.setAttribute('aria-label', 'Chọn màu nền khác');
    const useCustom = function () { cr.checked = true; ui.bg = ui.color.value; draw(); };
    cr.addEventListener('change', useCustom);
    ui.color.addEventListener('input', useCustom);
    custom.append(cr, ui.color, Util.el('span', null, 'Tự chọn'));
    bgRow.appendChild(custom);
    bgBox.appendChild(bgRow);

    const capLab = Util.el('label', 'check');
    ui.capOn = document.createElement('input');
    ui.capOn.type = 'checkbox';
    ui.capOn.addEventListener('change', function () { buildCaptions(); draw(); });
    capLab.append(ui.capOn, Util.el('span', null, 'Thêm chú thích dưới mỗi ảnh'));
    ui.caps = Util.el('div', 'caption-list');

    side.append(ui.layoutBox, ui.frame.el, ui.gap.el, ui.radius.el, bgBox, capLab, ui.caps);

    const stage = Util.el('div', 'studio-stage');
    ui.canvas = Util.el('canvas', 'collage-canvas');
    ui.canvas.setAttribute('aria-label', 'Xem trước ảnh ghép. Kéo ảnh trong ô để chọn phần giữ lại, kéo sang ô khác để đổi chỗ.');
    stage.append(ui.canvas, Util.el('p', 'field-hint', 'Kéo ảnh trong ô để chọn phần giữ lại. Kéo sang ô khác để đổi chỗ hai ảnh.'));
    studio.append(side, stage);

    ui.format = Util.choice({ label: 'Xuất ra', value: 'jpg', options: [{ value: 'jpg', text: 'Ảnh JPG' }, { value: 'pdf', text: 'PDF' }],
      onChange: function (v) {
        const n = ui.bar.name;
        n.value = n.value.replace(/\.(jpg|pdf)$/i, '') + (v === 'pdf' ? '.pdf' : '.jpg');
      } });
    ui.bar = Util.actionBar({ nameLabel: 'Tên file kết quả', nameValue: 'ghep-anh-' + Util.today() + '.jpg',
      button: 'Ghép và tải về', onGo: exportCollage });
    ui.bar.el.insertBefore(ui.format.el, ui.bar.el.firstChild.nextSibling);

    ui.work = Util.el('div');
    ui.work.append(ui.list.el, ui.more, studio, ui.bar.el);
    box.append(ui.drop, ui.errors, ui.work);

    setupPointer();
    ui.ro = new ResizeObserver(function () { draw(); });
    ui.ro.observe(stage);
    update();
  }

  function slider(label, min, max, value) {
    const lab = Util.el('label', 'field slider');
    const top = Util.el('span', 'slider-top');
    const out = Util.el('span', 'slider-out', String(value));
    top.append(Util.el('span', 'field-label', label), out);
    const r = document.createElement('input');
    r.type = 'range'; r.min = min; r.max = max; r.step = 1; r.value = value;
    r.addEventListener('input', function () { out.textContent = r.value; draw(); });
    lab.append(top, r);
    return { el: lab, get: function () { return Number(r.value); } };
  }

  function buildCaptions() {
    ui.caps.innerHTML = '';
    if (!ui.capOn.checked) return;
    ui.list.kept().forEach(function (it, k) {
      const lab = Util.el('label', 'field');
      lab.appendChild(Util.el('span', 'field-label', 'Ảnh ' + (k + 1) + ' · ' + it.name));
      const inp = document.createElement('input');
      inp.type = 'text';
      inp.value = it.caption || '';
      inp.placeholder = 'Ví dụ: Hiện trạng tường phía Bắc';
      inp.addEventListener('input', function () { it.caption = inp.value; draw(); });
      lab.appendChild(inp);
      ui.caps.appendChild(lab);
    });
  }

  function update() {
    if (!ui || !ui.bar) return;
    const n = ui.list.count();
    ui.drop.hidden = n > 0;
    ui.work.hidden = n === 0;
    const kept = ui.list.kept();

    // Đổi danh sách bố cục khi số ảnh đổi
    if (kept.length !== ui.lastN) {
      ui.lastN = kept.length;
      ui.layout = 0;
      ui.layoutRow.innerHTML = '';
      layoutsFor(kept.length).forEach(function (l, i) {
        const b = Util.el('button', 'layout-btn');
        b.type = 'button';
        b.title = l.name;
        b.setAttribute('aria-label', l.name);
        b.innerHTML = layoutIcon(l.cells);
        b.addEventListener('click', function () { ui.layout = i; markLayout(); update(); });
        ui.layoutRow.appendChild(b);
      });
      markLayout();
    }
    // Ô chú thích theo đúng thứ tự ảnh hiện tại (không dựng lại khi đang gõ)
    if (ui.capOn.checked && !ui.caps.contains(document.activeElement)) buildCaptions();

    ui.bar.summary.textContent = kept.length < 2
      ? 'Cần ít nhất 2 ảnh để ghép.'
      : kept.length + ' ảnh · ' + layoutsFor(kept.length)[ui.layout].name;
    ui.bar.go.disabled = kept.length < 2 || ui.list.loading() || ui.busy;
    draw();
  }

  function markLayout() {
    ui.layoutRow.querySelectorAll('.layout-btn').forEach(function (b, i) {
      b.setAttribute('aria-pressed', String(i === ui.layout));
    });
  }

  /* ----- Vẽ ----- */
  function rotated(it) {
    // Ảnh đã xoay, thu về tối đa 2400 px, lưu lại để vẽ nhanh
    if (!it.rc || it.rcRot !== it.rotation) {
      it.rc = ImageTools.render(it.pic, { rotation: it.rotation, maxSide: 2400 });
      it.rcRot = it.rotation;
    }
    return it.rc;
  }

  function geometry(W, H) {
    const kept = ui.list.kept();
    const lay = layoutsFor(kept.length)[ui.layout];
    if (!lay) return null;
    const short = Math.min(W, H);
    const gap = ui.gap.get() * short / 1000;
    const radius = ui.radius.get() * short / 1000;
    const caps = ui.capOn.checked;
    const font = Math.max(10, short * 0.024);
    const band = caps ? font * 2 : 0;
    const aw = W - gap, ah = H - gap;
    const cells = lay.cells.map(function (c, i) {
      const x = gap + c[0] * aw, y = gap + c[1] * ah;
      const w = c[2] * aw - gap, h = c[3] * ah - gap;
      return { i: i, it: kept[i], x: x, y: y, w: w, h: h, ih: Math.max(1, h - band) };
    });
    return { cells: cells, radius: radius, font: font, band: band };
  }

  function cover(cell) {
    const src = rotated(cell.it);
    const s = Math.max(cell.w / src.width, cell.ih / src.height);
    const dw = src.width * s, dh = src.height * s;
    const pan = cell.it.pan || { x: 0.5, y: 0.5 };
    return { src: src, dw: dw, dh: dh, dx: cell.x + (cell.w - dw) * pan.x, dy: cell.y + (cell.ih - dh) * pan.y };
  }

  function roundRect(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function paint(ctx, W, H, highlight) {
    const g = geometry(W, H);
    ctx.fillStyle = ui.bg;
    ctx.fillRect(0, 0, W, H);
    if (!g) return g;
    const dark = luminance(ui.bg) < 0.45;
    g.cells.forEach(function (cell) {
      if (!cell.it) return;
      const c = cover(cell);
      ctx.save();
      roundRect(ctx, cell.x, cell.y, cell.w, cell.ih, g.radius);
      ctx.clip();
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(c.src, c.dx, c.dy, c.dw, c.dh);
      ctx.restore();
      if (g.band) {
        const text = cell.it.caption || '';
        if (text) {
          ctx.fillStyle = dark ? '#F4ECE6' : '#2B2326';
          ctx.font = '500 ' + g.font + 'px "Be Vietnam Pro", system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(fitText(ctx, text, cell.w - g.font), cell.x + cell.w / 2, cell.y + cell.ih + g.band / 2);
        }
      }
      if (highlight && highlight.target === cell.i) {
        ctx.save();
        ctx.strokeStyle = '#A07A45';
        ctx.lineWidth = Math.max(3, W / 200);
        ctx.setLineDash([ctx.lineWidth * 3, ctx.lineWidth * 2]);
        roundRect(ctx, cell.x, cell.y, cell.w, cell.ih, g.radius);
        ctx.stroke();
        ctx.restore();
      }
    });
    return g;
  }

  function fitText(ctx, t, max) {
    if (ctx.measureText(t).width <= max) return t;
    while (t.length > 1 && ctx.measureText(t + '…').width > max) t = t.slice(0, -1);
    return t + '…';
  }

  function luminance(hex) {
    const n = parseInt(hex.slice(1), 16);
    return (0.299 * (n >> 16 & 255) + 0.587 * (n >> 8 & 255) + 0.114 * (n & 255)) / 255;
  }

  function draw() {
    if (!ui || !ui.canvas || ui.work.hidden) return;
    const f = FRAMES[ui.frame.get()];
    const stage = ui.canvas.parentElement;
    const maxW = Math.min(stage.clientWidth, 640);
    const maxH = Math.max(320, window.innerHeight - 220);
    const s = Math.min(maxW / f.w, maxH / f.h);
    const w = Math.round(f.w * s), h = Math.round(f.h * s);
    const ratio = window.devicePixelRatio || 1;
    ui.canvas.width = Math.round(w * ratio);
    ui.canvas.height = Math.round(h * ratio);
    ui.canvas.style.width = w + 'px';
    ui.canvas.style.height = h + 'px';
    ui.view = { w: w, h: h, ratio: ratio };
    const ctx = ui.canvas.getContext('2d');
    ctx.scale(ratio, ratio);
    ui.geo = paint(ctx, w, h, ui.drag);
  }

  /* ----- Kéo ảnh trong ô / kéo sang ô khác ----- */
  function setupPointer() {
    const cv = ui.canvas;
    function at(e) {
      const r = cv.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    }
    function cellAt(p) {
      if (!ui.geo) return null;
      return ui.geo.cells.find(function (c) { return c.it && p.x >= c.x && p.x <= c.x + c.w && p.y >= c.y && p.y <= c.y + c.h; }) || null;
    }
    cv.addEventListener('pointerdown', function (e) {
      const p = at(e);
      const cell = cellAt(p);
      if (!cell) return;
      cv.setPointerCapture(e.pointerId);
      const c = cover(cell);
      ui.drag = { cell: cell, start: p, pan: Object.assign({ x: 0.5, y: 0.5 }, cell.it.pan), ox: c.dw - cell.w, oy: c.dh - cell.ih, target: null };
      cv.classList.add('is-dragging');
    });
    cv.addEventListener('pointermove', function (e) {
      const d = ui.drag;
      if (!d) {
        cv.classList.toggle('can-drag', !!cellAt(at(e)));
        return;
      }
      const p = at(e);
      const over = cellAt(p);
      if (over && over.i !== d.cell.i) {
        d.target = over.i;
      } else {
        d.target = null;
        const it = d.cell.it;
        it.pan = {
          x: d.ox > 0.5 ? clamp(d.pan.x - (p.x - d.start.x) / d.ox) : 0.5,
          y: d.oy > 0.5 ? clamp(d.pan.y - (p.y - d.start.y) / d.oy) : 0.5
        };
      }
      draw();
    });
    function end() {
      const d = ui.drag;
      if (!d) return;
      ui.drag = null;
      cv.classList.remove('is-dragging');
      if (d.target != null) {
        const a = d.cell.it;
        const b = ui.geo.cells[d.target].it;
        a.pan = Object.assign({}, d.pan);
        ui.list.swap(a, b);
      } else draw();
    }
    cv.addEventListener('pointerup', end);
    cv.addEventListener('pointercancel', end);
  }

  function clamp(v) { return Math.max(0, Math.min(1, v)); }

  /* ----- Xuất ----- */
  function exportCollage() {
    const kept = ui.list.kept();
    if (kept.length < 2) return;
    ui.busy = true;
    update();
    ui.bar.setStatus('Đang ghép ảnh…');
    const f = FRAMES[ui.frame.get()];
    const pdf = ui.format.get() === 'pdf';
    const name = Util.safeFileName(ui.bar.name.value.replace(/\.(jpg|pdf)$/i, ''), pdf ? '.pdf' : '.jpg');

    // Chờ font tải xong để chú thích vẽ đúng font
    document.fonts.ready.then(function () {
      const c = document.createElement('canvas');
      c.width = f.w;
      c.height = f.h;
      paint(c.getContext('2d'), f.w, f.h, null);
      return ImageTools.toBlob(c, 'image/jpeg', 0.92);
    }).then(function (blob) {
      if (!pdf) return blob;
      return Promise.all([Util.pdfLib(), blob.arrayBuffer()]).then(function (r) {
        return r[0].PDFDocument.create().then(function (doc) {
          return doc.embedJpg(r[1]).then(function (img) {
            const pw = f.w * PT_PER_PX, ph = f.h * PT_PER_PX;
            doc.addPage([pw, ph]).drawImage(img, { x: 0, y: 0, width: pw, height: ph });
            doc.setTitle(name.replace(/\.pdf$/i, ''));
            doc.setProducer('PDF Tool - TLG Legal Team');
            return doc.save();
          });
        });
      }).then(function (bytes) { return new Blob([bytes], { type: 'application/pdf' }); });
    }).then(function (blob) {
      Util.download(blob, name);
      if (ui) ui.bar.setStatus('Xong. Đã tải về ' + name + ' (' + Util.formatBytes(blob.size) + ').', 'ok');
    }).catch(function (e) {
      if (ui) ui.bar.setStatus('Không ghép được. ' + (e.message || ''), 'error');
    }).then(function () { if (ui) { ui.busy = false; update(); } });
  }

  function destroy() {
    if (!ui) return;
    if (ui.ro) ui.ro.disconnect();
    ui.list.destroy();
    ui = null;
  }

  window.ToolPages['ghep-anh'] = { render: render, destroy: destroy };
})();
