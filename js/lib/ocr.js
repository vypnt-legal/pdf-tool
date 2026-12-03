/* Nhận dạng chữ (OCR) tiếng Việt + tiếng Anh bằng Tesseract, chạy ngay trên máy.
   Ocr.recognize(canvas, onProgress) → { text, pdf } với pdf là một trang PDF chỉ có lớp chữ ẩn,
   để đặt chồng lên ảnh scan (tìm được bằng Ctrl+F, bôi đen chép được).
   Lần đầu dùng, trình duyệt tải bộ nhận dạng (~12 MB) từ vendor/tesseract và lưu lại cho lần sau. */
(function () {
  'use strict';

  let workerP = null;
  let progressFn = null;

  function abs(path) { return new URL(path, location.href).href; }

  function getWorker() {
    if (!workerP) {
      workerP = loadScript().then(function () {
        return window.Tesseract.createWorker('vie+eng', 1 /* chỉ dùng bộ máy LSTM */, {
          workerPath: abs('vendor/tesseract/worker.min.js'),
          corePath: abs('vendor/tesseract/core'),
          langPath: abs('vendor/tesseract/lang'),
          workerBlobURL: false,
          gzip: true,
          logger: function (m) { if (progressFn) progressFn(m); },
          errorHandler: function () {}
        });
      }).catch(function (e) {
        workerP = null;
        const err = new Error('Không khởi động được bộ nhận dạng chữ. Kiểm tra mạng rồi thử lại.');
        err.vi = true;
        err.cause = e;
        throw err;
      });
    }
    return workerP;
  }

  let scriptP = null;
  function loadScript() {
    if (window.Tesseract) return Promise.resolve();
    if (!scriptP) {
      scriptP = new Promise(function (resolve, reject) {
        const s = document.createElement('script');
        s.src = 'vendor/tesseract/tesseract.min.js';
        s.onload = resolve;
        s.onerror = function () { scriptP = null; reject(new Error('load')); };
        document.head.appendChild(s);
      });
    }
    return scriptP;
  }

  /* Diễn giải tiến độ của Tesseract thành câu tiếng Việt */
  function describe(m) {
    if (!m || !m.status) return '';
    if (/loading tesseract core/.test(m.status)) return 'Đang tải bộ nhận dạng chữ…';
    if (/loading language/.test(m.status)) return 'Đang tải dữ liệu tiếng Việt và tiếng Anh…';
    if (/initializ/.test(m.status)) return 'Đang chuẩn bị…';
    if (/recognizing/.test(m.status)) return 'Đang nhận dạng chữ ' + Math.round((m.progress || 0) * 100) + '%';
    return '';
  }

  function recognize(canvas, onProgress) {
    return getWorker().then(function (w) {
      progressFn = function (m) { if (onProgress) onProgress(describe(m), m); };
      return w.recognize(canvas, { pdfTitle: 'scan', pdfTextOnly: true }, { text: true, pdf: true });
    }).then(function (res) {
      progressFn = null;
      return { text: res.data.text || '', pdf: res.data.pdf ? new Uint8Array(res.data.pdf) : null };
    });
  }

  /* Dừng ngay (nút Hủy) */
  function cancel() {
    const p = workerP;
    workerP = null;
    progressFn = null;
    if (p) p.then(function (w) { w.terminate(); }).catch(function () {});
  }

  window.Ocr = { recognize: recognize, cancel: cancel, warmUp: function () { return getWorker(); } };
})();
