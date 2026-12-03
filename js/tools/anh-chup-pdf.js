/* Công cụ Ảnh chụp → PDF: ảnh chụp giấy tờ → làm phẳng theo 4 góc, bộ lọc tài liệu,
   nhận dạng chữ (OCR) để PDF tìm được chữ. Mọi xử lý chạy trên máy, ảnh không gửi đi đâu. */
(function () {
  'use strict';

  window.ToolPages = window.ToolPages || {};

  const A4 = [595.28, 841.89];
  const QUALITY = {
    small: { side: 1600, q: 0.7 },
    medium: { side: 2400, q: 0.82 },
    high: { side: 3400, q: 0.9 }
  };

  let ui = null;

  function render(box) {
    ui = { filter: 'color' };
    ui.errors = Util.el('div', 'notice-list');
    const err = function (m) { Util.notice(ui.errors, m); };
    const reject = function (bad) { bad.forEach(function (f) { err(FileDrop.imageRejectText(f)); }); };

    ui.drop = FileDrop.create({ kind: 'image', multiple: true,
      title: 'Kéo thả ảnh chụp giấy tờ vào đây hoặc bấm để chọn',
      hint: 'Chọn được nhiều trang cùng lúc. Ảnh được xử lý ngay trên máy bạn.',
      onFiles: function (f) { ui.list.add(f); }, onReject: reject });

    // Nút chụp bằng camera (chỉ hiện trên điện thoại, máy tính bảng)
    ui.camInput = document.createElement('input');
    ui.camInput.type = 'file';
    ui.camInput.accept = 'image/*';
    ui.camInput.setAttribute('capture', 'environment');
    ui.camInput.className = 'visually-hidden';
    ui.camInput.addEventListener('change', function () {
      const files = Array.from(ui.camInput.files || []);
      ui.camInput.value = '';
      const ok = files.filter(Util.isImage);
      if (files.length && !ok.length) reject(files);
      if (!ok.length) return;
      ui.list.add(ok);
      ui.camBar.hidden = false;
      ui.camMsg.textContent = 'Đã thêm trang ' + ui.list.count() + '.';
    });
    const camBtn = Util.el('button', 'btn btn-primary cam-btn');
    camBtn.type = 'button';
    camBtn.innerHTML = Icons.svg('scan', 18) + '<span>Chụp ảnh bằng camera</span>';
    camBtn.addEventListener('click', function () { ui.camInput.click(); });

    ui.camBar = Util.el('div', 'cam-bar');
    ui.camBar.hidden = true;
    ui.camMsg = Util.el('span', 'cam-msg');
    const nextBtn = Util.el('button', 'btn btn-primary btn-sm', 'Chụp trang tiếp');
    nextBtn.type = 'button';
    nextBtn.addEventListener('click', function () { ui.camInput.click(); });
    const doneBtn = Util.el('button', 'btn btn-ghost btn-sm', 'Xong');
    doneBtn.type = 'button';
    doneBtn.addEventListener('click', function () { ui.camBar.hidden = true; });
    ui.camBar.append(ui.camMsg, nextBtn, doneBtn);

    ui.start = Util.el('div', 'scan-start');
    ui.start.append(ui.drop, camBtn, ui.camInput);

    ui.list = ImageList.create({
      onChange: update, onError: err,
      onLoaded: function (it) {
        // Tự tìm mép tờ giấy; không chắc chắn thì để 4 góc ở mép ảnh cho người dùng kéo
        let found = null;
        try { found = Scan.detect(Scan.source(it, 'small')); } catch (e) { found = null; }
        it.scan = { corners: found || Scan.FULL.map(function (p) { return p.slice(); }), auto: !!found, filter: ui.filter };
      },
      onRotate: function (it) { if (it.scan) it.scan.corners = Scan.rotateCorners(it.scan.corners); },
      onOpen: openEditor,
      thumb: function (it) { return Scan.process(Scan.source(it, 'small'), it.scan.corners, it.scan.filter, 320); }
    });
    ui.listHint = Util.el('p', 'field-hint', 'Bấm vào một trang để kéo 4 góc tờ giấy và chọn bộ lọc.');

    const moreRow = Util.el('div', 'scan-more');
    ui.more = FileDrop.create({ kind: 'image', multiple: true, compact: true, title: 'Thêm ảnh',
      onFiles: function (f) { ui.list.add(f); }, onReject: reject });
    const camMore = Util.el('button', 'btn btn-ghost cam-btn');
    camMore.type = 'button';
    camMore.innerHTML = Icons.svg('scan', 18) + '<span>Chụp thêm</span>';
    camMore.addEventListener('click', function () { ui.camInput.click(); });
    moreRow.append(ui.more, camMore);

    // Tùy chọn xuất
    const opts = Util.el('section', 'options');
    ui.paper = Util.choice({ label: 'Khổ giấy', value: 'a4', onChange: update, options: [
      { value: 'a4', text: 'A4' }, { value: 'fit', text: 'Vừa khít ảnh' }] });
    ui.quality = Util.choice({ label: 'Dung lượng', value: 'medium', onChange: update, options: [
      { value: 'small', text: 'Nhẹ (gửi email)' }, { value: 'medium', text: 'Vừa' }, { value: 'high', text: 'Cao (lưu trữ)' }] });
    const grid = Util.el('div', 'options-grid');
    grid.append(ui.paper.el, ui.quality.el);

    const ocrLab = Util.el('label', 'check');
    ui.ocr = document.createElement('input');
    ui.ocr.type = 'checkbox';
    ui.ocr.checked = true;
    ui.ocr.addEventListener('change', update);
    ocrLab.append(ui.ocr, Util.el('span', null, 'Nhận dạng chữ để tìm kiếm được (OCR), tiếng Việt và tiếng Anh'));
    const txtLab = Util.el('label', 'check');
    ui.txt = document.createElement('input');
    ui.txt.type = 'checkbox';
    txtLab.append(ui.txt, Util.el('span', null, 'Tải thêm file .txt chứa chữ nhận dạng được'));
    ui.ocrNote = Util.el('p', 'field-hint',
      'Lần đầu dùng OCR, trình duyệt tải bộ nhận dạng khoảng 12 MB (chỉ một lần). Mỗi trang mất khoảng 5–15 giây. ' +
      'Chữ viết tay, con dấu, chữ ký không nhận thành chữ nhưng vẫn giữ nguyên hình.');
    const ocrBox = Util.el('div', 'ocr-box');
    ocrBox.append(ocrLab, txtLab, ui.ocrNote);
    opts.append(grid, ocrBox);

    ui.bar = Util.actionBar({ nameLabel: 'Tên file kết quả', nameValue: 'scan-' + Util.today() + '.pdf',
      button: 'Tạo PDF và tải về', onGo: makePdf });
    ui.cancel = Util.el('button', 'btn btn-ghost', 'Hủy');
    ui.cancel.type = 'button';
    ui.cancel.hidden = true;
    ui.cancel.addEventListener('click', function () { ui.cancelled = true; Ocr.cancel(); ui.bar.setStatus('Đang hủy…'); });
    ui.bar.go.after(ui.cancel);

    ui.work = Util.el('div');
    ui.work.append(ui.list.el, ui.listHint, moreRow, opts, ui.bar.el);
    box.append(ui.start, ui.camBar, ui.errors, ui.work);
    update();
  }

  function openEditor(it) {
    const kept = ui.list.kept();
    let i = kept.indexOf(it);
    if (i === -1) return;
    ScanEditor.open({
      items: kept, index: i,
      onChange: function () {},
      onApplyAll: function (f) {
        ui.filter = f;
        ui.list.kept().forEach(function (x) { x.scan.filter = f; });
      },
      onClose: function () {
        if (!ui) return;
        ui.list.kept().forEach(function (x) { Scan.release(x); ui.list.redraw(x); });
      }
    });
  }

  function update() {
    if (!ui || !ui.bar) return;
    const n = ui.list.count();
    ui.start.hidden = n > 0;
    ui.work.hidden = n === 0;
    ui.txt.disabled = !ui.ocr.checked;
    ui.txt.parentElement.classList.toggle('is-disabled', !ui.ocr.checked);
    const kept = ui.list.kept();
    ui.bar.summary.textContent = kept.length
      ? kept.length + ' trang' + (ui.ocr.checked ? ' · có nhận dạng chữ' : '')
      : 'Chưa có trang nào.';
    ui.bar.go.disabled = !kept.length || ui.list.loading() || ui.busy;
  }

  function pageRect(w, h) {
    if (ui.paper.get() === 'fit') {
      const pw = w * 72 / 200, ph = h * 72 / 200;
      return { pw: pw, ph: ph, x: 0, y: 0, w: pw, h: ph };
    }
    let pw = A4[0], ph = A4[1];
    if (w > h) { pw = A4[1]; ph = A4[0]; }
    const s = Math.min(pw / w, ph / h);
    const iw = w * s, ih = h * s;
    return { pw: pw, ph: ph, x: (pw - iw) / 2, y: (ph - ih) / 2, w: iw, h: ih };
  }

  function makePdf() {
    const kept = ui.list.kept();
    if (!kept.length) return;
    ui.busy = true;
    ui.cancelled = false;
    ui.cancel.hidden = false;
    update();
    const useOcr = ui.ocr.checked;
    const wantTxt = useOcr && ui.txt.checked;
    const Q = QUALITY[ui.quality.get()];
    const name = Util.safeFileName(ui.bar.name.value, '.pdf');
    const texts = [];

    function check() { if (ui.cancelled) { const e = new Error('cancel'); e.cancel = true; throw e; } }

    Util.pdfLib().then(function (PDFLib) {
      return PDFLib.PDFDocument.create().then(function (doc) {
        return Util.series(kept, function (it, i) {
          check();
          const label = 'Trang ' + (i + 1) + '/' + kept.length;
          ui.bar.setStatus(label + ': đang làm phẳng và lọc ảnh…');
          // Nhường một nhịp để dòng trạng thái kịp hiện ra
          return new Promise(function (r) { setTimeout(r, 30); }).then(function () {
            const full = Scan.source(it, 'full');
            const out = Scan.process(full, it.scan.corners, it.scan.filter, Q.side);
            full.width = full.height = 0;
            const png = it.scan.filter === 'bw';
            return ImageTools.toBlob(out, png ? 'image/png' : 'image/jpeg', Q.q).then(function (blob) {
              return blob.arrayBuffer();
            }).then(function (buf) {
              check();
              return png ? doc.embedPng(buf) : doc.embedJpg(buf);
            }).then(function (img) {
              const r = pageRect(out.width, out.height);
              const page = doc.addPage([r.pw, r.ph]);
              page.drawImage(img, { x: r.x, y: r.y, width: r.w, height: r.h });
              if (!useOcr) { out.width = out.height = 0; return; }
              return Ocr.recognize(out, function (msg) {
                if (msg && !ui.cancelled) ui.bar.setStatus(label + ': ' + msg);
              }).then(function (res) {
                check();
                out.width = out.height = 0;
                texts.push(res.text);
                if (!res.pdf) return;
                // Đặt lớp chữ ẩn của Tesseract chồng đúng lên ảnh
                return PDFLib.PDFDocument.load(res.pdf).then(function (tdoc) {
                  return doc.embedPage(tdoc.getPage(0));
                }).then(function (emb) {
                  page.drawPage(emb, { x: r.x, y: r.y, width: r.w, height: r.h });
                });
              });
            });
          });
        }).then(function () {
          check();
          ui.bar.setStatus('Đang tạo file…');
          doc.setTitle(name.replace(/\.pdf$/i, ''));
          doc.setProducer('PDF Tool - TLG Legal Team');
          return doc.save();
        });
      });
    }).then(function (bytes) {
      Util.download(new Blob([bytes], { type: 'application/pdf' }), name);
      if (wantTxt) {
        const body = texts.map(function (t, i) { return '--- Trang ' + (i + 1) + ' ---\n\n' + t.trim(); }).join('\n\n');
        // Thêm BOM để Notepad mở đúng tiếng Việt
        Util.download(new Blob(['﻿' + body], { type: 'text/plain;charset=utf-8' }), name.replace(/\.pdf$/i, '.txt'));
      }
      if (ui) ui.bar.setStatus('Xong. Đã tải về ' + name + ' (' + Util.formatBytes(bytes.length) + ')' + (wantTxt ? ' và file .txt' : '') + '.', 'ok');
    }).catch(function (e) {
      if (!ui) return;
      if (e.cancel || ui.cancelled) ui.bar.setStatus('Đã hủy. Chưa tạo file nào.');
      else ui.bar.setStatus('Không tạo được PDF. ' + Util.errorText(e), 'error');
    }).then(function () {
      if (!ui) return;
      ui.busy = false;
      ui.cancel.hidden = true;
      update();
    });
  }

  function destroy() {
    if (!ui) return;
    if (ui.busy) Ocr.cancel();
    ui.list.destroy();
    ui = null;
  }

  window.ToolPages['anh-chup-pdf'] = { render: render, destroy: destroy };
})();
