/* Công cụ Gộp PDF: thả nhiều file, đổi thứ tự file, bỏ lẻ trang, gộp thành một file. */
(function () {
  'use strict';

  window.ToolPages = window.ToolPages || {};

  let files = [];
  let nextId = 1;
  let ui = null;

  function render(box) {
    files = [];
    ui = {};

    ui.errors = Util.el('div', 'notice-list');
    ui.drop = FileDrop.create({
      multiple: true,
      title: 'Kéo thả các file PDF vào đây hoặc bấm để chọn',
      hint: 'Chọn được nhiều file cùng lúc. File được xử lý ngay trên máy bạn.',
      onFiles: addFiles,
      onReject: rejectFiles
    });

    ui.work = Util.el('div', 'merge-work');
    ui.work.hidden = true;

    const tools = Util.el('div', 'list-tools');
    ui.count = Util.el('span', 'list-count');
    const sortBtn = Util.el('button', 'btn btn-ghost');
    sortBtn.type = 'button';
    sortBtn.innerHTML = Icons.svg('sort', 16) + '<span>Sắp xếp theo tên A→Z</span>';
    sortBtn.addEventListener('click', sortByName);
    tools.append(ui.count, sortBtn);

    ui.list = Util.el('div', 'file-list');
    ui.addMore = FileDrop.create({
      multiple: true, compact: true,
      title: 'Thêm file PDF',
      onFiles: addFiles,
      onReject: rejectFiles
    });

    ui.foot = buildFooter();
    ui.work.append(tools, ui.list, ui.addMore, ui.foot);

    box.append(ui.drop, ui.errors, ui.work);
  }

  function buildFooter() {
    const foot = Util.el('section', 'action-bar');
    ui.summary = Util.el('p', 'action-summary');

    const row = Util.el('div', 'action-row');
    const label = Util.el('label', 'field');
    label.innerHTML = '<span class="field-label">Tên file kết quả</span>';
    ui.name = document.createElement('input');
    ui.name.type = 'text';
    ui.name.value = 'gop-' + Util.today() + '.pdf';
    ui.name.spellcheck = false;
    label.appendChild(ui.name);

    ui.go = Util.el('button', 'btn btn-primary');
    ui.go.type = 'button';
    ui.go.innerHTML = Icons.svg('download', 18) + '<span>Gộp và tải về</span>';
    ui.go.addEventListener('click', merge);

    row.append(label, ui.go);
    ui.status = Util.el('p', 'action-status');
    ui.status.setAttribute('role', 'status');
    foot.append(ui.summary, row, ui.status);
    return foot;
  }

  /* ----- Thêm / bỏ file ----- */
  function rejectFiles(bad) {
    bad.forEach(function (f) { showError(f.name + ': không phải file PDF.'); });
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

  function addFiles(list) {
    list.forEach(function (file) {
      const item = { id: nextId++, file: file, name: file.name, size: file.size, loading: true };
      item.el = buildBlock(item);
      files.push(item);
      ui.list.appendChild(item.el);
      Util.readBytes(file).then(function (bytes) {
        item.bytes = bytes;
        return Util.openPdf(bytes);
      }).then(function (doc) {
        if (files.indexOf(item) === -1) { doc.destroy(); return; }
        item.doc = doc;
        item.loading = false;
        updateBlock(item);
        update();
      }).catch(function (err) {
        showError(item.name + ': ' + err.message);
        removeFile(item);
      });
    });
    update();
  }

  function removeFile(item) {
    const i = files.indexOf(item);
    if (i === -1) return;
    files.splice(i, 1);
    if (item.grid) item.grid.destroy();
    if (item.doc) item.doc.destroy();
    item.el.remove();
    update();
  }

  function buildBlock(item) {
    const b = Util.el('article', 'file-block');
    b.dataset.id = item.id;

    const head = Util.el('div', 'fb-head');
    const grip = Util.el('span', 'fb-grip');
    grip.innerHTML = Icons.svg('grip', 18);
    grip.title = 'Kéo để đổi thứ tự';
    head.draggable = true;

    const info = Util.el('div', 'fb-info');
    const name = Util.el('span', 'fb-name', item.name);
    name.title = item.name;
    const meta = Util.el('span', 'fb-meta', 'Đang mở…');
    info.append(name, meta);

    const actions = Util.el('div', 'fb-actions');
    const up = iconBtn('up', 'Chuyển lên', function () { move(item, -1); });
    const down = iconBtn('down', 'Chuyển xuống', function () { move(item, 1); });
    const del = iconBtn('close', 'Bỏ file này', function () { removeFile(item); });
    const toggle = Util.el('button', 'btn btn-ghost fb-toggle');
    toggle.type = 'button';
    toggle.disabled = true;
    toggle.setAttribute('aria-expanded', 'false');
    toggle.innerHTML = '<span>Xem trang</span>' + Icons.svg('down', 16);
    toggle.addEventListener('click', function () { setOpen(item, !item.open); });
    actions.append(toggle, up, down, del);

    head.append(grip, Util.el('span', 'fb-icon'), info, actions);
    head.querySelector('.fb-icon').innerHTML = Icons.svg('file', 20);

    const body = Util.el('div', 'fb-body');
    body.hidden = true;

    b.append(head, body);
    item.meta = meta;
    item.toggle = toggle;
    item.body = body;
    item.up = up;
    item.down = down;
    dragSetup(item, head, b);
    return b;
  }

  function iconBtn(icon, label, fn) {
    const b = Util.el('button', 'icon-btn');
    b.type = 'button';
    b.title = label;
    b.setAttribute('aria-label', label);
    b.innerHTML = Icons.svg(icon, 18);
    b.addEventListener('click', fn);
    return b;
  }

  function setOpen(item, open) {
    item.open = open;
    if (open && !item.grid) {
      item.grid = PageGrid.create({ doc: item.doc, mode: 'delete', onChange: function () { updateBlock(item); update(); } });
      item.body.appendChild(item.grid.el);
    }
    item.body.hidden = !open;
    item.toggle.setAttribute('aria-expanded', String(open));
    item.toggle.querySelector('span').textContent = open ? 'Ẩn trang' : 'Xem trang';
    item.el.classList.toggle('is-open', open);
  }

  function keptCount(item) {
    if (!item.doc) return 0;
    return item.grid ? item.grid.kept().length : item.doc.numPages;
  }

  function updateBlock(item) {
    if (!item.doc) return;
    const n = item.doc.numPages;
    const gone = n - keptCount(item);
    item.meta.textContent = n + ' trang · ' + Util.formatBytes(item.size) + (gone ? ' · đã bỏ ' + gone + ' trang' : '');
    item.toggle.disabled = false;
  }

  /* ----- Đổi thứ tự ----- */
  function move(item, step) {
    const i = files.indexOf(item);
    const j = i + step;
    if (j < 0 || j >= files.length) return;
    files.splice(i, 1);
    files.splice(j, 0, item);
    reorderDom();
    (step < 0 ? item.up : item.down).focus();
  }

  function sortByName() {
    files.sort(function (a, b) { return a.name.localeCompare(b.name, 'vi', { numeric: true, sensitivity: 'base' }); });
    reorderDom();
  }

  function reorderDom() {
    files.forEach(function (f) { ui.list.appendChild(f.el); });
    update();
  }

  let dragging = null;
  function dragSetup(item, handle, block) {
    handle.addEventListener('dragstart', function (e) {
      dragging = item;
      block.classList.add('is-dragging');
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', String(item.id));
    });
    handle.addEventListener('dragend', function () {
      dragging = null;
      block.classList.remove('is-dragging');
      files.forEach(function (f) { f.el.classList.remove('drop-before', 'drop-after'); });
    });
    block.addEventListener('dragover', function (e) {
      if (!dragging || dragging === item) return;
      e.preventDefault();
      e.stopPropagation();
      const r = block.getBoundingClientRect();
      const after = e.clientY > r.top + Math.min(r.height, 64) / 2;
      block.classList.toggle('drop-after', after);
      block.classList.toggle('drop-before', !after);
    });
    block.addEventListener('dragleave', function () { block.classList.remove('drop-before', 'drop-after'); });
    block.addEventListener('drop', function (e) {
      if (!dragging || dragging === item) return;
      e.preventDefault();
      e.stopPropagation();
      const after = block.classList.contains('drop-after');
      block.classList.remove('drop-before', 'drop-after');
      files.splice(files.indexOf(dragging), 1);
      files.splice(files.indexOf(item) + (after ? 1 : 0), 0, dragging);
      reorderDom();
    });
  }

  /* ----- Tóm tắt & trạng thái nút ----- */
  function update() {
    if (!ui) return;
    const has = files.length > 0;
    ui.drop.hidden = has;
    ui.work.hidden = !has;
    if (!has) { ui.status.textContent = ''; return; }

    const ready = files.filter(function (f) { return f.doc; });
    const loading = files.length - ready.length;
    const total = ready.reduce(function (s, f) { return s + f.doc.numPages; }, 0);
    const kept = ready.reduce(function (s, f) { return s + keptCount(f); }, 0);

    ui.count.textContent = files.length + ' file';
    let text = files.length + ' file · ' + kept + ' trang sẽ được gộp';
    if (total - kept) text += ' (đã bỏ ' + (total - kept) + ')';
    if (loading) text += ' · đang mở ' + loading + ' file…';
    ui.summary.textContent = text;
    if (files.length === 1 && !loading) ui.summary.textContent += '. Thêm file để gộp.';

    files.forEach(function (f, i) {
      f.up.disabled = i === 0;
      f.down.disabled = i === files.length - 1;
    });
    ui.go.disabled = loading > 0 || kept === 0 || ui.busy;
  }

  /* ----- Gộp ----- */
  function merge() {
    const list = files.filter(function (f) { return f.doc && keptCount(f) > 0; });
    if (!list.length) return;
    ui.busy = true;
    update();
    ui.status.className = 'action-status';
    const name = Util.safeFileName(ui.name.value, '.pdf');

    Util.pdfLib().then(function (PDFLib) {
      return PDFLib.PDFDocument.create().then(function (out) {
        let chain = Promise.resolve();
        list.forEach(function (f, k) {
          chain = chain.then(function () {
            ui.status.textContent = 'Đang gộp file ' + (k + 1) + '/' + list.length + ': ' + f.name + '…';
            return Util.loadPdfLib(f.bytes).catch(function (err) {
              throw new Error(f.name + ': ' + err.message);
            }).then(function (src) {
              const keep = f.grid ? f.grid.kept() : src.getPageIndices();
              return out.copyPages(src, keep).then(function (pages) {
                pages.forEach(function (p) { out.addPage(p); });
              });
            });
          });
        });
        return chain.then(function () {
          ui.status.textContent = 'Đang tạo file…';
          out.setTitle(name.replace(/\.pdf$/i, ''));
          out.setProducer('PDF Tool - TLG Legal Team');
          return out.save();
        });
      });
    }).then(function (bytes) {
      Util.download(new Blob([bytes], { type: 'application/pdf' }), name);
      ui.status.textContent = 'Xong. Đã tải về ' + name + ' (' + Util.formatBytes(bytes.length) + ').';
      ui.status.classList.add('is-ok');
    }).catch(function (err) {
      ui.status.textContent = 'Không gộp được. ' + Util.errorText(err);
      ui.status.classList.add('is-error');
    }).then(function () {
      ui.busy = false;
      update();
    });
  }

  function destroy() {
    files.forEach(function (f) {
      if (f.grid) f.grid.destroy();
      if (f.doc) f.doc.destroy();
    });
    files = [];
    ui = null;
  }

  window.ToolPages['gop-pdf'] = { render: render, destroy: destroy };
})();
