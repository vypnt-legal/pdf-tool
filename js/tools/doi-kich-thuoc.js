/* Công cụ Đổi kích thước ảnh: theo cạnh dài (px), theo %, hoặc theo dung lượng tối đa (KB).
   Không phóng to ảnh nhỏ. Ảnh xuất ra không còn thông tin ẩn (GPS, đời máy…). */
(function () {
  'use strict';

  window.ToolPages = window.ToolPages || {};

  let ui = null;

  function render(box) {
    ui = { mode: 'size' };
    ui.errors = Util.el('div', 'notice-list');
    const err = function (m) { Util.notice(ui.errors, m); };
    const reject = function (bad) { bad.forEach(function (f) { err(FileDrop.imageRejectText(f)); }); };

    ui.drop = FileDrop.create({ kind: 'image', multiple: true,
      title: 'Kéo thả ảnh vào đây hoặc bấm để chọn', hint: 'JPG, PNG, WEBP. Chọn được nhiều ảnh cùng lúc.',
      onFiles: function (f) { ui.list.add(f); clearResults(); }, onReject: reject });
    ui.list = ImageList.create({ reorder: false, onChange: function () { clearResults(); update(); }, onError: err });
    ui.more = FileDrop.create({ kind: 'image', multiple: true, compact: true, title: 'Thêm ảnh',
      onFiles: function (f) { ui.list.add(f); }, onReject: reject });

    const opts = Util.el('section', 'options');
    ui.modeC = Util.choice({ label: 'Cách thu nhỏ', value: 'size', onChange: function (v) { ui.mode = v; buildPanel(); clearResults(); update(); },
      options: [{ value: 'size', text: 'Theo kích thước' }, { value: 'percent', text: 'Theo phần trăm' }, { value: 'kb', text: 'Theo dung lượng' }] });
    ui.panel = Util.el('div', 'mode-panel');
    ui.format = Util.choice({ label: 'Định dạng xuất', value: 'keep', onChange: function () { clearResults(); update(); },
      options: [{ value: 'keep', text: 'Giữ nguyên' }, { value: 'image/jpeg', text: 'JPG' }, { value: 'image/png', text: 'PNG' }, { value: 'image/webp', text: 'WEBP' }] });
    ui.note = Util.el('p', 'field-hint');
    opts.append(ui.modeC.el, ui.panel, ui.format.el, ui.note);

    ui.bar = Util.actionBar({ button: 'Thu nhỏ', icon: 'resize', onGo: run });
    ui.results = Util.el('section', 'results');
    ui.results.hidden = true;

    ui.work = Util.el('div');
    ui.work.append(ui.list.el, ui.more, opts, ui.bar.el, ui.results);
    box.append(ui.drop, ui.errors, ui.work);
    buildPanel();
    update();
  }

  function buildPanel() {
    const p = ui.panel;
    p.innerHTML = '';
    if (ui.mode === 'size') {
      const lab = Util.el('label', 'field');
      lab.appendChild(Util.el('span', 'field-label', 'Cạnh dài tối đa (px)'));
      ui.px = document.createElement('input');
      ui.px.type = 'number'; ui.px.min = '50'; ui.px.step = '10'; ui.px.value = ui.pxValue || '1600';
      ui.px.addEventListener('input', function () { ui.pxValue = ui.px.value; clearResults(); update(); });
      lab.appendChild(ui.px);
      const quick = Util.el('div', 'btn-row');
      [800, 1200, 1600, 2000].forEach(function (v) {
        const b = Util.el('button', 'btn btn-ghost btn-sm', v + ' px');
        b.type = 'button';
        b.addEventListener('click', function () { ui.px.value = v; ui.pxValue = String(v); clearResults(); update(); });
        quick.appendChild(b);
      });
      p.append(lab, quick);
    } else if (ui.mode === 'percent') {
      const lab = Util.el('label', 'field slider');
      const top = Util.el('span', 'slider-top');
      const out = Util.el('span', 'slider-out');
      top.append(Util.el('span', 'field-label', 'Tỉ lệ so với ảnh gốc'), out);
      ui.pct = document.createElement('input');
      ui.pct.type = 'range'; ui.pct.min = '10'; ui.pct.max = '100'; ui.pct.step = '5'; ui.pct.value = ui.pctValue || '50';
      out.textContent = ui.pct.value + '%';
      ui.pct.addEventListener('input', function () { out.textContent = ui.pct.value + '%'; ui.pctValue = ui.pct.value; clearResults(); update(); });
      lab.append(top, ui.pct);
      p.appendChild(lab);
    } else {
      const lab = Util.el('label', 'field');
      lab.appendChild(Util.el('span', 'field-label', 'Dung lượng tối đa mỗi ảnh (KB)'));
      ui.kb = document.createElement('input');
      ui.kb.type = 'number'; ui.kb.min = '20'; ui.kb.step = '10'; ui.kb.value = ui.kbValue || '500';
      ui.kb.addEventListener('input', function () { ui.kbValue = ui.kb.value; clearResults(); update(); });
      lab.appendChild(ui.kb);
      p.appendChild(lab);
    }
  }

  function settings() {
    if (ui.mode === 'size') {
      const v = Number(ui.px.value);
      return Number.isFinite(v) && v >= 50 ? { px: v } : { error: 'Cạnh dài phải từ 50 px trở lên.' };
    }
    if (ui.mode === 'percent') return { pct: Number(ui.pct.value) };
    const kb = Number(ui.kb.value);
    return Number.isFinite(kb) && kb >= 20 ? { kb: kb } : { error: 'Dung lượng phải từ 20 KB trở lên.' };
  }

  function outType(it) {
    const f = ui.format.get();
    let t = f === 'keep' ? ImageTools.mime(it.file) : f;
    if (ui.mode === 'kb' && t === 'image/png') t = 'image/jpeg';
    return t;
  }

  function update() {
    if (!ui || !ui.bar) return;
    const n = ui.list.count();
    ui.drop.hidden = n > 0;
    ui.work.hidden = n === 0;
    const kept = ui.list.kept();
    const s = settings();
    const pngToJpg = ui.mode === 'kb' && kept.some(function (it) {
      return ui.format.get() === 'image/png' || (ui.format.get() === 'keep' && ImageTools.mime(it.file) === 'image/png');
    });
    ui.note.textContent = pngToJpg ? 'Ảnh PNG sẽ được lưu thành JPG để nén được nhỏ theo dung lượng.' : 'Ảnh nhỏ hơn mức đã chọn được giữ nguyên kích thước, không phóng to.';
    ui.bar.summary.textContent = s.error || (kept.length + ' ảnh sẽ được thu nhỏ.');
    ui.bar.go.disabled = !kept.length || !!s.error || ui.list.loading() || ui.busy;
  }

  function clearResults() {
    if (!ui || !ui.results) return;
    ui.results.hidden = true;
    ui.results.innerHTML = '';
    ui.out = null;
    if (ui.bar) ui.bar.setStatus('');
  }

  /* ----- Thu nhỏ một ảnh ----- */
  function processOne(it, s) {
    const type = outType(it);
    const q = type === 'image/png' ? undefined : 0.9;
    const bg = type === 'image/jpeg' ? '#ffffff' : null;
    const size = ImageTools.size(it.pic, it.rotation);
    const long = Math.max(size.w, size.h);

    if (s.px || s.pct) {
      const scale = s.px ? Math.min(1, s.px / long) : s.pct / 100;
      const c = ImageTools.render(it.pic, { rotation: it.rotation, scale: scale, background: bg });
      return ImageTools.toBlob(c, type, q).then(function (blob) { return done(it, c, blob, type, false); });
    }

    // Theo dung lượng: tìm chất lượng cao nhất vừa mức; không vừa thì thu nhỏ dần kích thước
    const target = s.kb * 1024;
    let scale = 1;
    function attempt(tries) {
      const c = ImageTools.render(it.pic, { rotation: it.rotation, scale: scale, background: bg });
      return ImageTools.toBlob(c, type, 0.92).then(function (best) {
        if (best.size <= target) return { c: c, blob: best };
        let lo = 0.3, hi = 0.92, found = null;
        let k = 0;
        function step() {
          if (k++ >= 6) return Promise.resolve(found);
          const mid = (lo + hi) / 2;
          return ImageTools.toBlob(c, type, mid).then(function (b) {
            if (b.size <= target) { found = b; lo = mid; } else hi = mid;
            return step();
          });
        }
        return step().then(function (b) {
          if (b) return { c: c, blob: b };
          if (tries >= 12) return ImageTools.toBlob(c, type, 0.3).then(function (x) { return { c: c, blob: x, miss: true }; });
          scale *= 0.8;
          return attempt(tries + 1);
        });
      });
    }
    return attempt(0).then(function (r) { return done(it, r.c, r.blob, type, !!r.miss); });
  }

  function done(it, canvas, blob, type, miss) {
    const size = ImageTools.size(it.pic, it.rotation);
    const r = {
      name: ImageTools.baseName(it.name) + '_' + Math.max(canvas.width, canvas.height) + 'px' + ImageTools.ext(type),
      src: it.name, before: it.size, beforeDim: size.w + '×' + size.h,
      after: blob.size, afterDim: canvas.width + '×' + canvas.height, blob: blob, miss: miss
    };
    canvas.width = canvas.height = 0;
    return r;
  }

  function run() {
    const kept = ui.list.kept();
    const s = settings();
    if (!kept.length || s.error) return;
    ui.busy = true;
    update();
    clearResults();
    Util.series(kept, function (it, i) {
      ui.bar.setStatus('Đang xử lý ảnh ' + (i + 1) + '/' + kept.length + '…');
      return processOne(it, s);
    }).then(function (out) {
      if (!ui) return;
      // Trùng tên thì thêm (2), (3)…
      const used = {};
      out.forEach(function (o) {
        if (used[o.name]) { used[o.name]++; o.name = o.name.replace(/(\.[a-z]+)$/, ' (' + used[o.name] + ')$1'); } else used[o.name] = 1;
      });
      ui.out = out;
      showResults(out, s);
      const before = out.reduce(function (a, o) { return a + o.before; }, 0);
      const after = out.reduce(function (a, o) { return a + o.after; }, 0);
      ui.bar.setStatus('Xong: ' + Util.formatBytes(before) + ' → ' + Util.formatBytes(after) + '. Tải từng ảnh hoặc tải tất cả bên dưới.', 'ok');
    }).catch(function (e) {
      if (ui) ui.bar.setStatus('Không thu nhỏ được. ' + (e.message || ''), 'error');
    }).then(function () { if (ui) { ui.busy = false; update(); } });
  }

  function showResults(out, s) {
    const r = ui.results;
    r.innerHTML = '';
    r.hidden = false;
    const head = Util.el('div', 'results-head');
    head.appendChild(Util.el('h2', 'results-title', 'Kết quả'));
    if (out.length > 1) {
      const all = Util.el('button', 'btn btn-primary');
      all.type = 'button';
      all.innerHTML = Icons.svg('download', 18) + '<span>Tải tất cả (.zip)</span>';
      all.addEventListener('click', function () {
        all.disabled = true;
        Util.jszip().then(function (JSZip) {
          const zip = new JSZip();
          out.forEach(function (o) { zip.file(o.name, o.blob); });
          return zip.generateAsync({ type: 'blob', compression: 'STORE' });
        }).then(function (blob) { Util.download(blob, 'anh-thu-nho-' + Util.today() + '.zip'); })
          .catch(function () { ui.bar.setStatus('Không tạo được file .zip.', 'error'); })
          .then(function () { all.disabled = false; });
      });
      head.appendChild(all);
    }
    r.appendChild(head);

    const table = Util.el('table', 'result-table');
    table.innerHTML = '<thead><tr><th>Ảnh</th><th>Trước</th><th>Sau</th><th><span class="visually-hidden">Tải về</span></th></tr></thead>';
    const tb = document.createElement('tbody');
    out.forEach(function (o) {
      const tr = document.createElement('tr');
      const c1 = Util.el('td', 'rt-name');
      c1.appendChild(Util.el('span', 'rt-file', o.name));
      if (o.miss) c1.appendChild(Util.el('span', 'rt-warn', 'Chưa nén được xuống ' + s.kb + ' KB, đây là mức nhỏ nhất.'));
      const c2 = Util.el('td', 'rt-num');
      c2.append(Util.el('span', null, Util.formatBytes(o.before)), Util.el('span', 'rt-dim', o.beforeDim));
      const c3 = Util.el('td', 'rt-num rt-after');
      c3.append(Util.el('span', null, Util.formatBytes(o.after)), Util.el('span', 'rt-dim', o.afterDim));
      const c4 = Util.el('td', 'rt-act');
      const b = Util.el('button', 'icon-btn');
      b.type = 'button';
      b.title = 'Tải ảnh này';
      b.setAttribute('aria-label', 'Tải ' + o.name);
      b.innerHTML = Icons.svg('download', 18);
      b.addEventListener('click', function () { Util.download(o.blob, o.name); });
      c4.appendChild(b);
      tr.append(c1, c2, c3, c4);
      tb.appendChild(tr);
    });
    table.appendChild(tb);
    r.appendChild(table);
  }

  function destroy() {
    if (!ui) return;
    ui.list.destroy();
    ui = null;
  }

  window.ToolPages['doi-kich-thuoc-anh'] = { render: render, destroy: destroy };
})();
