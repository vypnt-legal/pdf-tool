/* Danh sách ảnh dùng chung: lưới ảnh nhỏ, xóa (có khôi phục), xoay 90°, đổi thứ tự, xem lớn.

   const list = ImageList.create({ reorder, rotate, max, onChange, onError });
   list.el            phần tử để gắn vào trang
   list.add(files)    thêm ảnh
   list.kept()        các ảnh còn giữ, đúng thứ tự: { name, size, file, pic, rotation, caption }
   list.swap(a, b)    đổi chỗ hai ảnh (dùng cho Ghép ảnh)
   list.destroy()     dọn dẹp */
(function () {
  'use strict';

  let nextId = 1;

  function create(opts) {
    const changed = opts.onChange || function () {};
    const onError = opts.onError || function () {};
    const reorder = opts.reorder !== false;
    const rotate = opts.rotate !== false;
    let items = [];
    let dead = false;

    const el = Util.el('div', 'pg im');
    const bar = Util.el('div', 'pg-bar');
    const summary = Util.el('span', 'pg-summary');
    const restoreAll = Util.el('button', 'link-btn', 'Khôi phục tất cả');
    restoreAll.type = 'button';
    restoreAll.addEventListener('click', function () {
      items.forEach(function (it) { it.deleted = false; });
      refresh();
    });
    bar.append(summary, restoreAll);
    const grid = Util.el('div', 'pg-grid im-grid');
    el.append(bar, grid);

    function add(files) {
      let list = files;
      if (opts.max) {
        const room = opts.max - items.filter(function (i) { return !i.deleted; }).length;
        if (files.length > room) {
          onError('Chỉ dùng được tối đa ' + opts.max + ' ảnh. ' + (files.length - Math.max(room, 0)) + ' ảnh thừa không được thêm.');
          list = files.slice(0, Math.max(room, 0));
        }
      }
      list.forEach(function (file) {
        const it = { id: nextId++, file: file, name: file.name, size: file.size, rotation: 0, deleted: false, caption: '' };
        it.el = buildCard(it);
        items.push(it);
        grid.appendChild(it.el);
        ImageTools.load(file).then(function (pic) {
          if (dead || items.indexOf(it) === -1) { ImageTools.release(pic); return; }
          it.pic = pic;
          if (opts.onLoaded) opts.onLoaded(it);
          drawThumb(it);
          refresh();
        }).catch(function () {
          onError(file.name + ': không đọc được ảnh này (có thể file bị hỏng).');
          remove(it);
        });
      });
      refresh();
    }

    function remove(it) {
      const i = items.indexOf(it);
      if (i === -1) return;
      items.splice(i, 1);
      it.el.remove();
      ImageTools.release(it.pic);
      releaseExtra(it);
      refresh();
    }
    function releaseExtra(it) {
      if (it.scanSrc) it.scanSrc.width = it.scanSrc.height = 0;
      if (it.rc) it.rc.width = it.rc.height = 0;
    }

    function btn(cls, icon, label, fn) {
      const b = Util.el('button', cls);
      b.type = 'button';
      b.title = label;
      b.setAttribute('aria-label', label);
      b.innerHTML = Icons.svg(icon, 16);
      b.addEventListener('click', fn);
      return b;
    }

    function buildCard(it) {
      const p = Util.el('div', 'pg-page im-page');
      const thumb = Util.el('button', 'pg-thumb');
      thumb.type = 'button';
      thumb.setAttribute('aria-label', 'Xem lớn ảnh ' + it.name);
      thumb.innerHTML = '<span class="pg-loading"></span>';
      thumb.addEventListener('click', function () {
        if (!it.pic) return;
        if (opts.onOpen) opts.onOpen(it); else Viewer.open(it);
      });

      const del = btn('pg-del', 'trash', 'Bỏ ảnh này', function () { it.deleted = true; refresh(); restore.focus(); });
      const restore = Util.el('button', 'pg-restore');
      restore.type = 'button';
      restore.innerHTML = Icons.svg('restore', 15) + '<span>Khôi phục</span>';
      restore.addEventListener('click', function () { it.deleted = false; refresh(); del.focus(); });

      const foot = Util.el('div', 'im-foot');
      const name = Util.el('span', 'im-name', it.name);
      name.title = it.name;
      const meta = Util.el('span', 'im-meta', Util.formatBytes(it.size));
      const tools = Util.el('div', 'im-tools');
      if (reorder) tools.appendChild(btn('pg-zoom im-btn', 'left', 'Chuyển lên trước', function () { move(it, -1); }));
      if (rotate) tools.appendChild(btn('pg-zoom im-btn', 'rotate', 'Xoay 90°', function () {
        it.rotation = (it.rotation + 90) % 360;
        if (opts.onRotate) opts.onRotate(it);
        drawThumb(it);
        refresh();
      }));
      if (reorder) tools.appendChild(btn('pg-zoom im-btn', 'right', 'Chuyển ra sau', function () { move(it, 1); }));
      foot.append(name, meta, tools);
      p.append(thumb, del, restore, foot);

      it.meta = meta;
      it.thumb = thumb;
      if (reorder) dragSetup(it, p);
      return p;
    }

    function drawThumb(it) {
      // opts.thumb(it) cho phép công cụ vẽ ảnh nhỏ riêng (ví dụ ảnh scan đã làm phẳng)
      const c = opts.thumb ? opts.thumb(it) : ImageTools.render(it.pic, { rotation: it.rotation, maxSide: 320 });
      it.thumb.innerHTML = '';
      it.thumb.appendChild(c);
      const s = ImageTools.size(it.pic, it.rotation);
      it.meta.textContent = s.w + '×' + s.h + ' · ' + Util.formatBytes(it.size);
    }

    function move(it, step) {
      const i = items.indexOf(it);
      const j = i + step;
      if (j < 0 || j >= items.length) return;
      items.splice(i, 1);
      items.splice(j, 0, it);
      reorderDom();
    }

    function reorderDom() {
      items.forEach(function (it) { grid.appendChild(it.el); });
      refresh();
    }

    let dragging = null;
    function dragSetup(it, card) {
      card.draggable = true;
      card.addEventListener('dragstart', function (e) {
        dragging = it;
        card.classList.add('is-dragging');
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', String(it.id));
      });
      card.addEventListener('dragend', function () {
        dragging = null;
        card.classList.remove('is-dragging');
        items.forEach(function (x) { x.el.classList.remove('drop-before', 'drop-after'); });
      });
      card.addEventListener('dragover', function (e) {
        if (!dragging || dragging === it) return;
        e.preventDefault();
        e.stopPropagation();
        const r = card.getBoundingClientRect();
        const after = e.clientX > r.left + r.width / 2;
        card.classList.toggle('drop-after', after);
        card.classList.toggle('drop-before', !after);
      });
      card.addEventListener('dragleave', function () { card.classList.remove('drop-before', 'drop-after'); });
      card.addEventListener('drop', function (e) {
        if (!dragging || dragging === it) return;
        e.preventDefault();
        e.stopPropagation();
        const after = card.classList.contains('drop-after');
        card.classList.remove('drop-before', 'drop-after');
        items.splice(items.indexOf(dragging), 1);
        items.splice(items.indexOf(it) + (after ? 1 : 0), 0, dragging);
        reorderDom();
      });
    }

    function refresh() {
      const loading = items.filter(function (i) { return !i.pic; }).length;
      const gone = items.filter(function (i) { return i.deleted; }).length;
      items.forEach(function (it, k) {
        it.el.classList.toggle('is-deleted', it.deleted);
        it.el.querySelectorAll('.im-btn').forEach(function (b) {
          if (b.title === 'Chuyển lên trước') b.disabled = k === 0;
          if (b.title === 'Chuyển ra sau') b.disabled = k === items.length - 1;
        });
      });
      let text = items.length + ' ảnh';
      if (gone) text += ' · đã bỏ ' + gone;
      if (loading) text += ' · đang đọc ' + loading + ' ảnh…';
      summary.textContent = text;
      restoreAll.hidden = gone === 0;
      changed();
    }

    return {
      el: el,
      add: add,
      count: function () { return items.length; },
      loading: function () { return items.some(function (i) { return !i.pic; }); },
      kept: function () { return items.filter(function (i) { return i.pic && !i.deleted; }); },
      redraw: function (it) { if (it.pic) drawThumb(it); },
      setLoaded: function (fn) { opts.onLoaded = fn; },
      swap: function (a, b) {
        const i = items.indexOf(a);
        const j = items.indexOf(b);
        if (i === -1 || j === -1) return;
        items[i] = b;
        items[j] = a;
        reorderDom();
      },
      clear: function () {
        items.forEach(function (it) { ImageTools.release(it.pic); it.el.remove(); });
        items = [];
        refresh();
      },
      destroy: function () {
        dead = true;
        items.forEach(function (it) { ImageTools.release(it.pic); releaseExtra(it); });
        items = [];
      }
    };
  }

  /* ----- Xem lớn một ảnh ----- */
  const Viewer = (function () {
    let dlg, body, title;
    function build() {
      dlg = Util.el('dialog', 'preview');
      dlg.setAttribute('aria-label', 'Xem ảnh');
      dlg.innerHTML =
        '<div class="preview-head"><span class="preview-title"></span>' +
        '<button type="button" class="icon-btn preview-close" aria-label="Đóng">' + Icons.svg('close', 20) + '</button></div>' +
        '<div class="preview-body"><div class="preview-page"></div></div>';
      document.body.appendChild(dlg);
      body = dlg.querySelector('.preview-page');
      title = dlg.querySelector('.preview-title');
      dlg.querySelector('.preview-close').addEventListener('click', function () { dlg.close(); });
      dlg.addEventListener('click', function (e) { if (e.target === dlg) dlg.close(); });
    }
    return {
      open: function (it) {
        if (!dlg) build();
        const s = ImageTools.size(it.pic, it.rotation);
        title.textContent = it.name + ' · ' + s.w + '×' + s.h;
        const ratio = window.devicePixelRatio || 1;
        const maxW = Math.min(window.innerWidth - 60, 1000);
        const maxH = window.innerHeight - 130;
        const fit = Math.min(maxW / s.w, maxH / s.h, 1);
        const c = ImageTools.render(it.pic, { rotation: it.rotation, scale: Math.min(1, fit * ratio) });
        c.style.width = Math.round(s.w * fit) + 'px';
        body.innerHTML = '';
        body.appendChild(c);
        if (!dlg.open) dlg.showModal();
      }
    };
  })();

  window.ImageList = { create: create };
})();
