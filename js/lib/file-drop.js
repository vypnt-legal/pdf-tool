/* Vùng thả file: kéo thả hoặc bấm để chọn.
   FileDrop.create({ multiple, title, hint, compact, onFiles(files) }) → phần tử HTML.
   Chỉ nhận PDF; file khác được báo lỗi qua onReject. */
(function () {
  'use strict';

  function create(opts) {
    const el = Util.el('label', 'drop' + (opts.compact ? ' drop-compact' : ''));
    el.tabIndex = 0;
    el.innerHTML =
      '<span class="drop-icon">' + Icons.svg('upload', opts.compact ? 18 : 28) + '</span>' +
      '<span class="drop-text"><span class="drop-title">' + Util.esc(opts.title) + '</span>' +
      (opts.hint ? '<span class="drop-hint">' + Util.esc(opts.hint) + '</span>' : '') + '</span>';

    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.pdf,application/pdf';
    input.multiple = !!opts.multiple;
    input.className = 'visually-hidden';
    el.appendChild(input);

    function take(list) {
      const files = Array.from(list || []);
      if (!files.length) return;
      const ok = files.filter(Util.isPdf);
      const bad = files.filter(function (f) { return !Util.isPdf(f); });
      if (bad.length && opts.onReject) opts.onReject(bad);
      if (ok.length) opts.onFiles(opts.multiple ? ok : [ok[0]]);
    }

    input.addEventListener('change', function () { take(input.files); input.value = ''; });
    el.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.click(); }
    });

    ['dragenter', 'dragover'].forEach(function (t) {
      el.addEventListener(t, function (e) { e.preventDefault(); el.classList.add('drop-over'); });
    });
    ['dragleave', 'drop'].forEach(function (t) {
      el.addEventListener(t, function (e) { e.preventDefault(); el.classList.remove('drop-over'); });
    });
    el.addEventListener('drop', function (e) { take(e.dataTransfer && e.dataTransfer.files); });

    el.input = input;
    return el;
  }

  window.FileDrop = { create: create };
})();
