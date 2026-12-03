/* Công cụ Tách PDF: một file → nhiều file theo khoảng trang, theo N trang, hoặc trích các trang đã chọn.
   Trang bỏ bằng thùng rác không có trong file nào. */
(function () {
  'use strict';

  window.ToolPages = window.ToolPages || {};

  const MODES = [
    { id: 'range', title: 'Theo khoảng trang', desc: 'Gõ 1-3, 5, 8-10: mỗi khoảng thành một file' },
    { id: 'every', title: 'Cứ N trang một file', desc: 'N = 1 thì mỗi trang thành một file' },
    { id: 'pick', title: 'Trích trang đã chọn', desc: 'Bấm chọn trang trên lưới, gộp thành một file' }
  ];

  let ui = null;
  let item = null;   // { name, size, bytes, doc, grid }
  let mode = 'range';

  function render(box) {
    ui = {};
    item = null;
    mode = 'range';

    ui.errors = Util.el('div', 'notice-list');
    ui.drop = FileDrop.create({
      multiple: false,
      title: 'Kéo thả một file PDF vào đây hoặc bấm để chọn',
      hint: 'File được xử lý ngay trên máy bạn.',
      onFiles: function (list) { loadFile(list[0]); },
      onReject: function (bad) { showError(bad[0].name + ': không phải file PDF.'); }
    });

    ui.work = Util.el('div', 'split-work');
    ui.work.hidden = true;
    box.append(ui.drop, ui.errors, ui.work);
  }

  function showError(msg) {
    if (!ui) return;
    const n = Util.el('div', 'notice notice-error');
    n.innerHTML = Icons.svg('alert', 18) + '<span>' + Util.esc(msg) + '</span>';
    const x = Util.el('button', 'icon-btn');
    x.type = 'button';
    x.setAttribute('aria-label', 'Ẩn thông báo');
    x.innerHTML = Icons.svg('close', 16);
    x.addEventListener('click', function () { n.remove(); });
    n.appendChild(x);
    ui.errors.appendChild(n);
  }

  function loadFile(file) {
    ui.errors.innerHTML = '';
    ui.drop.classList.add('is-busy');
    const it = { name: file.name, size: file.size };
    Util.readBytes(file).then(function (bytes) {
      it.bytes = bytes;
      return Util.openPdf(bytes);
    }).then(function (doc) {
      if (!ui) { doc.destroy(); return; }
      clearFile();
      it.doc = doc;
      item = it;
      buildWork();
    }).catch(function (err) {
      showError(file.name + ': ' + err.message);
    }).then(function () {
      if (ui) ui.drop.classList.remove('is-busy');
    });
  }

  function clearFile() {
    if (!item) return;
    item.grid.destroy();
    item.doc.destroy();
    item = null;
  }

  /* ----- Màn hình làm việc sau khi mở file ----- */
  function buildWork() {
    const w = ui.work;
    w.innerHTML = '';
    ui.drop.hidden = true;
    w.hidden = false;

    // Thông tin file
    const info = Util.el('div', 'file-block file-single');
    const head = Util.el('div', 'fb-head');
    head.innerHTML = '<span class="fb-icon">' + Icons.svg('file', 20) + '</span>';
    const meta = Util.el('div', 'fb-info');
    const nm = Util.el('span', 'fb-name', item.name);
    nm.title = item.name;
    meta.append(nm, Util.el('span', 'fb-meta', item.doc.numPages + ' trang · ' + Util.formatBytes(item.size)));
    const change = Util.el('button', 'btn btn-ghost');
    change.type = 'button';
    change.innerHTML = Icons.svg('upload', 16) + '<span>Đổi file</span>';
    const changeInput = FileDrop.create({ multiple: false, title: '', onFiles: function (l) { loadFile(l[0]); },
      onReject: function (bad) { showError(bad[0].name + ': không phải file PDF.'); } }).input;
    change.addEventListener('click', function () { changeInput.click(); });
    head.append(meta, change);
    info.appendChild(head);

    // Chọn cách tách
    const modes = Util.el('fieldset', 'mode-picker');
    modes.innerHTML = '<legend class="field-label">Cách tách</legend>';
    MODES.forEach(function (m) {
      const lab = Util.el('label', 'mode-option');
      const r = document.createElement('input');
      r.type = 'radio';
      r.name = 'split-mode';
      r.value = m.id;
      r.checked = m.id === mode;
      r.addEventListener('change', function () { setMode(m.id); });
      const txt = Util.el('span', 'mode-text');
      txt.append(Util.el('span', 'mode-title', m.title), Util.el('span', 'mode-desc', m.desc));
      lab.append(r, txt);
      modes.appendChild(lab);
    });

    // Ô nhập theo từng cách
    ui.panel = Util.el('div', 'mode-panel');

    // Lưới trang
    item.grid = PageGrid.create({ doc: item.doc, mode: 'delete', onChange: update });

    // Kết quả dự kiến + nút
    const foot = Util.el('section', 'action-bar');
    ui.plan = Util.el('div', 'split-plan');
    const row = Util.el('div', 'action-row');
    ui.go = Util.el('button', 'btn btn-primary');
    ui.go.type = 'button';
    ui.go.innerHTML = Icons.svg('download', 18) + '<span>Tách và tải về</span>';
    ui.go.addEventListener('click', split);
    row.appendChild(ui.go);
    ui.status = Util.el('p', 'action-status');
    ui.status.setAttribute('role', 'status');
    foot.append(ui.plan, row, ui.status);

    w.append(info, modes, ui.panel, item.grid.el, foot);
    setMode(mode);
  }

  function setMode(m) {
    mode = m;
    const p = ui.panel;
    p.innerHTML = '';
    item.grid.setMode(m === 'pick' ? 'select' : 'delete');

    if (m === 'range') {
      const lab = Util.el('label', 'field field-wide');
      lab.innerHTML = '<span class="field-label">Các khoảng trang</span>';
      ui.range = document.createElement('input');
      ui.range.type = 'text';
      ui.range.placeholder = '1-3, 5, 8-' + item.doc.numPages;
      ui.range.inputMode = 'numeric';
      ui.range.spellcheck = false;
      ui.range.value = ui.rangeValue || '';
      ui.range.addEventListener('input', function () { ui.rangeValue = ui.range.value; update(); });
      ui.rangeErr = Util.el('span', 'field-error');
      ui.rangeErr.setAttribute('role', 'alert');
      lab.append(ui.range, ui.rangeErr);
      p.append(lab, Util.el('p', 'field-hint', 'Dùng dấu phẩy để ngăn các khoảng. Mỗi khoảng thành một file.'));
    } else if (m === 'every') {
      const lab = Util.el('label', 'field');
      lab.innerHTML = '<span class="field-label">Số trang mỗi file</span>';
      ui.every = document.createElement('input');
      ui.every.type = 'number';
      ui.every.min = '1';
      ui.every.max = String(item.doc.numPages);
      ui.every.step = '1';
      ui.every.value = ui.everyValue || '1';
      ui.every.addEventListener('input', function () { ui.everyValue = ui.every.value; update(); });
      ui.everyErr = Util.el('span', 'field-error');
      lab.append(ui.every, ui.everyErr);
      p.appendChild(lab);
    } else {
      const hint = Util.el('p', 'field-hint', 'Bấm vào ảnh trang để chọn hoặc bỏ chọn. Dùng biểu tượng kính lúp để xem lớn.');
      const all = Util.el('button', 'btn btn-ghost', 'Chọn tất cả');
      all.type = 'button';
      all.addEventListener('click', function () { item.grid.selectAll(); });
      const none = Util.el('button', 'btn btn-ghost', 'Bỏ chọn');
      none.type = 'button';
      none.addEventListener('click', function () { item.grid.clearSelection(); });
      const r = Util.el('div', 'btn-row');
      r.append(all, none);
      p.append(hint, r);
    }
    update();
  }

  /* ----- Tính các file sẽ tạo ----- */
  function parseRanges(text, n) {
    const groups = [];
    const parts = text.split(/[,;]+/).map(function (s) { return s.trim(); }).filter(Boolean);
    if (!parts.length) return { error: 'Gõ các khoảng trang, ví dụ 1-3, 5.' };
    for (let k = 0; k < parts.length; k++) {
      const m = parts[k].match(/^(\d+)\s*(?:[-–—]\s*(\d+))?$/);
      if (!m) return { error: '"' + parts[k] + '" không đúng dạng. Ví dụ đúng: 1-3 hoặc 5.' };
      const a = Number(m[1]);
      const b = m[2] ? Number(m[2]) : a;
      if (a < 1 || b < 1) return { error: 'Số trang bắt đầu từ 1.' };
      if (a > b) return { error: '"' + parts[k] + '": trang đầu lớn hơn trang cuối.' };
      if (b > n) return { error: '"' + parts[k] + '": file chỉ có ' + n + ' trang.' };
      const pages = [];
      for (let i = a; i <= b; i++) pages.push(i - 1);
      groups.push({ pages: pages, label: a === b ? String(a) : a + '-' + b });
    }
    return { groups: groups };
  }

  function computeGroups() {
    const n = item.doc.numPages;
    const deleted = item.grid.deleted;
    let groups = [];
    let error = null;

    if (mode === 'range') {
      const r = parseRanges(ui.range ? ui.range.value : '', n);
      if (r.error) error = r.error; else groups = r.groups;
    } else if (mode === 'every') {
      const size = Number(ui.every && ui.every.value);
      if (!Number.isInteger(size) || size < 1) error = 'Gõ một số nguyên từ 1 trở lên.';
      else {
        const kept = item.grid.kept();
        for (let i = 0; i < kept.length; i += size) {
          const pages = kept.slice(i, i + size);
          groups.push({ pages: pages, label: Util.pagesLabel(pages.map(function (x) { return x + 1; })) });
        }
      }
    } else {
      const pages = Array.from(item.grid.selected).sort(function (a, b) { return a - b; });
      if (pages.length) groups.push({ pages: pages, label: Util.pagesLabel(pages.map(function (x) { return x + 1; })), pick: true });
      else error = 'Chưa chọn trang nào.';
    }

    // Bỏ trang đã xóa, ghi chú lại
    const notes = [];
    groups = groups.filter(function (g) {
      const gone = g.pages.filter(function (i) { return deleted.has(i); });
      g.pages = g.pages.filter(function (i) { return !deleted.has(i); });
      if (gone.length && mode === 'range') {
        notes.push(g.pages.length
          ? 'Khoảng ' + g.label + ': bỏ trang đã xóa ' + Util.pagesLabel(gone.map(function (x) { return x + 1; })) + '.'
          : 'Khoảng ' + g.label + ': mọi trang đã bị xóa, không tạo file.');
      }
      return g.pages.length > 0;
    });

    // Tên file, không trùng nhau
    const base = Util.baseName(item.name);
    const used = {};
    groups.forEach(function (g, k) {
      let label = g.label.replace(/,\s*/g, '_');
      let name = label.length > 40 ? base + '_trich-' + g.pages.length + '-trang' : base + '_trang-' + label;
      if (used[name]) { used[name]++; name += ' (' + used[name] + ')'; } else used[name] = 1;
      g.file = name + '.pdf';
      g.color = k % 8;
    });

    return { groups: groups, error: error, notes: notes };
  }

  function update() {
    if (!ui || !item) return;
    const r = computeGroups();
    ui.current = r;

    if (ui.rangeErr) ui.rangeErr.textContent = (mode === 'range' && ui.range && ui.range.value.trim()) ? (r.error || '') : '';
    if (ui.everyErr) ui.everyErr.textContent = mode === 'every' ? (r.error || '') : '';

    // Tô viền màu theo nhóm
    const map = {};
    r.groups.forEach(function (g) { g.pages.forEach(function (i) { if (map[i] == null) map[i] = g.color; }); });
    item.grid.setGroups(mode === 'pick' ? null : map);

    // Danh sách file sẽ tạo
    const plan = ui.plan;
    plan.innerHTML = '';
    if (!r.groups.length) {
      plan.appendChild(Util.el('p', 'action-summary', mode === 'range'
        ? 'Gõ các khoảng trang để xem các file sẽ tạo.'
        : (r.error || 'Chưa có trang nào để tách.')));
    } else {
      const many = r.groups.length > 1;
      plan.appendChild(Util.el('p', 'action-summary',
        'Sẽ tạo ' + r.groups.length + ' file' + (many ? ', tải về dạng một file .zip:' : ':')));
      const ol = Util.el('ol', 'plan-list');
      r.groups.slice(0, 50).forEach(function (g) {
        const li = Util.el('li');
        if (mode !== 'pick') {
          const chip = Util.el('span', 'chip');
          chip.dataset.group = g.color;
          li.appendChild(chip);
        }
        li.append(Util.el('span', 'plan-name', g.file), Util.el('span', 'plan-meta', g.pages.length + ' trang'));
        ol.appendChild(li);
      });
      plan.appendChild(ol);
      if (r.groups.length > 50) plan.appendChild(Util.el('p', 'field-hint', '… và ' + (r.groups.length - 50) + ' file nữa.'));
    }
    r.notes.forEach(function (t) { plan.appendChild(Util.el('p', 'field-hint', t)); });

    ui.go.disabled = !r.groups.length || ui.busy;
    ui.go.querySelector('span').textContent = r.groups.length > 1 ? 'Tách và tải về (.zip)' : 'Tách và tải về';
  }

  /* ----- Tách ----- */
  function split() {
    const r = ui.current;
    if (!r || !r.groups.length) return;
    ui.busy = true;
    update();
    ui.status.className = 'action-status';
    ui.status.textContent = 'Đang mở file…';
    const base = Util.baseName(item.name);

    Promise.all([Util.pdfLib(), Util.loadPdfLib(item.bytes)]).then(function (res) {
      const PDFLib = res[0];
      const src = res[1];
      const outputs = [];
      let chain = Promise.resolve();
      r.groups.forEach(function (g, k) {
        chain = chain.then(function () {
          ui.status.textContent = 'Đang tạo file ' + (k + 1) + '/' + r.groups.length + '…';
          return PDFLib.PDFDocument.create().then(function (out) {
            return out.copyPages(src, g.pages).then(function (pages) {
              pages.forEach(function (p) { out.addPage(p); });
              out.setTitle(g.file.replace(/\.pdf$/i, ''));
              out.setProducer('PDF Tool - TLG Legal Team');
              return out.save();
            });
          }).then(function (bytes) { outputs.push({ name: g.file, bytes: bytes }); });
        });
      });
      return chain.then(function () { return outputs; });
    }).then(function (outputs) {
      if (outputs.length === 1) {
        Util.download(new Blob([outputs[0].bytes], { type: 'application/pdf' }), outputs[0].name);
        return 'Xong. Đã tải về ' + outputs[0].name + '.';
      }
      ui.status.textContent = 'Đang nén thành file .zip…';
      return Util.jszip().then(function (JSZip) {
        const zip = new JSZip();
        outputs.forEach(function (o) { zip.file(o.name, o.bytes); });
        return zip.generateAsync({ type: 'blob', compression: 'STORE' });
      }).then(function (blob) {
        const zipName = base + '_tach.zip';
        Util.download(blob, zipName);
        return 'Xong. Đã tải về ' + zipName + ' (' + outputs.length + ' file, ' + Util.formatBytes(blob.size) + ').';
      });
    }).then(function (msg) {
      if (!ui) return;
      ui.status.textContent = msg;
      ui.status.classList.add('is-ok');
    }).catch(function (err) {
      if (!ui) return;
      ui.status.textContent = 'Không tách được. ' + (err.message || '');
      ui.status.classList.add('is-error');
    }).then(function () {
      if (!ui) return;
      ui.busy = false;
      update();
    });
  }

  function destroy() {
    clearFile();
    ui = null;
  }

  window.ToolPages['tach-pdf'] = { render: render, destroy: destroy };
})();
