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
      if (name === 'PasswordException' || /encrypt|password/i.test(err && err.message)) return 'File có mật khẩu, chưa mở được.';
      if (name === 'InvalidPDFException') return 'File bị hỏng hoặc không phải PDF.';
      return (err && err.vi) ? err.message : 'Không mở được file này.';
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
