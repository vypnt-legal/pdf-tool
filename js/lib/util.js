/* Tiện ích dùng chung cho mọi công cụ.
   Thư viện nặng (pdf.js, pdf-lib, JSZip) chỉ tải khi mở công cụ cần đến, để trang chủ nhẹ. */
(function () {
  'use strict';

  const loaded = {};

  function loadScript(src) {
    if (!loaded[src]) {
      loaded[src] = new Promise(function (resolve, reject) {
        const s = document.createElement('script');
        s.src = src;
        s.onload = resolve;
        s.onerror = function () {
          delete loaded[src];
          const e = new Error('Không tải được thư viện. Kiểm tra mạng rồi thử lại.');
          e.vi = true;
          reject(e);
        };
        document.head.appendChild(s);
      });
    }
    return loaded[src];
  }

  const Util = {
    esc: function (s) {
      return String(s).replace(/[&<>"']/g, function (c) {
        return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
      });
    },

    /* Tạo phần tử: Util.el('div', 'lop-css', 'chữ') */
    el: function (tag, cls, text) {
      const e = document.createElement(tag);
      if (cls) e.className = cls;
      if (text != null) e.textContent = text;
      return e;
    },

    formatBytes: function (n) {
      if (n < 1024) return n + ' B';
      if (n < 1024 * 1024) return Math.round(n / 1024) + ' KB';
      return (n / 1024 / 1024).toFixed(1).replace('.', ',') + ' MB';
    },

    today: function () {
      const d = new Date();
      return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    },

    /* Tên file gốc bỏ đuôi .pdf, bỏ ký tự không hợp lệ trong tên file */
    baseName: function (name) {
      return name.replace(/\.pdf$/i, '').replace(/[\\/:*?"<>|]+/g, '_').trim() || 'tai-lieu';
    },

    /* Bảo đảm tên file kết quả hợp lệ và có đuôi đúng */
    safeFileName: function (name, ext) {
      let n = String(name || '').replace(/[\\/:*?"<>|]+/g, '_').trim();
      if (!n) n = 'ket-qua';
      if (!n.toLowerCase().endsWith(ext)) n += ext;
      return n;
    },

    /* Tải một Blob về máy */
    download: function (blob, name) {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
    },

    readBytes: function (file) {
      return file.arrayBuffer().then(function (b) { return new Uint8Array(b); });
    },

    isPdf: function (file) {
      return /\.pdf$/i.test(file.name) || file.type === 'application/pdf';
    },

    isImage: function (file) {
      return /^image\/(jpeg|png|webp)$/.test(file.type) || (!file.type && /\.(jpe?g|png|webp)$/i.test(file.name));
    },

    /* Hộp thông báo lỗi có nút ẩn, gắn vào container */
    notice: function (container, msg, kind) {
      const n = Util.el('div', 'notice notice-' + (kind || 'error'));
      n.innerHTML = Icons.svg('alert', 18) + '<span>' + Util.esc(msg) + '</span>';
      const x = Util.el('button', 'icon-btn');
      x.type = 'button';
      x.setAttribute('aria-label', 'Ẩn thông báo');
      x.innerHTML = Icons.svg('close', 16);
      x.addEventListener('click', function () { n.remove(); });
      n.appendChild(x);
      container.appendChild(n);
      return n;
    },

    /* Nhóm nút chọn một (dạng viên thuốc).
       Util.choice({ label, options: [{ value, text }], value, onChange }) → { el, get(), set(v), disable(bool) } */
    choice: function (o) {
      const el = Util.el('fieldset', 'choice');
      const legend = Util.el('legend', 'field-label', o.label);
      const row = Util.el('div', 'choice-row');
      el.append(legend, row);
      const name = 'c' + Math.random().toString(36).slice(2);
      let value = o.value;
      const inputs = o.options.map(function (opt) {
        const lab = Util.el('label', 'choice-pill');
        const r = document.createElement('input');
        r.type = 'radio';
        r.name = name;
        r.value = opt.value;
        r.checked = opt.value === value;
        r.addEventListener('change', function () { value = opt.value; if (o.onChange) o.onChange(value); });
        lab.append(r, Util.el('span', null, opt.text));
        row.appendChild(lab);
        return r;
      });
      return {
        el: el,
        get: function () { return value; },
        set: function (v) { value = v; inputs.forEach(function (r) { r.checked = r.value === v; }); },
        disable: function (off) { el.disabled = !!off; el.classList.toggle('is-disabled', !!off); }
      };
    },

    /* Ô nhập tên file kết quả */
    nameField: function (label, value) {
      const lab = Util.el('label', 'field');
      lab.appendChild(Util.el('span', 'field-label', label));
      const input = document.createElement('input');
      input.type = 'text';
      input.value = value;
      input.spellcheck = false;
      lab.appendChild(input);
      lab.input = input;
      return lab;
    },

    /* Thanh hành động cuối trang: tóm tắt + (ô tên) + nút + dòng trạng thái */
    actionBar: function (o) {
      const foot = Util.el('section', 'action-bar');
      const summary = Util.el('div', 'action-summary-box');
      const row = Util.el('div', 'action-row');
      let name = null;
      if (o.nameLabel) { name = Util.nameField(o.nameLabel, o.nameValue || ''); row.appendChild(name); }
      const go = Util.el('button', 'btn btn-primary');
      go.type = 'button';
      go.innerHTML = Icons.svg(o.icon || 'download', 18) + '<span>' + Util.esc(o.button) + '</span>';
      go.addEventListener('click', o.onGo);
      row.appendChild(go);
      const status = Util.el('p', 'action-status');
      status.setAttribute('role', 'status');
      foot.append(summary, row, status);
      return {
        el: foot, summary: summary, go: go, name: name && name.input,
        setButton: function (t) { go.querySelector('span').textContent = t; },
        setStatus: function (t, kind) { status.textContent = t || ''; status.className = 'action-status' + (kind ? ' is-' + kind : ''); }
      };
    },

    /* Chạy lần lượt từng việc (tránh tốn bộ nhớ khi xử lý nhiều file) */
    series: function (list, fn) {
      let chain = Promise.resolve();
      const out = [];
      list.forEach(function (x, i) {
        chain = chain.then(function () { return fn(x, i); }).then(function (r) { out.push(r); });
      });
      return chain.then(function () { return out; });
    },

    /* Số có 2 chữ số trở lên: 1 → "01" (đủ chỗ cho tổng số) */
    pad: function (n, total) {
      return String(n).padStart(Math.max(2, String(total).length), '0');
    },

    /* ----- Thư viện, tải khi cần ----- */
    pdfjs: function () {
      return loadScript('vendor/pdfjs/pdf.min.js').then(function () {
        window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'vendor/pdfjs/pdf.worker.min.js';
        return window.pdfjsLib;
      });
    },
    pdfLib: function () {
      return loadScript('vendor/pdf-lib.min.js').then(function () { return window.PDFLib; });
    },
    jszip: function () {
      return loadScript('vendor/jszip.min.js').then(function () { return window.JSZip; });
    },

    /* Mở PDF bằng pdf.js để vẽ ảnh trang. Trả về lỗi tiếng Việt dễ hiểu. */
    openPdf: function (bytes) {
      return Util.pdfjs().then(function (pdfjsLib) {
        // pdf.js lấy luôn vùng nhớ được đưa vào, nên đưa bản sao để giữ bản gốc cho pdf-lib
        return pdfjsLib.getDocument({ data: bytes.slice(), isEvalSupported: false }).promise;
      }).catch(function (err) {
        throw new Error(Util.pdfErrorText(err));
      });
    },

    pdfErrorText: function (err) {
      const name = err && err.name;
      if (Util.isMemoryError(err)) return Util.MEMORY_TEXT;
      if (name === 'PasswordException' || /encrypt|password/i.test(err && err.message)) return 'File có mật khẩu, chưa mở được.';
      if (name === 'InvalidPDFException') return 'File bị hỏng hoặc không phải PDF.';
      return (err && err.vi) ? err.message : 'Không mở được file này.';
    },

    /* Trình duyệt hết bộ nhớ (file quá lớn, nhất là trên điện thoại) */
    MEMORY_TEXT: 'Máy không đủ bộ nhớ để xử lý file lớn như vậy. Hãy dùng máy tính, hoặc chia file thành nhiều phần nhỏ hơn.',
    isMemoryError: function (err) {
      return !!err && (err.name === 'RangeError' || /out of memory|allocation|array buffer|invalid array length/i.test(err.message || ''));
    },

    /* Câu báo lỗi tiếng Việt cho mọi lỗi: lỗi đã viết sẵn tiếng Việt thì giữ nguyên,
       lỗi kỹ thuật (tiếng Anh) thì báo chung và kèm chi tiết để người phụ trách tra cứu */
    errorText: function (err) {
      if (Util.isMemoryError(err)) return Util.MEMORY_TEXT;
      const msg = (err && err.message) || '';
      if ((err && err.vi) || /[àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ]/i.test(msg)) return msg;
      return 'Đã có lỗi khi xử lý. Hãy thử lại; nếu vẫn lỗi, chụp màn hình gửi người phụ trách.' + (msg ? ' (Chi tiết: ' + msg + ')' : '');
    },

    /* Mở PDF bằng pdf-lib để chép trang */
    loadPdfLib: function (bytes) {
      return Util.pdfLib().then(function (PDFLib) {
        return PDFLib.PDFDocument.load(bytes, { updateMetadata: false });
      }).catch(function (err) {
        throw new Error(Util.pdfErrorText(err));
      });
    },

    /* Chữ "1-3, 5" từ danh sách số trang (đánh số từ 1) */
    pagesLabel: function (nums) {
      const out = [];
      let i = 0;
      while (i < nums.length) {
        let j = i;
        while (j + 1 < nums.length && nums[j + 1] === nums[j] + 1) j++;
        out.push(j > i ? nums[i] + '-' + nums[j] : String(nums[i]));
        i = j + 1;
      }
      return out.join(', ');
    }
  };

  window.Util = Util;
})();
