/* Xử lý ảnh trên trình duyệt: đọc ảnh (tự xoay đúng chiều ảnh chụp điện thoại), xoay, thu nhỏ, xuất file.
   Ảnh xuất qua canvas không còn thông tin ẩn (GPS, đời máy…). */
(function () {
  'use strict';

  const ImageTools = {
    /* Đọc file ảnh → { src (vẽ được lên canvas), width, height } đã xoay đúng chiều */
    load: function (file) {
      const viaBitmap = window.createImageBitmap
        ? createImageBitmap(file, { imageOrientation: 'from-image' })
        : Promise.reject();
      return viaBitmap.then(function (bmp) {
        return { src: bmp, width: bmp.width, height: bmp.height };
      }).catch(function () {
        return new Promise(function (resolve, reject) {
          const url = URL.createObjectURL(file);
          const img = new Image();
          img.onload = function () { resolve({ src: img, width: img.naturalWidth, height: img.naturalHeight, url: url }); };
          img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('Không đọc được ảnh này.')); };
          img.src = url;
        });
      });
    },

    release: function (pic) {
      if (!pic) return;
      if (pic.src && pic.src.close) pic.src.close();
      if (pic.url) URL.revokeObjectURL(pic.url);
    },

    /* Kích thước sau khi xoay */
    size: function (pic, rotation) {
      const r = ((rotation || 0) % 360 + 360) % 360;
      return (r === 90 || r === 270) ? { w: pic.height, h: pic.width } : { w: pic.width, h: pic.height };
    },

    /* Vẽ ảnh ra canvas mới: xoay + thu nhỏ.
       opts: { rotation, scale (≤1), maxSide (cạnh dài tối đa), background (màu nền, cho JPG) } */
    render: function (pic, opts) {
      opts = opts || {};
      const rot = ((opts.rotation || 0) % 360 + 360) % 360;
      const s = ImageTools.size(pic, rot);
      let scale = opts.scale || 1;
      if (opts.maxSide) scale = Math.min(scale, opts.maxSide / Math.max(s.w, s.h));
      scale = Math.min(scale, 1);
      const w = Math.max(1, Math.round(s.w * scale));
      const h = Math.max(1, Math.round(s.h * scale));

      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const ctx = c.getContext('2d');
      ctx.imageSmoothingQuality = 'high';
      if (opts.background) { ctx.fillStyle = opts.background; ctx.fillRect(0, 0, w, h); }
      ctx.translate(w / 2, h / 2);
      ctx.rotate(rot * Math.PI / 180);
      const dw = (rot === 90 || rot === 270) ? h : w;
      const dh = (rot === 90 || rot === 270) ? w : h;
      ctx.drawImage(pic.src, -dw / 2, -dh / 2, dw, dh);
      return c;
    },

    toBlob: function (canvas, type, quality) {
      return new Promise(function (resolve, reject) {
        canvas.toBlob(function (b) {
          if (b) resolve(b); else reject(new Error('Không tạo được ảnh.'));
        }, type, quality);
      });
    },

    /* Loại ảnh của file gốc */
    mime: function (file) {
      if (/png/.test(file.type) || /\.png$/i.test(file.name)) return 'image/png';
      if (/webp/.test(file.type) || /\.webp$/i.test(file.name)) return 'image/webp';
      return 'image/jpeg';
    },

    ext: function (mime) {
      return { 'image/png': '.png', 'image/webp': '.webp', 'image/jpeg': '.jpg' }[mime] || '.jpg';
    },

    baseName: function (name) {
      return name.replace(/\.[a-z0-9]+$/i, '').replace(/[\\/:*?"<>|]+/g, '_').trim() || 'anh';
    }
  };

  window.ImageTools = ImageTools;
})();
