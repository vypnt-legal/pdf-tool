/* Công cụ Xử lý PDF tổng hợp: một màn hình để xóa, xoay, đổi thứ tự, nhân đôi, chèn trang
   (từ PDF khác, ảnh, trang trắng), hoàn tác / làm lại, rồi lưu ra file mới.
   Khi lưu có thể đánh số trang và đóng chữ chìm. Chữ trong PDF gốc vẫn giữ nguyên (tìm được bằng Ctrl+F). */
(function () {
  'use strict';

  window.ToolPages = window.ToolPages || {};

  const THUMB_W = 132;
  const MAX_HISTORY = 100;
  const DRAG_TYPE = 'application/x-tlg-page';
  const A4 = { w: 595.28, h: 841.89 };
  const WM_PRESETS = ['BẢN SAO', 'MẬT', 'DỰ THẢO'];

  let ui = null;
  let seq = 0;

  function norm(r) { return ((r % 360) + 360) % 360; }
  function btn(cls, html, label) {
    const b = Util.el('button', cls);
    b.type = 'button';
    b.innerHTML = html;
    if (label) { b.title = label; b.setAttribute('aria-label', label); }
    return b;
  }

  /* ===================================================================
     Dựng màn hình
     =================================================================== */
  function render(box) {
    ui = {
      sources: [],     // file PDF: { name, bytes, doc (pdf.js), lib (pdf-lib, mở khi lưu), extra }
      images: [],      // ảnh chèn vào: { file, pic }
      pages: [],       // danh sách trang theo thứ tự hiện tại (xem entry())
      baseline: null,  // trạng thái lúc vừa mở file, để "Bắt đầu lại"
      undo: [], redo: [],
      selected: new Set(), selectMode: false, lastPick: null,
      cards: new Map(), bases: new Map(),
      queue: [], painting: false,
      busy: false, loading: false
    };

    ui.errors = Util.el('div', 'notice-list');
    ui.err = function (m) { Util.notice(ui.errors, m); };
    const rejectPdf = function (bad) { bad.forEach(function (f) { ui.err(f.name + ': không phải file PDF.'); }); };

    ui.drop = FileDrop.create({ kind: 'pdf', multiple: true,
      title: 'Kéo thả file PDF vào đây hoặc bấm để chọn',
      hint: 'Chọn nhiều file thì các file nối tiếp nhau theo thứ tự chọn.',
      onFiles: function (f) { addPdfFiles(f, false); }, onReject: rejectPdf });

    // Thanh công cụ trên cùng
    const bar = Util.el('div', 'xp-toolbar');
    ui.undoBtn = btn('btn btn-ghost btn-sm', Icons.svg('undo', 16) + '<span>Hoàn tác</span>', 'Hoàn tác (Ctrl+Z)');
    ui.redoBtn = btn('btn btn-ghost btn-sm', Icons.svg('redo', 16) + '<span>Làm lại</span>', 'Làm lại (Ctrl+Y)');
    ui.selBtn = btn('btn btn-ghost btn-sm', Icons.svg('select', 16) + '<span>Chọn nhiều</span>');
    ui.selBtn.setAttribute('aria-pressed', 'false');
    ui.resetBtn = btn('link-btn', 'Bắt đầu lại');
    ui.undoBtn.addEventListener('click', undo);
    ui.redoBtn.addEventListener('click', redo);
    ui.selBtn.addEventListener('click', function () { setSelectMode(!ui.selectMode); });
    ui.resetBtn.addEventListener('click', resetAll);
    ui.info = Util.el('span', 'xp-info');
    bar.append(ui.undoBtn, ui.redoBtn, ui.selBtn, ui.info, Util.el('span', 'se-spacer'), ui.resetBtn);

    // Thanh thao tác khi chọn nhiều trang
    ui.bulk = Util.el('div', 'xp-bulk');
    ui.bulk.hidden = true;
    ui.bulkCount = Util.el('span', 'xp-bulk-count');
    const b = {
      left: btn('btn btn-ghost btn-sm', Icons.svg('rotateLeft', 16) + '<span>Xoay trái</span>'),
      right: btn('btn btn-ghost btn-sm', Icons.svg('rotate', 16) + '<span>Xoay phải</span>'),
      del: btn('btn btn-ghost btn-sm', Icons.svg('trash', 16) + '<span>Xóa</span>'),
      out: btn('btn btn-ghost btn-sm', Icons.svg('download', 16) + '<span>Tách ra file riêng</span>'),
      odd: btn('link-btn', 'Trang lẻ'), even: btn('link-btn', 'Trang chẵn'),
      all: btn('link-btn', 'Tất cả'), none: btn('link-btn', 'Bỏ chọn')
    };
    b.left.addEventListener('click', function () { rotateKeys(selectedKeys(), -90); });
    b.right.addEventListener('click', function () { rotateKeys(selectedKeys(), 90); });
    b.del.addEventListener('click', function () { deleteKeys(selectedKeys()); });
    b.out.addEventListener('click', extractSelected);
    b.odd.addEventListener('click', function () { pickBy(function (n) { return n % 2 === 1; }); });
    b.even.addEventListener('click', function () { pickBy(function (n) { return n % 2 === 0; }); });
    b.all.addEventListener('click', function () { pickBy(function () { return true; }); });
    b.none.addEventListener('click', function () { ui.selected.clear(); refreshCards(); });
    ui.bulkBtns = [b.left, b.right, b.del, b.out];
    const quick = Util.el('span', 'xp-bulk-quick');
    quick.append(Util.el('span', 'xp-bulk-label', 'Chọn nhanh:'), b.odd, b.even, b.all, b.none);
    ui.bulk.append(ui.bulkCount, b.left, b.right, b.del, b.out, quick);

    ui.grid = Util.el('div', 'pg-grid xp-grid');
    ui.addTile = btn('xp-add-tile', Icons.svg('plus', 22) + '<span>Thêm trang vào cuối</span>');
    ui.addTile.addEventListener('click', function () { openInsertMenu(ui.pages.length); });
    ui.hint = Util.el('p', 'field-hint',
      'Rê chuột vào trang để xóa, xoay, nhân đôi. Kéo thả trang để đổi chỗ (trên điện thoại dùng nút ← →). ' +
      'Nút + bên trái mỗi trang để chèn trang vào trước trang đó.');

    ui.more = FileDrop.create({ kind: 'pdf', multiple: true, compact: true, title: 'Thêm file PDF vào cuối',
      onFiles: function (f) { addPdfFiles(f, true); }, onReject: rejectPdf });

    // Tùy chọn khi lưu
    const opts = Util.el('section', 'options xp-opts');
    const numLab = Util.el('label', 'check');
    ui.numOn = document.createElement('input');
    ui.numOn.type = 'checkbox';
    numLab.append(ui.numOn, Util.el('span', null, 'Đánh số trang (ở giữa chân trang)'));
    ui.numFmt = Util.choice({ label: 'Kiểu số', value: 'full', onChange: update, options: [
      { value: 'full', text: 'Trang 3/10' }, { value: 'slash', text: '3/10' }, { value: 'plain', text: '3' }] });
    const numBox = Util.el('div', 'xp-opt');
    numBox.append(numLab, ui.numFmt.el);

    const wmLab = Util.el('label', 'check');
    ui.wmOn = document.createElement('input');
    ui.wmOn.type = 'checkbox';
    wmLab.append(ui.wmOn, Util.el('span', null, 'Đóng chữ chìm lên mọi trang'));
    ui.wmText = Util.nameField('Nội dung chữ chìm', WM_PRESETS[0]);
    ui.wmText.input.maxLength = 40;
    ui.wmText.input.addEventListener('input', update);
    const presets = Util.el('div', 'xp-presets');
    WM_PRESETS.forEach(function (t) {
      const p = btn('choice-pill xp-preset', '<span>' + Util.esc(t) + '</span>');
      p.addEventListener('click', function () { ui.wmText.input.value = t; update(); });
      presets.appendChild(p);
    });
    const wmBox = Util.el('div', 'xp-opt');
    wmBox.append(wmLab, presets, ui.wmText);
    ui.numOn.addEventListener('change', update);
    ui.wmOn.addEventListener('change', update);
    opts.append(numBox, wmBox);

    ui.bar = Util.actionBar({ nameLabel: 'Tên file kết quả', nameValue: 'tai-lieu_da-sua.pdf',
      button: 'Lưu PDF và tải về', onGo: save });

    ui.work = Util.el('div', 'xp');
    ui.work.append(bar, ui.bulk, ui.grid, ui.hint, ui.more, opts, ui.bar.el);
    box.append(ui.drop, ui.errors, ui.work);

    ui.io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        ui.io.unobserve(e.target);
        const c = ui.cards.get(e.target.dataset.key);
        if (c) { c.visible = true; schedulePaint(c); }
      });
    }, { rootMargin: '400px' });

    ui.onKey = function (e) {
      if (!ui || !ui.pages.length || ui.busy) return;
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || document.querySelector('dialog[open]')) return;
      const k = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && k === 'z' && !e.shiftKey) { e.preventDefault(); undo(); }
      else if ((e.ctrlKey || e.metaKey) && (k === 'y' || (k === 'z' && e.shiftKey))) { e.preventDefault(); redo(); }
    };
    document.addEventListener('keydown', ui.onKey);

    update();
  }

  /* ===================================================================
     Dữ liệu trang, lịch sử
     entry: { key, kind: 'pdf'|'image'|'blank', src, idx (trang trong file), img, w, h (điểm, cho ảnh/trang trắng),
              rot (xoay thêm), del (đã xóa), ins (trang chèn thêm) }
     =================================================================== */
  function entry(o) {
    return Object.assign({ key: 'k' + (++seq), rot: 0, del: false, ins: false }, o);
  }
  function snap() { return ui.pages.map(function (e) { return Object.assign({}, e); }); }
  function indexOf(key) {
    for (let i = 0; i < ui.pages.length; i++) if (ui.pages[i].key === key) return i;
    return -1;
  }
  function byKey(key) { return ui.pages[indexOf(key)]; }

  function change(fn) {
    if (ui.busy) return;
    ui.undo.push(snap());
    if (ui.undo.length > MAX_HISTORY) ui.undo.shift();
    ui.redo = [];
    fn();
    after();
  }
  function undo() {
    if (!ui.undo.length || ui.busy) return;
    ui.redo.push(snap());
    ui.pages = ui.undo.pop();
    after();
  }
  function redo() {
    if (!ui.redo.length || ui.busy) return;
    ui.undo.push(snap());
    ui.pages = ui.redo.pop();
    after();
  }
  function after() {
    ui.selected.forEach(function (k) { const e = byKey(k); if (!e || e.del) ui.selected.delete(k); });
    renderGrid();
    update();
  }
  function resetAll() {
    if (!ui.baseline || ui.busy) return;
    if (!window.confirm('Bỏ hết các thay đổi và trở về file lúc mới mở?')) return;
    ui.pages = ui.baseline.map(function (e) { return Object.assign({}, e); });
    ui.undo = [];
    ui.redo = [];
    ui.selected.clear();
    after();
  }

  /* ----- Thao tác ----- */
  function deleteKeys(keys) {
    if (!keys.length) return;
    change(function () { keys.forEach(function (k) { const e = byKey(k); if (e) e.del = true; ui.selected.delete(k); }); });
  }
  function restoreKey(k) { change(function () { byKey(k).del = false; }); }
  function rotateKeys(keys, d) {
    if (!keys.length) return;
    change(function () { keys.forEach(function (k) { const e = byKey(k); if (e) e.rot = norm(e.rot + d); }); });
  }
  function duplicate(k) {
    change(function () {
      const i = indexOf(k);
      const copy = Object.assign({}, ui.pages[i], { key: 'k' + (++seq), ins: true });
      ui.pages.splice(i + 1, 0, copy);
    });
  }
  function moveBy(k, d) {
    const i = indexOf(k), j = i + d;
    if (i < 0 || j < 0 || j >= ui.pages.length) return;
    change(function () { const t = ui.pages[i]; ui.pages[i] = ui.pages[j]; ui.pages[j] = t; });
  }
  function moveTo(k, targetKey, afterTarget) {
    if (k === targetKey) return;
    change(function () {
      const e = ui.pages.splice(indexOf(k), 1)[0];
      let t = indexOf(targetKey);
      if (afterTarget) t++;
      ui.pages.splice(t, 0, e);
    });
  }
  function insertAt(pos, list) {
    if (!list.length) return;
    change(function () { Array.prototype.splice.apply(ui.pages, [pos, 0].concat(list)); });
  }

  /* ----- Chọn nhiều ----- */
  function setSelectMode(on) {
    ui.selectMode = on;
    if (!on) ui.selected.clear();
    ui.lastPick = null;
    ui.selBtn.setAttribute('aria-pressed', String(on));
    ui.selBtn.classList.toggle('is-on', on);
    ui.grid.classList.toggle('pg-select', on);
    refreshCards();
  }
  function selectedKeys() {
    return ui.pages.filter(function (e) { return !e.del && ui.selected.has(e.key); }).map(function (e) { return e.key; });
  }
  function pickBy(test) {
    ui.selected.clear();
    let n = 0;
    ui.pages.forEach(function (e) { if (!e.del) { n++; if (test(n)) ui.selected.add(e.key); } });
    refreshCards();
  }
  function togglePick(k, shift) {
    const e = byKey(k);
    if (!e || e.del) return;
    if (shift && ui.lastPick && indexOf(ui.lastPick) >= 0) {
      const a = indexOf(ui.lastPick), z = indexOf(k);
      for (let i = Math.min(a, z); i <= Math.max(a, z); i++) if (!ui.pages[i].del) ui.selected.add(ui.pages[i].key);
    } else if (ui.selected.has(k)) ui.selected.delete(k);
    else ui.selected.add(k);
    ui.lastPick = k;
    refreshCards();
  }

  /* ===================================================================
     Mở file
     =================================================================== */
  function addPdfFiles(files, asEdit) {
    if (ui.busy) return;
    ui.loading = true;
    update();
    Util.series(files, function (f) {
      return Util.readBytes(f).then(function (bytes) {
        return Util.openPdf(bytes).then(function (doc) { return { name: f.name, bytes: bytes, doc: doc }; });
      }).catch(function (e) { if (ui) ui.err(f.name + ': ' + e.message); return null; });
    }).then(function (list) {
      if (!ui) return;
      const ok = list.filter(Boolean);
      if (!ok.length) return;
      const first = !ui.baseline;
      const add = [];
      ok.forEach(function (s) {
        const si = ui.sources.push({ name: s.name, bytes: s.bytes, doc: s.doc, lib: null, extra: !first }) - 1;
        for (let i = 0; i < s.doc.numPages; i++) add.push(entry({ kind: 'pdf', src: si, idx: i, ins: !first }));
      });
      if (first) {
        ui.pages = add;
        ui.baseline = snap();
        ui.bar.name.value = Util.baseName(ok[0].name) + '_da-sua.pdf';
        renderGrid();
      } else {
        insertAt(ui.pages.length, add);
      }
    }).then(function () {
      if (!ui) return;
      ui.loading = false;
      update();
    });
  }

  function loadPic(img) {
    if (!img.picP) img.picP = ImageTools.load(img.file).then(function (pic) { img.pic = pic; return pic; });
    return img.picP;
  }

  /* Khổ trang khi nhìn (đã tính xoay) */
  function visualSize(e) {
    if (!e) return Promise.resolve({ w: A4.w, h: A4.h });
    if (e.kind === 'pdf') {
      return ui.sources[e.src].doc.getPage(e.idx + 1).then(function (pg) {
        const v = pg.getViewport({ scale: 1, rotation: norm(pg.rotate + e.rot) });
        return { w: v.width, h: v.height };
      });
    }
    return Promise.resolve(e.rot % 180 ? { w: e.h, h: e.w } : { w: e.w, h: e.h });
  }
  function neighbor(pos) {
    for (let i = pos; i < ui.pages.length; i++) if (!ui.pages[i].del) return ui.pages[i];
    for (let i = pos - 1; i >= 0; i--) if (!ui.pages[i].del) return ui.pages[i];
    return null;
  }

  /* ===================================================================
     Lưới trang
     =================================================================== */
  function baseKey(e) {
    if (e.kind === 'pdf') return 'p' + e.src + ':' + e.idx;
    if (e.kind === 'image') return 'i' + e.img;
    return 'b' + Math.round(e.w) + 'x' + Math.round(e.h);
  }

  function buildCard(key) {
    const c = { key: key, visible: false, sig: '' };
    const p = Util.el('div', 'pg-page xp-page');
    p.dataset.key = key;
    p.draggable = true;

    c.thumb = btn('pg-thumb', '<span class="pg-loading"></span><span class="pg-check">' + Icons.svg('check', 16) + '</span>');
    c.badge = Util.el('span', 'xp-badge', 'Mới');
    c.thumb.appendChild(c.badge);

    const del = btn('pg-del', Icons.svg('trash', 16), 'Xóa trang này');
    const restore = btn('pg-restore', Icons.svg('restore', 15) + '<span>Khôi phục</span>');
    const tools = Util.el('div', 'xp-tools');
    const rot = btn('xp-tool', Icons.svg('rotate', 16), 'Xoay 90°');
    const dup = btn('xp-tool', Icons.svg('copy', 16), 'Nhân đôi trang');
    tools.append(rot, dup);
    const ins = btn('xp-ins', Icons.svg('plus', 14), 'Chèn trang vào trước trang này');

    const foot = Util.el('div', 'pg-foot');
    c.left = btn('pg-zoom xp-mv', Icons.svg('left', 16), 'Chuyển lên trước');
    c.num = Util.el('span', 'pg-num');
    c.right = btn('pg-zoom xp-mv', Icons.svg('right', 16), 'Chuyển ra sau');
    const zoom = btn('pg-zoom xp-mv', Icons.svg('zoom', 16), 'Xem lớn');
    foot.append(c.left, c.num, c.right, zoom);

    p.append(c.thumb, del, restore, tools, ins, foot);
    c.el = p;

    c.thumb.addEventListener('click', function (ev) {
      if (ui.selectMode) togglePick(key, ev.shiftKey);
      else Preview.open(key);
    });
    zoom.addEventListener('click', function () { Preview.open(key); });
    del.addEventListener('click', function () { deleteKeys([key]); });
    restore.addEventListener('click', function () { restoreKey(key); });
    rot.addEventListener('click', function () { rotateKeys([key], 90); });
    dup.addEventListener('click', function () { duplicate(key); });
    ins.addEventListener('click', function () { openInsertMenu(indexOf(key)); });
    c.left.addEventListener('click', function () { moveBy(key, -1); });
    c.right.addEventListener('click', function () { moveBy(key, 1); });

    // Kéo thả đổi chỗ (máy tính)
    p.addEventListener('dragstart', function (ev) {
      if (ui.busy) { ev.preventDefault(); return; }
      ev.dataTransfer.setData(DRAG_TYPE, key);
      ev.dataTransfer.effectAllowed = 'move';
      p.classList.add('is-dragging');
    });
    p.addEventListener('dragend', function () { p.classList.remove('is-dragging'); clearDrop(); });
    p.addEventListener('dragover', function (ev) {
      if (!Array.from(ev.dataTransfer.types).includes(DRAG_TYPE)) return;
      ev.preventDefault();
      ev.dataTransfer.dropEffect = 'move';
      const r = p.getBoundingClientRect();
      const afterT = ev.clientX > r.left + r.width / 2;
      clearDrop(p);
      p.classList.toggle('drop-after', afterT);
      p.classList.toggle('drop-before', !afterT);
    });
    p.addEventListener('dragleave', function (ev) { if (!p.contains(ev.relatedTarget)) p.classList.remove('drop-before', 'drop-after'); });
    p.addEventListener('drop', function (ev) {
      const from = ev.dataTransfer.getData(DRAG_TYPE);
      if (!from) return;
      ev.preventDefault();
      ev.stopPropagation();
      const afterT = p.classList.contains('drop-after');
      clearDrop();
      moveTo(from, key, afterT);
    });

    ui.io.observe(p);
    return c;
  }

  function clearDrop(except) {
    ui.grid.querySelectorAll('.drop-before, .drop-after').forEach(function (x) {
      if (x !== except) x.classList.remove('drop-before', 'drop-after');
    });
  }

  function renderGrid() {
    const seen = new Set();
    ui.pages.forEach(function (e) {
      if (!ui.cards.has(e.key)) ui.cards.set(e.key, buildCard(e.key));
      seen.add(e.key);
    });
    ui.cards.forEach(function (c, k) {
      if (!seen.has(k)) { ui.io.unobserve(c.el); c.el.remove(); ui.cards.delete(k); }
    });
    // Sắp lại thứ tự phần tử, chỉ di chuyển phần tử lệch chỗ
    ui.pages.forEach(function (e, i) {
      const el = ui.cards.get(e.key).el;
      if (ui.grid.children[i] !== el) ui.grid.insertBefore(el, ui.grid.children[i] || null);
    });
    if (ui.grid.lastElementChild !== ui.addTile) ui.grid.appendChild(ui.addTile);
    refreshCards();
  }

  /* Số file PDF đang có trang trong danh sách */
  function fileCount() {
    const s = new Set();
    ui.pages.forEach(function (e) { if (e.kind === 'pdf' && !e.del) s.add(e.src); });
    return s.size;
  }

  function refreshCards() {
    const multi = fileCount() > 1;
    let n = 0;
    const last = ui.pages.length - 1;
    ui.pages.forEach(function (e, i) {
      const c = ui.cards.get(e.key);
      if (!c) return;
      if (!e.del) n++;
      c.el.classList.toggle('is-deleted', e.del);
      c.el.classList.toggle('is-selected', ui.selectMode && ui.selected.has(e.key));
      c.el.classList.toggle('is-inserted', e.ins);
      c.num.textContent = e.del ? 'Đã xóa' : 'Trang ' + n;
      c.left.disabled = i === 0;
      c.right.disabled = i === last;
      let tip = '';
      if (e.kind === 'pdf') tip = (multi || ui.sources[e.src].extra || ui.sources.length > 1 ?ui.sources[e.src].name + ' · ' : '') + 'trang gốc ' + (e.idx + 1);
      else if (e.kind === 'image') tip = 'Ảnh: ' + ui.images[e.img].file.name;
      else tip = 'Trang trắng';
      c.el.title = tip;
      if (multi && e.kind === 'pdf') c.el.dataset.group = e.src % 8; else c.el.removeAttribute('data-group');
      if (ui.selectMode) {
        c.thumb.setAttribute('aria-pressed', String(ui.selected.has(e.key)));
        c.thumb.setAttribute('aria-label', 'Chọn trang ' + n);
      } else {
        c.thumb.removeAttribute('aria-pressed');
        c.thumb.setAttribute('aria-label', 'Xem lớn trang ' + n);
      }
      if (c.visible) schedulePaint(c);
    });
    const sel = selectedKeys().length;
    ui.bulk.hidden = !ui.selectMode;
    ui.bulkCount.textContent = 'Đã chọn ' + sel + ' trang';
    ui.bulkBtns.forEach(function (x) { x.disabled = !sel || ui.busy; });
  }

  /* ----- Vẽ ảnh thu nhỏ: lần lượt từng trang, ảnh gốc lưu lại để xoay nhanh ----- */
  function schedulePaint(c) {
    const e = byKey(c.key);
    if (!e) return;
    const sig = baseKey(e) + '|' + e.rot;
    if (c.sig === sig || c.pending === sig) return;
    c.pending = sig;
    if (ui.queue.indexOf(c) === -1) ui.queue.push(c);
    pump();
  }
  function pump() {
    if (!ui || ui.painting || !ui.queue.length) return;
    ui.painting = true;
    const c = ui.queue.shift();
    const e = byKey(c.key);
    const done = function () { if (!ui) return; ui.painting = false; pump(); };
    if (!e || !ui.cards.has(c.key)) { c.pending = null; done(); return; }
    const sig = baseKey(e) + '|' + e.rot;
    getBase(e).then(function (base) {
      if (!ui) return;
      const canvas = rotated(base, e.rot);
      const old = c.thumb.querySelector('canvas, .pg-loading');
      if (old) old.remove();
      c.thumb.prepend(canvas);
      c.thumb.classList.remove('pg-failed');
      c.sig = sig;
    }).catch(function () {
      c.thumb.classList.add('pg-failed');
      c.sig = sig;
    }).then(function () { c.pending = null; done(); });
  }

  function getBase(e) {
    const k = baseKey(e);
    if (ui.bases.has(k)) return ui.bases.get(k);
    const ratio = window.devicePixelRatio || 1;
    let p;
    if (e.kind === 'pdf') {
      p = ui.sources[e.src].doc.getPage(e.idx + 1).then(function (page) {
        const base = page.getViewport({ scale: 1 });
        const vp = page.getViewport({ scale: (THUMB_W / base.width) * ratio });
        const canvas = document.createElement('canvas');
        canvas.width = Math.floor(vp.width);
        canvas.height = Math.floor(vp.height);
        return page.render({ canvasContext: canvas.getContext('2d'), viewport: vp }).promise.then(function () {
          page.cleanup();
          return canvas;
        });
      });
    } else if (e.kind === 'image') {
      p = loadPic(ui.images[e.img]).then(function (pic) { return imagePage(pic, e.w, e.h, THUMB_W * ratio); });
    } else {
      p = Promise.resolve(blankCanvas(e.w, e.h, THUMB_W * ratio));
    }
    p = p.catch(function (err) { ui.bases.delete(k); throw err; });
    ui.bases.set(k, p);
    return p;
  }

  function blankCanvas(w, h, width) {
    const c = document.createElement('canvas');
    c.width = Math.round(width);
    c.height = Math.round(width * h / w);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, c.width, c.height);
    return c;
  }
  /* Ảnh đặt giữa trang trắng khổ w×h (giống lúc lưu) */
  function imagePage(pic, w, h, width) {
    const c = blankCanvas(w, h, width);
    const s = Math.min(c.width / pic.width, c.height / pic.height);
    const iw = pic.width * s, ih = pic.height * s;
    const ctx = c.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(pic.src, (c.width - iw) / 2, (c.height - ih) / 2, iw, ih);
    return c;
  }
  function rotated(src, rot) {
    const c = document.createElement('canvas');
    const side = rot % 180 !== 0;
    c.width = side ? src.height : src.width;
    c.height = side ? src.width : src.height;
    const ctx = c.getContext('2d');
    ctx.translate(c.width / 2, c.height / 2);
    ctx.rotate(rot * Math.PI / 180);
    ctx.drawImage(src, -src.width / 2, -src.height / 2);
    return c;
  }

  /* ===================================================================
     Xem lớn
     =================================================================== */
  const Preview = (function () {
    let dlg, body, title, prev, next, key, token;

    function build() {
      dlg = Util.el('dialog', 'preview');
      dlg.setAttribute('aria-label', 'Xem trang');
      dlg.innerHTML =
        '<div class="preview-head"><span class="preview-title"></span>' +
        '<button type="button" class="icon-btn preview-close" aria-label="Đóng">' + Icons.svg('close', 20) + '</button></div>' +
        '<div class="preview-body"><button type="button" class="icon-btn preview-prev" aria-label="Trang trước">' + Icons.svg('left', 22) + '</button>' +
        '<div class="preview-page"></div>' +
        '<button type="button" class="icon-btn preview-next" aria-label="Trang sau">' + Icons.svg('right', 22) + '</button></div>';
      document.body.appendChild(dlg);
      body = dlg.querySelector('.preview-page');
      title = dlg.querySelector('.preview-title');
      prev = dlg.querySelector('.preview-prev');
      next = dlg.querySelector('.preview-next');
      dlg.querySelector('.preview-close').addEventListener('click', function () { dlg.close(); });
      dlg.addEventListener('click', function (e) { if (e.target === dlg) dlg.close(); });
      prev.addEventListener('click', function () { step(-1); });
      next.addEventListener('click', function () { step(1); });
      dlg.addEventListener('keydown', function (e) {
        if (e.key === 'ArrowLeft') step(-1);
        if (e.key === 'ArrowRight') step(1);
      });
    }
    function step(d) {
      if (!ui) return;
      const i = indexOf(key) + d;
      if (i >= 0 && i < ui.pages.length) show(ui.pages[i].key);
    }
    function show(k) {
      key = k;
      const i = indexOf(k);
      const e = ui.pages[i];
      let n = 0;
      for (let j = 0; j <= i; j++) if (!ui.pages[j].del) n++;
      const total = ui.pages.filter(function (x) { return !x.del; }).length;
      title.textContent = e.del ? 'Trang đã xóa' : 'Trang ' + n + ' / ' + total;
      prev.disabled = i === 0;
      next.disabled = i === ui.pages.length - 1;
      const t = token = {};
      body.innerHTML = '<span class="pg-loading"></span>';
      const maxW = Math.min(window.innerWidth - 140, 900);
      const maxH = window.innerHeight - 140;
      large(e, maxW, maxH).then(function (canvas) {
        if (t !== token) return;
        body.innerHTML = '';
        body.appendChild(canvas);
      }).catch(function () {
        if (t === token) body.textContent = 'Không hiển thị được trang này.';
      });
    }
    function large(e, maxW, maxH) {
      const ratio = window.devicePixelRatio || 1;
      return visualSize(e).then(function (sz) {
        const scale = Math.min(maxW / sz.w, maxH / sz.h);
        const cssW = Math.floor(sz.w * scale);
        let p;
        if (e.kind === 'pdf') {
          p = ui.sources[e.src].doc.getPage(e.idx + 1).then(function (page) {
            const vp = page.getViewport({ scale: scale * ratio, rotation: norm(page.rotate + e.rot) });
            const c = document.createElement('canvas');
            c.width = Math.floor(vp.width);
            c.height = Math.floor(vp.height);
            return page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise.then(function () { return c; });
          });
        } else {
          const unrotW = (e.rot % 180 ? sz.h : sz.w) * scale * ratio;
          p = (e.kind === 'image'
            ? loadPic(ui.images[e.img]).then(function (pic) { return imagePage(pic, e.w, e.h, unrotW); })
            : Promise.resolve(blankCanvas(e.w, e.h, unrotW))
          ).then(function (c) { return e.rot ? rotated(c, e.rot) : c; });
        }
        return p.then(function (c) { c.style.width = cssW + 'px'; return c; });
      });
    }
    return {
      open: function (k) {
        if (!dlg) build();
        if (!dlg.open) dlg.showModal();
        show(k);
      },
      close: function () { if (dlg && dlg.open) dlg.close(); }
    };
  })();

  /* ===================================================================
     Chèn trang
     =================================================================== */
  const Insert = (function () {
    let dlg, title, pdfIn, imgIn, pos;

    function build() {
      dlg = Util.el('dialog', 'preview xp-menu');
      dlg.setAttribute('aria-label', 'Chèn trang');
      dlg.innerHTML =
        '<div class="preview-head"><span class="preview-title"></span>' +
        '<button type="button" class="icon-btn preview-close" aria-label="Đóng">' + Icons.svg('close', 20) + '</button></div>' +
        '<div class="xp-menu-body"></div>';
      document.body.appendChild(dlg);
      title = dlg.querySelector('.preview-title');
      dlg.querySelector('.preview-close').addEventListener('click', function () { dlg.close(); });
      dlg.addEventListener('click', function (e) { if (e.target === dlg) dlg.close(); });
      const list = dlg.querySelector('.xp-menu-body');
      const opt = function (icon, head, sub, fn) {
        const b = btn('xp-menu-item', Icons.svg(icon, 22) + '<span><strong>' + head + '</strong><small>' + sub + '</small></span>');
        b.addEventListener('click', fn);
        list.appendChild(b);
      };
      pdfIn = document.createElement('input');
      pdfIn.type = 'file';
      pdfIn.accept = '.pdf,application/pdf';
      pdfIn.className = 'visually-hidden';
      imgIn = document.createElement('input');
      imgIn.type = 'file';
      imgIn.accept = 'image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp';
      imgIn.multiple = true;
      imgIn.className = 'visually-hidden';
      dlg.append(pdfIn, imgIn);
      opt('file', 'Chèn từ file PDF khác', 'Chọn file, rồi tick các trang muốn chèn', function () { pdfIn.click(); });
      opt('image', 'Chèn ảnh', 'Mỗi ảnh thành một trang, cùng khổ với trang bên cạnh', function () { imgIn.click(); });
      opt('plus', 'Chèn trang trắng', 'Cùng khổ với trang bên cạnh', function () { dlg.close(); addBlank(pos); });
      pdfIn.addEventListener('change', function () {
        const f = pdfIn.files && pdfIn.files[0];
        pdfIn.value = '';
        if (!f) return;
        dlg.close();
        if (!Util.isPdf(f)) { ui.err(f.name + ': không phải file PDF.'); return; }
        Picker.open(f, pos);
      });
      imgIn.addEventListener('change', function () {
        const files = Array.from(imgIn.files || []);
        imgIn.value = '';
        if (!files.length) return;
        dlg.close();
        const ok = files.filter(Util.isImage);
        files.filter(function (f) { return !Util.isImage(f); }).forEach(function (f) { ui.err(FileDrop.imageRejectText(f)); });
        addImages(ok, pos);
      });
    }

    return {
      open: function (p) {
        if (!ui || ui.busy) return;
        if (!dlg) build();
        pos = p;
        let n = 0;
        for (let i = 0; i < p; i++) if (!ui.pages[i].del) n++;
        title.textContent = p >= ui.pages.length ? 'Chèn trang vào cuối' : 'Chèn trang vào trước trang ' + (n + 1);
        dlg.showModal();
      }
    };
  })();
  function openInsertMenu(pos) { Insert.open(pos); }

  function addBlank(pos) {
    visualSize(neighbor(pos)).then(function (sz) {
      insertAt(pos, [entry({ kind: 'blank', w: sz.w, h: sz.h, ins: true })]);
    });
  }

  function addImages(files, pos) {
    if (!files.length) return;
    visualSize(neighbor(pos)).then(function (sz) {
      return Util.series(files, function (f) {
        const img = { file: f };
        return loadPic(img).then(function (pic) {
          const i = ui.images.push(img) - 1;
          // Ảnh ngang trên trang dọc (hoặc ngược lại) thì quay khổ giấy theo ảnh
          let w = sz.w, h = sz.h;
          if ((pic.width > pic.height) !== (w > h)) { w = sz.h; h = sz.w; }
          return entry({ kind: 'image', img: i, w: w, h: h, ins: true });
        }).catch(function () { ui.err(f.name + ': không đọc được ảnh này.'); return null; });
      });
    }).then(function (list) {
      if (ui) insertAt(pos, list.filter(Boolean));
    });
  }

  /* Chọn trang từ file PDF khác để chèn */
  const Picker = (function () {
    let dlg, title, body, go, grid, state;

    function build() {
      dlg = Util.el('dialog', 'preview xp-pick');
      dlg.setAttribute('aria-label', 'Chọn trang để chèn');
      dlg.innerHTML =
        '<div class="preview-head"><span class="preview-title"></span>' +
        '<button type="button" class="icon-btn preview-close" aria-label="Đóng">' + Icons.svg('close', 20) + '</button></div>' +
        '<div class="xp-pick-body"></div>' +
        '<div class="xp-pick-foot"><span class="xp-pick-quick"></span><span class="se-spacer"></span></div>';
      document.body.appendChild(dlg);
      title = dlg.querySelector('.preview-title');
      body = dlg.querySelector('.xp-pick-body');
      const foot = dlg.querySelector('.xp-pick-foot');
      const quick = dlg.querySelector('.xp-pick-quick');
      const all = btn('link-btn', 'Chọn tất cả');
      const none = btn('link-btn', 'Bỏ chọn');
      all.addEventListener('click', function () { if (grid) grid.selectAll(); });
      none.addEventListener('click', function () { if (grid) grid.clearSelection(); });
      quick.append(all, none);
      const cancel = btn('btn btn-ghost', 'Hủy');
      go = btn('btn btn-primary', Icons.svg('plus', 18) + '<span>Chèn</span>');
      foot.append(cancel, go);
      cancel.addEventListener('click', function () { dlg.close(); });
      dlg.querySelector('.preview-close').addEventListener('click', function () { dlg.close(); });
      dlg.addEventListener('close', cleanup);
      go.addEventListener('click', function () {
        if (!grid || !state || !ui) return;
        const picked = Array.from(grid.selected).sort(function (a, b) { return a - b; });
        if (!picked.length) return;
        const si = ui.sources.push({ name: state.name, bytes: state.bytes, doc: state.doc, lib: null, extra: true }) - 1;
        state.kept = true;
        const pos = state.pos;
        dlg.close();
        insertAt(pos, picked.map(function (i) { return entry({ kind: 'pdf', src: si, idx: i, ins: true }); }));
      });
    }
    function cleanup() {
      if (grid) grid.destroy();
      grid = null;
      if (state && !state.kept && state.doc) state.doc.destroy();
      state = null;
      body.innerHTML = '';
    }
    function count() {
      const n = grid ? grid.selected.size : 0;
      go.disabled = !n;
      go.querySelector('span').textContent = n ? 'Chèn ' + n + ' trang' : 'Chèn';
    }

    return {
      open: function (file, pos) {
        if (!dlg) build();
        Util.readBytes(file).then(function (bytes) {
          return Util.openPdf(bytes).then(function (doc) {
            if (!ui) { doc.destroy(); return; }
            state = { name: file.name, bytes: bytes, doc: doc, pos: pos };
            title.textContent = 'Chọn trang để chèn · ' + file.name;
            grid = PageGrid.create({ doc: doc, mode: 'select', onChange: count });
            body.appendChild(grid.el);
            grid.selectAll();
            count();
            dlg.showModal();
          });
        }).catch(function (e) { if (ui) ui.err(file.name + ': ' + e.message); });
      }
    };
  })();

  /* ===================================================================
     Tóm tắt, trạng thái nút
     =================================================================== */
  function update() {
    if (!ui || !ui.bar) return;
    const has = ui.pages.length > 0;
    ui.drop.hidden = has || ui.loading;
    ui.work.hidden = !has;
    if (ui.loading && !has) {
      ui.drop.hidden = false;
    }
    ui.undoBtn.disabled = !ui.undo.length || ui.busy;
    ui.redoBtn.disabled = !ui.redo.length || ui.busy;
    ui.resetBtn.hidden = !ui.undo.length && !ui.redo.length;
    ui.numFmt.disable(!ui.numOn.checked);
    ui.wmText.classList.toggle('is-disabled', !ui.wmOn.checked);
    ui.wmText.input.disabled = !ui.wmOn.checked;
    ui.work.querySelectorAll('.xp-preset').forEach(function (p) {
      p.disabled = !ui.wmOn.checked;
      p.classList.toggle('is-on', ui.wmOn.checked && p.textContent === ui.wmText.input.value.trim());
    });

    const kept = ui.pages.filter(function (e) { return !e.del; });
    const orig = ui.baseline ? ui.baseline.length : 0;
    ui.info.textContent = has ? (fileCount() > 1 ? fileCount() + ' file · ' : '') + kept.length + ' trang' : '';

    const parts = [];
    const removed = ui.pages.filter(function (e) { return e.del && !e.ins; }).length;
    const rotated = kept.filter(function (e) { return e.rot; }).length;
    const inserted = kept.filter(function (e) { return e.ins; }).length;
    if (removed) parts.push('bỏ ' + removed);
    if (rotated) parts.push('xoay ' + rotated);
    if (inserted) parts.push('chèn ' + inserted);
    const order = kept.filter(function (e) { return !e.ins; }).map(function (e) { return e.key; });
    const baseOrder = ui.baseline ? ui.baseline.map(function (e) { return e.key; }).filter(function (k) { return order.indexOf(k) >= 0; }) : [];
    if (order.join() !== baseOrder.join()) parts.push('đổi thứ tự');
    if (ui.numOn.checked) parts.push('đánh số trang');
    if (ui.wmOn.checked && ui.wmText.input.value.trim()) parts.push('chữ chìm "' + ui.wmText.input.value.trim() + '"');
    let text;
    if (!kept.length) text = 'Đã xóa hết trang, không còn gì để lưu.';
    else if (!parts.length && kept.length === orig) text = orig + ' trang · chưa có thay đổi.';
    else text = 'Gốc ' + orig + ' trang → còn ' + kept.length + ' trang' + (parts.length ? ' · ' + parts.join(' · ') : '');
    ui.bar.summary.textContent = text;
    ui.bar.go.disabled = !kept.length || ui.busy || ui.loading;
    if (has) refreshCards();
  }

  /* ===================================================================
     Lưu file
     =================================================================== */
  function build(entries, opts, status) {
    return Util.pdfLib().then(function (PDFLib) {
      return PDFLib.PDFDocument.create().then(function (out) {
        const need = [];
        entries.forEach(function (e) { if (e.kind === 'pdf' && need.indexOf(e.src) === -1) need.push(e.src); });
        const copies = {};
        return Util.series(need, function (si) {
          const s = ui.sources[si];
          if (s.lib) return;
          status('Đang đọc ' + s.name + '…');
          return Util.loadPdfLib(s.bytes).then(function (d) { s.lib = d; });
        }).then(function () {
          // Chép các trang cần dùng của mỗi file trong một lượt; trang được nhân đôi chép riêng
          return Util.series(need, function (si) {
            const s = ui.sources[si];
            const idx = [], keys = [], dupes = [], seen = new Set();
            entries.forEach(function (e) {
              if (e.kind !== 'pdf' || e.src !== si) return;
              if (seen.has(e.idx)) dupes.push(e);
              else { seen.add(e.idx); idx.push(e.idx); keys.push(e.key); }
            });
            return out.copyPages(s.lib, idx).then(function (pages) {
              pages.forEach(function (p, k) { copies[keys[k]] = p; });
              return Util.series(dupes, function (e) {
                return out.copyPages(s.lib, [e.idx]).then(function (p) { copies[e.key] = p[0]; });
              });
            });
          });
        }).then(function () {
          status('Đang ghép trang…');
          return Util.series(entries, function (e, i) {
            if (entries.length > 30 && i % 20 === 0) status('Đang ghép trang ' + (i + 1) + '/' + entries.length + '…');
            if (e.kind === 'pdf') {
              const p = out.addPage(copies[e.key]);
              if (e.rot) p.setRotation(PDFLib.degrees(norm(p.getRotation().angle + e.rot)));
              return;
            }
            if (e.kind === 'blank') {
              const p = out.addPage([e.w, e.h]);
              if (e.rot) p.setRotation(PDFLib.degrees(e.rot));
              return;
            }
            return imageBytes(ui.images[e.img]).then(function (r) {
              return r.png ? out.embedPng(r.buf) : out.embedJpg(r.buf);
            }).then(function (img) {
              const p = out.addPage([e.w, e.h]);
              const s = Math.min(e.w / img.width, e.h / img.height);
              const iw = img.width * s, ih = img.height * s;
              p.drawImage(img, { x: (e.w - iw) / 2, y: (e.h - ih) / 2, width: iw, height: ih });
              if (e.rot) p.setRotation(PDFLib.degrees(e.rot));
            });
          });
        }).then(function () {
          if (opts.numbers) { status('Đang đánh số trang…'); return stampNumbers(out, PDFLib, opts.numbers); }
        }).then(function () {
          if (opts.watermark) { status('Đang đóng chữ chìm…'); return stampWatermark(out, PDFLib, opts.watermark); }
        }).then(function () {
          status('Đang tạo file…');
          out.setTitle(opts.title || '');
          out.setProducer('PDF Tool - TLG Legal Team');
          return out.save();
        });
      });
    });
  }

  function imageBytes(img) {
    return loadPic(img).then(function (pic) {
      const png = ImageTools.mime(img.file) === 'image/png';
      const c = ImageTools.render(pic, { maxSide: 3000, background: png ? null : '#fff' });
      return ImageTools.toBlob(c, png ? 'image/png' : 'image/jpeg', 0.9).then(function (b) {
        c.width = c.height = 0;
        return b.arrayBuffer();
      }).then(function (buf) { return { buf: buf, png: png }; });
    });
  }

  /* Khung trang đang hiển thị (CropBox, nếu không có thì MediaBox) */
  function pageBox(p) {
    try { const b = p.getCropBox(); if (b && b.width && b.height) return b; } catch (e) { /* dùng MediaBox */ }
    return p.getMediaBox();
  }

  /* Số trang ở giữa chân trang khi nhìn, tính cả trang đã xoay */
  function stampNumbers(out, PDFLib, fmt) {
    return out.embedFont(PDFLib.StandardFonts.Helvetica).then(function (font) {
      const pages = out.getPages();
      const N = pages.length;
      const size = 10, m = 22;
      pages.forEach(function (p, i) {
        const text = fmt === 'full' ? 'Trang ' + (i + 1) + '/' + N : fmt === 'slash' ? (i + 1) + '/' + N : String(i + 1);
        const b = pageBox(p);
        const r = norm(p.getRotation().angle);
        let cx, cy;
        if (r === 90) { cx = b.x + b.width - m; cy = b.y + b.height / 2; }
        else if (r === 180) { cx = b.x + b.width / 2; cy = b.y + b.height - m; }
        else if (r === 270) { cx = b.x + m; cy = b.y + b.height / 2; }
        else { cx = b.x + b.width / 2; cy = b.y + m; }
        const tw = font.widthOfTextAtSize(text, size);
        const t = r * Math.PI / 180;
        p.drawText(text, {
          x: cx - tw / 2 * Math.cos(t), y: cy - tw / 2 * Math.sin(t),
          size: size, font: font, color: PDFLib.rgb(0.33, 0.33, 0.33), rotate: PDFLib.degrees(r)
        });
      });
    });
  }

  /* Chữ chìm: vẽ chữ tiếng Việt bằng font của app thành ảnh trong suốt, đặt chéo giữa trang */
  function stampWatermark(out, PDFLib, text) {
    const font = '600 160px "Be Vietnam Pro", sans-serif';
    return document.fonts.load(font, text).catch(function () {}).then(function () {
      const probe = document.createElement('canvas').getContext('2d');
      probe.font = font;
      const tw = Math.ceil(probe.measureText(text).width);
      const c = document.createElement('canvas');
      c.width = tw + 60;
      c.height = 230;
      const ctx = c.getContext('2d');
      ctx.font = font;
      ctx.fillStyle = '#6E6E6E';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, 30, c.height / 2);
      return ImageTools.toBlob(c, 'image/png').then(function (b) { return b.arrayBuffer(); });
    }).then(function (buf) {
      return out.embedPng(buf);
    }).then(function (img) {
      out.getPages().forEach(function (p) {
        const b = pageBox(p);
        const r = norm(p.getRotation().angle);
        const diag = Math.hypot(b.width, b.height);
        const iw = Math.min(diag * 0.62, img.width);
        const ih = iw * img.height / img.width;
        const t = (r + 45) * Math.PI / 180;
        const cx = b.x + b.width / 2, cy = b.y + b.height / 2;
        p.drawImage(img, {
          x: cx - (Math.cos(t) * iw - Math.sin(t) * ih) / 2,
          y: cy - (Math.sin(t) * iw + Math.cos(t) * ih) / 2,
          width: iw, height: ih, rotate: PDFLib.degrees(r + 45), opacity: 0.22
        });
      });
    });
  }

  function run(entries, opts, name, doneText) {
    ui.busy = true;
    update();
    const status = function (t) { if (ui) ui.bar.setStatus(t); };
    return build(entries, opts, status).then(function (bytes) {
      Util.download(new Blob([bytes], { type: 'application/pdf' }), name);
      if (ui) ui.bar.setStatus(doneText + ' ' + name + ' (' + Util.formatBytes(bytes.length) + ', ' + entries.length + ' trang).', 'ok');
    }).catch(function (e) {
      if (ui) ui.bar.setStatus('Không lưu được PDF. ' + Util.errorText(e), 'error');
    }).then(function () {
      if (!ui) return;
      ui.busy = false;
      update();
    });
  }

  function save() {
    const kept = ui.pages.filter(function (e) { return !e.del; });
    if (!kept.length || ui.busy) return;
    const name = Util.safeFileName(ui.bar.name.value, '.pdf');
    const wm = ui.wmOn.checked ? ui.wmText.input.value.trim() : '';
    run(kept, { numbers: ui.numOn.checked ? ui.numFmt.get() : null, watermark: wm || null, title: name.replace(/\.pdf$/i, '') },
      name, 'Xong. Đã tải về');
  }

  function extractSelected() {
    const keys = selectedKeys();
    if (!keys.length || ui.busy) return;
    const list = keys.map(byKey);
    const base = Util.safeFileName(ui.bar.name.value, '.pdf').replace(/(_da-sua)?\.pdf$/i, '');
    const name = base + '_trang-chon.pdf';
    run(list, { title: base }, name, 'Đã tách ' + list.length + ' trang ra file');
  }

  /* ===================================================================
     Rời trang
     =================================================================== */
  function destroy() {
    if (!ui) return;
    document.removeEventListener('keydown', ui.onKey);
    ui.io.disconnect();
    Preview.close();
    document.querySelectorAll('dialog.xp-menu[open], dialog.xp-pick[open]').forEach(function (d) { d.close(); });
    ui.sources.forEach(function (s) { if (s.doc) s.doc.destroy(); });
    ui.images.forEach(function (img) { if (img.pic) ImageTools.release(img.pic); });
    ui = null;
  }

  window.ToolPages['xu-ly-pdf'] = { render: render, destroy: destroy };
})();
