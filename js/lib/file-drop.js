/* Vùng thả file: kéo thả hoặc bấm để chọn.
   FileDrop.create({ kind, multiple, title, hint, compact, onFiles(files), onReject(files) }) → phần tử HTML.
   kind: 'pdf' (mặc định) hoặc 'image' (JPG, PNG, WEBP). File không đúng loại được trả về qua onReject. */
(function () {
  'use strict';

  const KINDS = {
    pdf: { accept: '.pdf,application/pdf', test: function (f) { return Util.isPdf(f); } },
    image: { accept: 'image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp', test: function (f) { return Util.isImage(f); } }
  };

  function create(opts) {
    const kind = KINDS[opts.kind || 'pdf'];
    const el = Util.el('label', 'drop' + (opts.compact ? ' drop-compact' : ''));
    el.tabIndex = 0;
    el.innerHTML =
      '<span class="drop-icon">' + Icons.svg('upload', opts.compact ? 18 : 28) + '</span>' +
      '<span class="drop-text"><span class="drop-title">' + Util.esc(opts.title) + '</span>' +
      (opts.hint ? '<span class="drop-hint">' + Util.esc(opts.hint) + '</span>' : '') + '</span>';

    const input = document.createElement('input');
    input.type = 'file';
    input.accept = kind.accept;
    input.multiple = !!opts.multiple;
    input.className = 'visually-hidden';
    el.appendChild(input);

    function take(list) {
      const files = Array.from(list || []);
      if (!files.length) return;
      const ok = files.filter(kind.test);
      const bad = files.filter(function (f) { return !kind.test(f); });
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

  /* Câu báo lỗi cho file ảnh không nhận được (có hướng dẫn riêng cho ảnh HEIC của iPhone) */
  function imageRejectText(f) {
    if (/\.(heic|heif)$/i.test(f.name) || /hei[cf]/i.test(f.type)) {
      return f.name + ': ảnh HEIC của iPhone chưa đọc được. Trên iPhone, vào Cài đặt → Camera → Định dạng → chọn "Tương thích nhất" để chụp ảnh JPG.';
    }
    return f.name + ': không phải ảnh JPG, PNG hoặc WEBP.';
  }

  window.FileDrop = { create: create, imageRejectText: imageRejectText };
})();
