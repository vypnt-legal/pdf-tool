/* Lưới trang PDF có nút thùng rác trên từng trang (dùng chung cho nhiều công cụ).

   const grid = PageGrid.create({ doc, mode, onChange });
     doc:      tài liệu đã mở bằng pdf.js (Util.openPdf)
     mode:     'delete' (bấm ảnh = xem lớn) hoặc 'select' (bấm ảnh = chọn trang)
     onChange: gọi lại mỗi khi xóa / khôi phục / chọn trang
   grid.el          phần tử để gắn vào trang
   grid.kept()      số thứ tự (từ 0) các trang còn giữ
   grid.deleted     Set các trang đã bỏ;  grid.selected: Set các trang đã chọn
   grid.setGroups(map)  tô viền màu theo nhóm: map[trang] = số nhóm
   grid.destroy()   dọn dẹp khi rời trang */
(function () {
  'use strict';

  const THUMB_W = 132;

  function create(opts) {
    const doc = opts.doc;
    const n = doc.numPages;
    let mode = opts.mode || 'delete';
    const deleted = new Set();
    const selected = new Set();
    const changed = opts.onChange || function () {};

    const el = Util.el('div', 'pg');
    const bar = Util.el('div', 'pg-bar');
    const summary = Util.el('span', 'pg-summary');
    const restoreAll = Util.el('button', 'link-btn', 'Khôi phục tất cả');
    restoreAll.type = 'button';
    bar.append(summary, restoreAll);

    const grid = Util.el('div', 'pg-grid');
    el.append(bar, grid);

    const pages = [];
    for (let i = 0; i < n; i++) pages.push(buildPage(i));

    function buildPage(i) {
      const p = Util.el('div', 'pg-page');
      p.dataset.i = i;

      const thumb = Util.el('button', 'pg-thumb');
      thumb.type = 'button';
      thumb.setAttribute('aria-label', mode === 'select' ? 'Chọn trang ' + (i + 1) : 'Xem lớn trang ' + (i + 1));
      thumb.innerHTML = '<span class="pg-loading"></span><span class="pg-check">' + Icons.svg('check', 16) + '</span>';

      const del = Util.el('button', 'pg-del');
      del.type = 'button';
      del.setAttribute('aria-label', 'Bỏ trang ' + (i + 1));
      del.title = 'Bỏ trang này';
      del.innerHTML = Icons.svg('trash', 16);

      const restore = Util.el('button', 'pg-restore');
      restore.type = 'button';
      restore.innerHTML = Icons.svg('restore', 15) + '<span>Khôi phục</span>';
      restore.setAttribute('aria-label', 'Khôi phục trang ' + (i + 1));

      const foot = Util.el('div', 'pg-foot');
      const num = Util.el('span', 'pg-num', 'Trang ' + (i + 1));
      foot.appendChild(num);
      const zoom = Util.el('button', 'pg-zoom');
      zoom.type = 'button';
      zoom.title = 'Xem lớn';
      zoom.setAttribute('aria-label', 'Xem lớn trang ' + (i + 1));
      zoom.innerHTML = Icons.svg('zoom', 16);
      zoom.addEventListener('click', function () { Preview.open(doc, i, isGone); });
      foot.appendChild(zoom);

      p.append(thumb, del, restore, foot);
      grid.appendChild(p);

      thumb.addEventListener('click', function () {
        if (mode === 'select') {
          if (deleted.has(i)) return;
          if (selected.has(i)) selected.delete(i); else selected.add(i);
          refresh();
        } else {
          Preview.open(doc, i, isGone);
        }
      });
      del.addEventListener('click', function () {
        deleted.add(i);
        selected.delete(i);
        refresh();
        restore.focus();
      });
      restore.addEventListener('click', function () {
        deleted.delete(i);
        refresh();
        del.focus();
      });
      return p;
    }

    function isGone(i) { return deleted.has(i); }

    restoreAll.addEventListener('click', function () { deleted.clear(); refresh(); });

    function refresh(silent) {
      el.classList.toggle('pg-select', mode === 'select');
      pages.forEach(function (p, i) {
        const thumb = p.querySelector('.pg-thumb');
        p.classList.toggle('is-deleted', deleted.has(i));
        p.classList.toggle('is-selected', mode === 'select' && selected.has(i));
        if (mode === 'select') {
          thumb.setAttribute('aria-pressed', String(selected.has(i)));
          thumb.setAttribute('aria-label', 'Chọn trang ' + (i + 1));
        } else {
          thumb.removeAttribute('aria-pressed');
          thumb.setAttribute('aria-label', 'Xem lớn trang ' + (i + 1));
        }
      });
      let text = n + ' trang';
      if (deleted.size) text += ' · đã bỏ ' + deleted.size;
      if (mode === 'select') text += ' · đã chọn ' + selected.size;
      summary.textContent = text;
      restoreAll.hidden = deleted.size === 0;
      if (!silent) changed();
    }
    refresh(true);

    /* ----- Vẽ ảnh trang khi cuộn tới, lần lượt từng trang ----- */
    const queue = [];
    let busy = false;
    let dead = false;

    function pump() {
      if (busy || dead || !queue.length) return;
      busy = true;
      const i = queue.shift();
      renderThumb(i).catch(function () {
        pages[i].querySelector('.pg-thumb').classList.add('pg-failed');
      }).then(function () { busy = false; pump(); });
    }

    function renderThumb(i) {
      return doc.getPage(i + 1).then(function (page) {
        if (dead) return;
        const base = page.getViewport({ scale: 1 });
        const ratio = window.devicePixelRatio || 1;
        const vp = page.getViewport({ scale: (THUMB_W / base.width) * ratio });
        const canvas = document.createElement('canvas');
        canvas.width = Math.floor(vp.width);
        canvas.height = Math.floor(vp.height);
        return page.render({ canvasContext: canvas.getContext('2d'), viewport: vp }).promise.then(function () {
          const thumb = pages[i].querySelector('.pg-thumb');
          const old = thumb.querySelector('.pg-loading');
          if (old) old.remove();
          thumb.prepend(canvas);
          page.cleanup();
        });
      });
    }

    const io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        io.unobserve(e.target);
        queue.push(Number(e.target.dataset.i));
      });
      queue.sort(function (a, b) { return a - b; });
      pump();
    }, { rootMargin: '400px' });
    pages.forEach(function (p) { io.observe(p); });

    return {
      el: el,
      deleted: deleted,
      selected: selected,
      count: n,
      kept: function () {
        const out = [];
        for (let i = 0; i < n; i++) if (!deleted.has(i)) out.push(i);
        return out;
      },
      setGroups: function (map) {
        pages.forEach(function (p, i) {
          const g = map && map[i];
          if (g == null) p.removeAttribute('data-group');
          else p.dataset.group = g % 8;
        });
      },
      clearSelection: function () { selected.clear(); refresh(); },
      selectAll: function () {
        for (let i = 0; i < n; i++) if (!deleted.has(i)) selected.add(i);
        refresh();
      },
      setMode: function (m) { mode = m; refresh(true); },
      destroy: function () { dead = true; io.disconnect(); queue.length = 0; }
    };
  }

  /* ----- Xem lớn một trang (dùng chung một hộp thoại) ----- */
  const Preview = (function () {
    let dlg, img, title, prev, next, state;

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
      img = dlg.querySelector('.preview-page');
      title = dlg.querySelector('.preview-title');
      prev = dlg.querySelector('.preview-prev');
      next = dlg.querySelector('.preview-next');
      dlg.querySelector('.preview-close').addEventListener('click', function () { dlg.close(); });
      dlg.addEventListener('click', function (e) { if (e.target === dlg) dlg.close(); });
      prev.addEventListener('click', function () { show(state.i - 1); });
      next.addEventListener('click', function () { show(state.i + 1); });
      dlg.addEventListener('keydown', function (e) {
        if (e.key === 'ArrowLeft') show(state.i - 1);
        if (e.key === 'ArrowRight') show(state.i + 1);
      });
    }

    function show(i) {
      if (i < 0 || i >= state.doc.numPages) return;
      state.i = i;
      const token = {};
      state.token = token;
      title.textContent = 'Trang ' + (i + 1) + ' / ' + state.doc.numPages + (state.isGone(i) ? ' · đã bỏ' : '');
      prev.disabled = i === 0;
      next.disabled = i === state.doc.numPages - 1;
      img.innerHTML = '<span class="pg-loading"></span>';
      state.doc.getPage(i + 1).then(function (page) {
        const base = page.getViewport({ scale: 1 });
        const maxW = Math.min(window.innerWidth - 140, 900);
        const maxH = window.innerHeight - 140;
        const scale = Math.min(maxW / base.width, maxH / base.height);
        const ratio = window.devicePixelRatio || 1;
        const vp = page.getViewport({ scale: scale * ratio });
        const canvas = document.createElement('canvas');
        canvas.width = Math.floor(vp.width);
        canvas.height = Math.floor(vp.height);
        canvas.style.width = Math.floor(vp.width / ratio) + 'px';
        return page.render({ canvasContext: canvas.getContext('2d'), viewport: vp }).promise.then(function () {
          if (state.token !== token) return;
          img.innerHTML = '';
          img.appendChild(canvas);
        });
      }).catch(function () {
        if (state.token === token) img.textContent = 'Không hiển thị được trang này.';
      });
    }

    return {
      open: function (doc, i, isGone) {
        if (!dlg) build();
        state = { doc: doc, i: i, isGone: isGone || function () { return false; } };
        if (!dlg.open) dlg.showModal();
        show(i);
      }
    };
  })();

  window.PageGrid = { create: create };
})();
