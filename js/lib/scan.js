/* Xử lý ảnh scan: làm phẳng theo 4 góc (phối cảnh) và bộ lọc tài liệu.
   Scan.source(it)                  ảnh gốc đã xoay (canvas, tối đa 3600 px), lưu lại để dùng nhiều lần
   Scan.process(src, corners, filter, maxSide) → canvas kết quả
     corners: 4 điểm [x, y] (0…1 theo chiều rộng/cao ảnh) theo thứ tự trên-trái, trên-phải, dưới-phải, dưới-trái
     filter:  'original' | 'color' | 'gray' | 'bw' */
(function () {
  'use strict';

  const FULL = [[0, 0], [1, 0], [1, 1], [0, 1]];

  /* Ảnh nguồn đã xoay.
     - 'preview' (mặc định): bản 1600 px, lưu lại trên ảnh để chỉnh và xem trước nhanh
     - 'full': bản 3600 px để xuất file; không lưu lại (tốn bộ nhớ), dùng xong nên giải phóng */
  function source(it, size) {
    if (size === 'full') return ImageTools.render(it.pic, { rotation: it.rotation, maxSide: 3600 });
    // 'small': bản 900 px dùng một lần (ảnh nhỏ, tự nhận góc), không giữ trong bộ nhớ
    if (size === 'small') return it.scanSrc && it.scanSrcRot === it.rotation ? it.scanSrc : ImageTools.render(it.pic, { rotation: it.rotation, maxSide: 900 });
    if (!it.scanSrc || it.scanSrcRot !== it.rotation) {
      if (it.scanSrc) it.scanSrc.width = it.scanSrc.height = 0;
      it.scanSrc = ImageTools.render(it.pic, { rotation: it.rotation, maxSide: 1600 });
      it.scanSrcRot = it.rotation;
    }
    return it.scanSrc;
  }

  function dist(a, b) { return Math.hypot(a[0] - b[0], a[1] - b[1]); }

  /* Phép biến đổi phối cảnh từ hình vuông đơn vị sang tứ giác (Heckbert) */
  function squareToQuad(q) {
    const x0 = q[0][0], y0 = q[0][1], x1 = q[1][0], y1 = q[1][1];
    const x2 = q[2][0], y2 = q[2][1], x3 = q[3][0], y3 = q[3][1];
    const dx1 = x1 - x2, dx2 = x3 - x2, dx3 = x0 - x1 + x2 - x3;
    const dy1 = y1 - y2, dy2 = y3 - y2, dy3 = y0 - y1 + y2 - y3;
    let g = 0, h = 0;
    if (Math.abs(dx3) > 1e-9 || Math.abs(dy3) > 1e-9) {
      const den = dx1 * dy2 - dx2 * dy1;
      g = (dx3 * dy2 - dx2 * dy3) / den;
      h = (dx1 * dy3 - dx3 * dy1) / den;
    }
    return {
      a: x1 - x0 + g * x1, b: x3 - x0 + h * x3, c: x0,
      d: y1 - y0 + g * y1, e: y3 - y0 + h * y3, f: y0, g: g, h: h
    };
  }

  function isFull(c) {
    return c.every(function (p, i) { return Math.abs(p[0] - FULL[i][0]) < 1e-4 && Math.abs(p[1] - FULL[i][1]) < 1e-4; });
  }

  function warp(src, corners, maxSide) {
    const sw = src.width, sh = src.height;
    const q = corners.map(function (p) { return [p[0] * sw, p[1] * sh]; });
    let ow = Math.max(dist(q[0], q[1]), dist(q[3], q[2]));
    let oh = Math.max(dist(q[0], q[3]), dist(q[1], q[2]));
    const s = Math.min(1, (maxSide || 99999) / Math.max(ow, oh));
    ow = Math.max(1, Math.round(ow * s));
    oh = Math.max(1, Math.round(oh * s));

    const out = document.createElement('canvas');
    out.width = ow;
    out.height = oh;
    const octx = out.getContext('2d');

    // 4 góc ôm sát ảnh: chỉ cần thu nhỏ, không phải tính từng điểm ảnh
    if (isFull(corners)) {
      octx.imageSmoothingQuality = 'high';
      octx.drawImage(src, 0, 0, ow, oh);
      return out;
    }

    const sctx = src.getContext('2d');
    const sd = sctx.getImageData(0, 0, sw, sh).data;
    const od = octx.createImageData(ow, oh);
    const o = od.data;
    const m = squareToQuad(q);
    for (let y = 0; y < oh; y++) {
      const v = (y + 0.5) / oh;
      for (let x = 0; x < ow; x++) {
        const u = (x + 0.5) / ow;
        const w = m.g * u + m.h * v + 1;
        let px = (m.a * u + m.b * v + m.c) / w - 0.5;
        let py = (m.d * u + m.e * v + m.f) / w - 0.5;
        if (px < 0) px = 0; else if (px > sw - 1) px = sw - 1;
        if (py < 0) py = 0; else if (py > sh - 1) py = sh - 1;
        const ix = px | 0, iy = py | 0;
        const fx = px - ix, fy = py - iy;
        const ix1 = ix + 1 < sw ? ix + 1 : ix, iy1 = iy + 1 < sh ? iy + 1 : iy;
        const i00 = (iy * sw + ix) * 4, i10 = (iy * sw + ix1) * 4;
        const i01 = (iy1 * sw + ix) * 4, i11 = (iy1 * sw + ix1) * 4;
        const k = (y * ow + x) * 4;
        for (let ch = 0; ch < 3; ch++) {
          const top = sd[i00 + ch] + (sd[i10 + ch] - sd[i00 + ch]) * fx;
          const bot = sd[i01 + ch] + (sd[i11 + ch] - sd[i01 + ch]) * fx;
          o[k + ch] = top + (bot - top) * fy;
        }
        o[k + 3] = 255;
      }
    }
    octx.putImageData(od, 0, 0);
    return out;
  }

  /* Ước lượng màu nền giấy ở từng vùng (để làm trắng nền, bù chỗ tối do bóng tay, ánh sáng lệch) */
  function backgroundMap(canvas) {
    const w = canvas.width, h = canvas.height;
    const sw = Math.max(8, Math.round(w / 24)), sh = Math.max(8, Math.round(h / 24));
    const small = document.createElement('canvas');
    small.width = sw;
    small.height = sh;
    const sctx = small.getContext('2d');
    sctx.imageSmoothingQuality = 'high';
    sctx.drawImage(canvas, 0, 0, sw, sh);
    const img = sctx.getImageData(0, 0, sw, sh);
    let d = img.data;
    // Lấy giá trị sáng nhất quanh mỗi điểm (bỏ chữ), rồi làm mượt
    function pass(fn, r) {
      const out = new Uint8ClampedArray(d.length);
      for (let y = 0; y < sh; y++) {
        for (let x = 0; x < sw; x++) {
          for (let ch = 0; ch < 3; ch++) {
            let acc = fn === 'max' ? 0 : 0, n = 0;
            for (let dy = -r; dy <= r; dy++) {
              const yy = Math.min(sh - 1, Math.max(0, y + dy));
              for (let dx = -r; dx <= r; dx++) {
                const xx = Math.min(sw - 1, Math.max(0, x + dx));
                const val = d[(yy * sw + xx) * 4 + ch];
                if (fn === 'max') { if (val > acc) acc = val; } else { acc += val; n++; }
              }
            }
            out[(y * sw + x) * 4 + ch] = fn === 'max' ? acc : acc / n;
          }
          out[(y * sw + x) * 4 + 3] = 255;
        }
      }
      d = out;
    }
    pass('max', 2);
    pass('avg', 2);
    img.data.set(d);
    sctx.putImageData(img, 0, 0);
    const big = document.createElement('canvas');
    big.width = w;
    big.height = h;
    const bctx = big.getContext('2d');
    bctx.imageSmoothingQuality = 'high';
    bctx.drawImage(small, 0, 0, w, h);
    return bctx.getImageData(0, 0, w, h).data;
  }

  // Bảng tăng tương phản: kéo nền về trắng, chữ đậm hơn
  function curve(lo, hi, gamma) {
    const t = new Uint8ClampedArray(256);
    for (let i = 0; i < 256; i++) {
      const v = Math.min(1, Math.max(0, (i - lo) / (hi - lo)));
      t[i] = Math.round(255 * Math.pow(v, gamma));
    }
    return t;
  }
  const CURVE_COLOR = curve(30, 225, 1.35);
  const CURVE_GRAY = curve(35, 220, 1.5);

  function applyFilter(canvas, filter) {
    if (filter === 'original') return canvas;
    const w = canvas.width, h = canvas.height;
    const ctx = canvas.getContext('2d');
    const img = ctx.getImageData(0, 0, w, h);
    const d = img.data;
    const bg = backgroundMap(canvas);
    for (let i = 0; i < d.length; i += 4) {
      let r = Math.min(255, d[i] * 255 / Math.max(bg[i], 40));
      let g = Math.min(255, d[i + 1] * 255 / Math.max(bg[i + 1], 40));
      let b = Math.min(255, d[i + 2] * 255 / Math.max(bg[i + 2], 40));
      if (filter === 'color') {
        d[i] = CURVE_COLOR[r | 0]; d[i + 1] = CURVE_COLOR[g | 0]; d[i + 2] = CURVE_COLOR[b | 0];
      } else {
        const l = 0.299 * r + 0.587 * g + 0.114 * b;
        const v = filter === 'bw' ? (l > 175 ? 255 : 0) : CURVE_GRAY[l | 0];
        d[i] = d[i + 1] = d[i + 2] = v;
      }
    }
    ctx.putImageData(img, 0, 0);
    return canvas;
  }

  function process(src, corners, filter, maxSide) {
    return applyFilter(warp(src, corners || FULL, maxSide), filter || 'color');
  }

  /* ----- Tự nhận 4 góc tờ giấy -----
     Cách làm: thu nhỏ ảnh, tách vùng sáng (giấy) khỏi nền tối hơn bằng ngưỡng Otsu, lấy vùng sáng lớn nhất,
     rồi tìm 4 điểm xa nhất theo các hướng chéo (hoặc ngang/dọc nếu giấy xoay nhiều).
     Trả về 4 góc (0…1) hoặc null nếu không chắc chắn (nền sáng như giấy, giấy chiếm gần hết ảnh…). */
  function quadArea(q) {
    let a = 0;
    for (let i = 0; i < 4; i++) { const p = q[i], n = q[(i + 1) % 4]; a += p[0] * n[1] - n[0] * p[1]; }
    return a / 2; // dương: các góc theo chiều kim đồng hồ trên màn hình (trục y hướng xuống)
  }
  function isConvex(q) {
    let sign = 0;
    for (let i = 0; i < 4; i++) {
      const a = q[i], b = q[(i + 1) % 4], c = q[(i + 2) % 4];
      const cross = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
      if (Math.abs(cross) < 1e-9) return false;
      const s = cross > 0 ? 1 : -1;
      if (sign && s !== sign) return false;
      sign = s;
    }
    return true;
  }

  function detect(src) {
    const S = 360;
    const k = Math.min(1, S / Math.max(src.width, src.height));
    const w = Math.max(16, Math.round(src.width * k)), h = Math.max(16, Math.round(src.height * k));
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(src, 0, 0, w, h);
    const d = ctx.getImageData(0, 0, w, h).data;
    const n = w * h;

    // Độ sáng, trừ bớt độ đậm màu (giấy trắng/kem ít màu, bàn gỗ, vải… nhiều màu hơn)
    const lum = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const r = d[i * 4], g = d[i * 4 + 1], b = d[i * 4 + 2];
      const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
      lum[i] = 0.299 * r + 0.587 * g + 0.114 * b - 0.5 * (mx - mn);
    }
    // Làm mờ nhẹ (hộp 5×5, hai chiều) để chữ in không cắt vụn tờ giấy
    const tmp = new Float32Array(n);
    const R = 2;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let s = 0, m = 0;
        for (let dx = -R; dx <= R; dx++) { const xx = x + dx; if (xx >= 0 && xx < w) { s += lum[y * w + xx]; m++; } }
        tmp[y * w + x] = s / m;
      }
    }
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let s = 0, m = 0;
        for (let dy = -R; dy <= R; dy++) { const yy = y + dy; if (yy >= 0 && yy < h) { s += tmp[yy * w + x]; m++; } }
        lum[y * w + x] = s / m;
      }
    }

    // Ngưỡng Otsu
    const hist = new Float64Array(256);
    for (let i = 0; i < n; i++) hist[Math.max(0, Math.min(255, lum[i] | 0))]++;
    let sum = 0;
    for (let i = 0; i < 256; i++) sum += i * hist[i];
    let sumB = 0, wB = 0, best = -1, t = 128;
    for (let i = 0; i < 256; i++) {
      wB += hist[i];
      if (!wB) continue;
      const wF = n - wB;
      if (!wF) break;
      sumB += i * hist[i];
      const mB = sumB / wB, mF = (sum - sumB) / wF;
      const between = wB * wF * (mB - mF) * (mB - mF);
      if (between > best) { best = between; t = i; }
    }
    // Hai vùng phải khác nhau rõ ràng
    let sB = 0, cB = 0, sF = 0, cF = 0;
    for (let i = 0; i < n; i++) { if (lum[i] > t) { sF += lum[i]; cF++; } else { sB += lum[i]; cB++; } }
    if (!cB || !cF || sF / cF - sB / cB < 40) return null;

    // Vùng sáng lớn nhất (loang 4 hướng)
    const lab = new Int32Array(n);
    const stack = new Int32Array(n);
    let bestId = 0, bestSize = 0, id = 0;
    for (let i = 0; i < n; i++) {
      if (lab[i] || lum[i] <= t) continue;
      id++;
      let top = 0, size = 0;
      stack[top++] = i;
      lab[i] = id;
      while (top) {
        const p = stack[--top];
        size++;
        const x = p % w, y = (p / w) | 0;
        if (x > 0 && !lab[p - 1] && lum[p - 1] > t) { lab[p - 1] = id; stack[top++] = p - 1; }
        if (x < w - 1 && !lab[p + 1] && lum[p + 1] > t) { lab[p + 1] = id; stack[top++] = p + 1; }
        if (y > 0 && !lab[p - w] && lum[p - w] > t) { lab[p - w] = id; stack[top++] = p - w; }
        if (y < h - 1 && !lab[p + w] && lum[p + w] > t) { lab[p + w] = id; stack[top++] = p + w; }
      }
      if (size > bestSize) { bestSize = size; bestId = id; }
    }
    if (bestSize < n * 0.12 || bestSize > n * 0.97) return null;

    // 4 điểm cực theo đường chéo và theo trục; chọn bộ cho tứ giác lớn hơn
    let sMin = Infinity, sMax = -Infinity, dMin = Infinity, dMax = -Infinity;
    let xMin = Infinity, xMax = -Infinity, yMin = Infinity, yMax = -Infinity;
    const P = {};
    for (let i = 0; i < n; i++) {
      if (lab[i] !== bestId) continue;
      const x = i % w + 0.5, y = ((i / w) | 0) + 0.5;
      const s = x + y, df = x - y;
      if (s < sMin) { sMin = s; P.tl = [x, y]; }
      if (s > sMax) { sMax = s; P.br = [x, y]; }
      if (df > dMax) { dMax = df; P.tr = [x, y]; }
      if (df < dMin) { dMin = df; P.bl = [x, y]; }
      if (x < xMin) { xMin = x; P.l = [x, y]; }
      if (x > xMax) { xMax = x; P.r = [x, y]; }
      if (y < yMin) { yMin = y; P.t = [x, y]; }
      if (y > yMax) { yMax = y; P.b = [x, y]; }
    }
    const diag = [P.tl, P.tr, P.br, P.bl];
    // Giấy xoay gần 45°: góc trên là điểm cao nhất, đi theo chiều kim đồng hồ
    const axis = [P.t, P.r, P.b, P.l];
    const cand = [diag, axis].filter(function (q) { return isConvex(q) && quadArea(q) > 0; });
    if (!cand.length) return null;
    cand.sort(function (a, b) { return quadArea(b) - quadArea(a); });
    let q = cand[0];
    if (q === axis) {
      // Đưa góc gần trên-trái nhất lên đầu để giữ thứ tự trên-trái, trên-phải, dưới-phải, dưới-trái
      let start = 0, bestS = Infinity;
      q.forEach(function (p, i) { if (p[0] + p[1] < bestS) { bestS = p[0] + p[1]; start = i; } });
      q = q.slice(start).concat(q.slice(0, start));
    }
    // Tứ giác phải chiếm phần lớn vùng sáng (đúng là hình tờ giấy, không phải vệt sáng méo mó)
    if (quadArea(q) < n * 0.12 || bestSize / quadArea(q) < 0.85) return null;
    const out = q.map(function (p) { return [Math.min(1, Math.max(0, p[0] / w)), Math.min(1, Math.max(0, p[1] / h))]; });
    // Gần như trùng mép ảnh: coi như ảnh đã cắt sẵn
    if (isFull(out.map(function (p) { return [Math.round(p[0] * 50) / 50, Math.round(p[1] * 50) / 50]; }))) return null;
    return out;
  }

  /* Xoay 4 góc theo khi xoay ảnh 90° theo chiều kim đồng hồ: điểm (x, y) → (1 − y, x) */
  function rotateCorners(c) {
    const pts = c.map(function (p) { return [1 - p[1], p[0]]; });
    // Xếp lại: trên-trái, trên-phải, dưới-phải, dưới-trái
    return [pts[3], pts[0], pts[1], pts[2]];
  }

  window.Scan = {
    FULL: FULL,
    FILTERS: [
      { value: 'original', text: 'Gốc' },
      { value: 'color', text: 'Tài liệu màu' },
      { value: 'gray', text: 'Xám' },
      { value: 'bw', text: 'Đen trắng' }
    ],
    source: source,
    /* Bỏ bản 1600 px đã lưu (gọi khi đóng màn hình chỉnh, để 50 ảnh không giữ 50 bản lớn) */
    release: function (it) { if (it.scanSrc) { it.scanSrc.width = it.scanSrc.height = 0; it.scanSrc = null; } },
    process: process,
    rotateCorners: rotateCorners,
    detect: detect,
    isFull: isFull
  };
})();
