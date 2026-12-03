/* Công cụ Ảnh ↔ PDF: hai chiều trong một trang, chuyển bằng hai nút ở đầu. */
(function () {
  'use strict';

  window.ToolPages = window.ToolPages || {};

  const PAPER = { a4: [595.28, 841.89], a5: [419.53, 595.28], letter: [612, 792] };
  const MARGIN = { none: 0, small: 20, medium: 42 };

  let ui = null;

  function render(box) {
    ui = { box: box };

    const tabs = Util.el('div', 'seg');
    tabs.setAttribute('role', 'tablist');
    const t1 = segBtn('Ảnh → PDF', 'img2pdf');
    const t2 = segBtn('PDF → Ảnh', 'pdf2img');
    tabs.append(t1, t2);

    ui.p1 = Util.el('div', 'tab-panel');
    ui.p2 = Util.el('div', 'tab-panel');
    box.append(tabs, ui.p1, ui.p2);

    function segBtn(text, id) {
      const b = Util.el('button', 'seg-btn', text);
      b.type = 'button';
      b.setAttribute('role', 'tab');
      b.addEventListener('click', function () { show(id); });
      b.dataset.id = id;
      return b;
    }
    function show(id) {
      tabs.querySelectorAll('.seg-btn').forEach(function (b) { b.setAttribute('aria-selected', String(b.dataset.id === id)); });
      ui.p1.hidden = id !== 'img2pdf';
      ui.p2.hidden = id !== 'pdf2img';
      if (id === 'img2pdf' && !ui.a) buildImg2Pdf();
      if (id === 'pdf2img' && !ui.b) buildPdf2Img();
    }
    show('img2pdf');
  }

  /* =================== Ảnh → PDF =================== */
  function buildImg2Pdf() {
    const a = ui.a = {};
    const p = ui.p1;
    a.errors = Util.el('div', 'notice-list');
    const err = function (msg) { Util.notice(a.errors, msg); };
    const reject = function (bad) { bad.forEach(function (f) { err(FileDrop.imageRejectText(f)); }); };

    a.drop = FileDrop.create({
      kind: 'image', multiple: true,
      title: 'Kéo thả ảnh vào đây hoặc bấm để chọn',
      hint: 'JPG, PNG, WEBP. Chọn được nhiều ảnh cùng lúc.',
      onFiles: function (f) { a.list.add(f); }, onReject: reject
    });
    a.list = ImageList.create({ onChange: update, onError: err });
    a.more = FileDrop.create({ kind: 'image', multiple: true, compact: true, title: 'Thêm ảnh',
      onFiles: function (f) { a.list.add(f); }, onReject: reject });

    // Tùy chọn
    const opts = Util.el('section', 'options');
    a.paper = Util.choice({ label: 'Khổ giấy', value: 'a4', onChange: update, options: [
      { value: 'a4', text: 'A4' }, { value: 'a5', text: 'A5' }, { value: 'letter', text: 'Letter' }, { value: 'fit', text: 'Vừa khít ảnh' }] });
    a.orient = Util.choice({ label: 'Hướng giấy', value: 'auto', onChange: update, options: [
      { value: 'auto', text: 'Tự động theo ảnh' }, { value: 'portrait', text: 'Dọc' }, { value: 'landscape', text: 'Ngang' }] });
    a.margin = Util.choice({ label: 'Lề', value: 'small', onChange: update, options: [
      { value: 'none', text: 'Không' }, { value: 'small', text: 'Nhỏ' }, { value: 'medium', text: 'Vừa' }] });
    a.quality = Util.choice({ label: 'Dung lượng', value: 'keep', onChange: update, options: [
      { value: 'keep', text: 'Giữ nguyên chất lượng' }, { value: 'small', text: 'Giảm dung lượng (gửi email)' }] });
    const grid = Util.el('div', 'options-grid');
    grid.append(a.paper.el, a.orient.el, a.margin.el, a.quality.el);
    const prevBox = Util.el('div', 'paper-preview');
    a.preview = Util.el('canvas', 'paper-canvas');
    a.previewCap = Util.el('span', 'paper-cap');
    prevBox.append(a.preview, a.previewCap);
    opts.append(grid, prevBox);

    a.bar = Util.actionBar({ nameLabel: 'Tên file kết quả', nameValue: 'anh-' + Util.today() + '.pdf',
      button: 'Tạo PDF và tải về', onGo: makePdf });

    a.work = Util.el('div');
    a.work.append(a.list.el, a.more, opts, a.bar.el);
    p.append(a.drop, a.errors, a.work);
    update();
  }

  function pageFor(a, size) {
    // size: kích thước ảnh (px) sau khi xoay. Trả về khổ trang (pt) và vị trí ảnh.
    const paper = a.paper.get();
    if (paper === 'fit') {
      const w = size.w * 0.75, h = size.h * 0.75; // 96 điểm ảnh/inch → 72 pt/inch
      return { pw: w, ph: h, x: 0, y: 0, w: w, h: h };
    }
    let pw = PAPER[paper][0], ph = PAPER[paper][1];
    const o = a.orient.get();
    const landscape = o === 'landscape' || (o === 'auto' && size.w > size.h);
    if (landscape) { const t = pw; pw = ph; ph = t; }
    const m = MARGIN[a.margin.get()];
    const s = Math.min((pw - 2 * m) / size.w, (ph - 2 * m) / size.h);
    const w = size.w * s, h = size.h * s;
    return { pw: pw, ph: ph, x: (pw - w) / 2, y: (ph - h) / 2, w: w, h: h };
  }

  function update() {
    if (!ui || !ui.a || !ui.a.bar) return;
    const a = ui.a;
    const n = a.list.count();
    a.drop.hidden = n > 0;
    a.work.hidden = n === 0;
    const fit = a.paper.get() === 'fit';
    a.orient.disable(fit);
    a.margin.disable(fit);

    const kept = a.list.kept();
    a.bar.summary.textContent = kept.length ? kept.length + ' ảnh → ' + kept.length + ' trang PDF' : 'Chưa có ảnh nào.';
    a.bar.go.disabled = !kept.length || a.list.loading() || a.busy;
    drawPreview(a, kept[0]);
  }

  function drawPreview(a, it) {
    const c = a.preview;
    const ctx = c.getContext('2d');
    const size = it ? ImageTools.size(it.pic, it.rotation) : { w: 3, h: 4 };
    const pg = pageFor(a, size);
    const box = 150;
    const s = box / Math.max(pg.pw, pg.ph);
    const ratio = window.devicePixelRatio || 1;
    c.width = Math.round(pg.pw * s * ratio);
    c.height = Math.round(pg.ph * s * ratio);
    c.style.width = Math.round(pg.pw * s) + 'px';
    c.style.height = Math.round(pg.ph * s) + 'px';
    ctx.scale(s * ratio, s * ratio);
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, pg.pw, pg.ph);
    if (it) {
      const t = ImageTools.render(it.pic, { rotation: it.rotation, maxSide: 400 });
      ctx.drawImage(t, pg.x, pg.y, pg.w, pg.h);
    } else {
      ctx.fillStyle = '#EFE8DF';
      ctx.fillRect(pg.x, pg.y, pg.w, pg.h);
    }
    a.previewCap.textContent = it ? 'Xem trước trang đầu' : 'Xem trước';
  }

  function makePdf() {
    const a = ui.a;
    const kept = a.list.kept();
    if (!kept.length) return;
    a.busy = true;
    update();
    const small = a.quality.get() === 'small';
    const name = Util.safeFileName(a.bar.name.value, '.pdf');

    Util.pdfLib().then(function (PDFLib) {
      return PDFLib.PDFDocument.create().then(function (doc) {
        return Util.series(kept, function (it, i) {
          a.bar.setStatus('Đang thêm ảnh ' + (i + 1) + '/' + kept.length + '…');
          const png = !small && ImageTools.mime(it.file) === 'image/png';
          const canvas = ImageTools.render(it.pic, { rotation: it.rotation, maxSide: small ? 2000 : null, background: png ? null : '#ffffff' });
          return ImageTools.toBlob(canvas, png ? 'image/png' : 'image/jpeg', small ? 0.75 : 0.92).then(function (blob) {
            return blob.arrayBuffer();
          }).then(function (buf) {
            return png ? doc.embedPng(buf) : doc.embedJpg(buf);
          }).then(function (img) {
            const pg = pageFor(a, { w: canvas.width, h: canvas.height });
            const page = doc.addPage([pg.pw, pg.ph]);
            page.drawImage(img, { x: pg.x, y: pg.y, width: pg.w, height: pg.h });
            canvas.width = canvas.height = 0;
          });
        }).then(function () {
          a.bar.setStatus('Đang tạo file…');
          doc.setTitle(name.replace(/\.pdf$/i, ''));
          doc.setProducer('PDF Tool - TLG Legal Team');
          return doc.save();
        });
      });
    }).then(function (bytes) {
      Util.download(new Blob([bytes], { type: 'application/pdf' }), name);
      a.bar.setStatus('Xong. Đã tải về ' + name + ' (' + Util.formatBytes(bytes.length) + ').', 'ok');
    }).catch(function (e) {
      a.bar.setStatus('Không tạo được PDF. ' + (e.message || ''), 'error');
    }).then(function () { a.busy = false; update(); });
  }

  /* =================== PDF → Ảnh =================== */
  function buildPdf2Img() {
    const b = ui.b = {};
    const p = ui.p2;
    b.errors = Util.el('div', 'notice-list');
    b.drop = FileDrop.create({
      title: 'Kéo thả một file PDF vào đây hoặc bấm để chọn',
      hint: 'Mỗi trang PDF thành một ảnh.',
      onFiles: function (l) { loadPdf(l[0]); },
      onReject: function (bad) { Util.notice(b.errors, bad[0].name + ': không phải file PDF.'); }
    });
    b.work = Util.el('div');
    b.work.hidden = true;
    p.append(b.drop, b.errors, b.work);
  }

  function loadPdf(file) {
    const b = ui.b;
    b.errors.innerHTML = '';
    b.drop.classList.add('is-busy');
    Util.readBytes(file).then(Util.openPdf).then(function (doc) {
      if (!ui) { doc.destroy(); return; }
      clearPdf();
      b.doc = doc;
      b.name = file.name;
      buildPdfWork(file);
    }).catch(function (e) {
      Util.notice(b.errors, file.name + ': ' + e.message);
    }).then(function () { if (ui) b.drop.classList.remove('is-busy'); });
  }

  function clearPdf() {
    const b = ui && ui.b;
    if (!b || !b.doc) return;
    if (b.grid) b.grid.destroy();
    b.doc.destroy();
    b.doc = null;
  }

  function buildPdfWork(file) {
    const b = ui.b;
    b.drop.hidden = true;
    b.work.hidden = false;
    b.work.innerHTML = '';

    const info = Util.el('div', 'file-block file-single');
    const head = Util.el('div', 'fb-head');
    head.innerHTML = '<span class="fb-icon">' + Icons.svg('file', 20) + '</span>';
    const meta = Util.el('div', 'fb-info');
    const nm = Util.el('span', 'fb-name', file.name);
    nm.title = file.name;
    meta.append(nm, Util.el('span', 'fb-meta', b.doc.numPages + ' trang · ' + Util.formatBytes(file.size)));
    const change = Util.el('button', 'btn btn-ghost');
    change.type = 'button';
    change.innerHTML = Icons.svg('upload', 16) + '<span>Đổi file</span>';
    change.addEventListener('click', function () { b.drop.input.click(); });
    head.append(meta, change);
    info.appendChild(head);

    const opts = Util.el('section', 'options');
    b.format = Util.choice({ label: 'Định dạng ảnh', value: 'jpg', onChange: update2, options: [
      { value: 'jpg', text: 'JPG (nhẹ)' }, { value: 'png', text: 'PNG (nét, nặng hơn)' }] });
    b.dpi = Util.choice({ label: 'Độ nét', value: '150', onChange: update2, options: [
      { value: '96', text: 'Thường (xem màn hình)' }, { value: '150', text: 'Rõ (in ấn)' }, { value: '300', text: 'Rất rõ (phóng to)' }] });
    const g = Util.el('div', 'options-grid');
    g.append(b.format.el, b.dpi.el);
    opts.appendChild(g);

    b.grid = PageGrid.create({ doc: b.doc, mode: 'delete', onChange: update2 });
    b.bar = Util.actionBar({ button: 'Xuất ảnh và tải về', onGo: exportImages });
    b.work.append(info, opts, b.grid.el, b.bar.el);
    update2();
  }

  function update2() {
    const b = ui && ui.b;
    if (!b || !b.bar) return;
    const n = b.grid.kept().length;
    b.bar.summary.textContent = n ? n + ' trang → ' + n + ' ảnh ' + b.format.get().toUpperCase() + (n > 1 ? ', tải về dạng .zip' : '') : 'Chưa có trang nào để xuất.';
    b.bar.setButton(n > 1 ? 'Xuất ảnh và tải về (.zip)' : 'Xuất ảnh và tải về');
    b.bar.go.disabled = !n || b.busy;
  }

  function exportImages() {
    const b = ui.b;
    const pages = b.grid.kept();
    if (!pages.length) return;
    b.busy = true;
    update2();
    const png = b.format.get() === 'png';
    const type = png ? 'image/png' : 'image/jpeg';
    const ext = png ? '.png' : '.jpg';
    const scale = Number(b.dpi.get()) / 72;
    const base = Util.baseName(b.name);
    const total = b.doc.numPages;

    Util.series(pages, function (i, k) {
      b.bar.setStatus('Đang xuất trang ' + (i + 1) + ' (' + (k + 1) + '/' + pages.length + ')…');
      return b.doc.getPage(i + 1).then(function (page) {
        const base1 = page.getViewport({ scale: 1 });
        // Giới hạn cạnh dài 10.000 px để trình duyệt không hết bộ nhớ
        const s = Math.min(scale, 10000 / Math.max(base1.width, base1.height));
        const vp = page.getViewport({ scale: s });
        const c = document.createElement('canvas');
        c.width = Math.floor(vp.width);
        c.height = Math.floor(vp.height);
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, c.width, c.height);
        return page.render({ canvasContext: ctx, viewport: vp }).promise.then(function () {
          page.cleanup();
          return ImageTools.toBlob(c, type, 0.92);
        }).then(function (blob) {
          c.width = c.height = 0;
          return { name: base + '_trang-' + Util.pad(i + 1, total) + ext, blob: blob };
        });
      });
    }).then(function (out) {
      if (out.length === 1) {
        Util.download(out[0].blob, out[0].name);
        return 'Xong. Đã tải về ' + out[0].name + ' (' + Util.formatBytes(out[0].blob.size) + ').';
      }
      b.bar.setStatus('Đang nén thành file .zip…');
      return Util.jszip().then(function (JSZip) {
        const zip = new JSZip();
        out.forEach(function (o) { zip.file(o.name, o.blob); });
        return zip.generateAsync({ type: 'blob', compression: 'STORE' });
      }).then(function (blob) {
        const zn = base + '_anh.zip';
        Util.download(blob, zn);
        return 'Xong. Đã tải về ' + zn + ' (' + out.length + ' ảnh, ' + Util.formatBytes(blob.size) + ').';
      });
    }).then(function (msg) {
      if (ui) b.bar.setStatus(msg, 'ok');
    }).catch(function (e) {
      if (ui) b.bar.setStatus('Không xuất được ảnh. ' + (e.message || ''), 'error');
    }).then(function () { if (ui) { b.busy = false; update2(); } });
  }

  function destroy() {
    if (ui && ui.a) ui.a.list.destroy();
    clearPdf();
    ui = null;
  }

  window.ToolPages['anh-pdf'] = { render: render, destroy: destroy };
})();
