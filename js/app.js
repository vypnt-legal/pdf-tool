/* Khung app: dựng menu, chuyển trang theo dấu # trên địa chỉ (#/gop-pdf…),
   mở/đóng menu trên điện thoại. Trang công cụ thật sẽ thay trang "Đang xây dựng" ở các giai đoạn sau. */
(function () {
  'use strict';

  const groups = window.TOOL_GROUPS;
  const allTools = groups.flatMap(function (g) { return g.tools; });
  const APP_NAME = 'PDF Tool - TLG Legal Team';

  const nav = document.querySelector('.nav');
  const main = document.getElementById('main');
  const menuBtn = document.querySelector('.menu-btn');
  const backdrop = document.querySelector('.backdrop');
  const mobile = window.matchMedia('(max-width: 860px)');

  /* Chống chèn mã khi đưa chữ vào HTML */
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  /* ---------- Menu ---------- */
  function buildNav() {
    let html = '<a class="nav-item" href="#/" data-id="">' + Icons.svg('home') + '<span>Trang chủ</span></a>';
    groups.forEach(function (g) {
      html += '<div class="nav-group"><div class="nav-group-title">' + esc(g.title) + '</div>';
      g.tools.forEach(function (t) {
        html += '<a class="nav-item" href="#/' + t.id + '" data-id="' + t.id + '">' +
          Icons.svg(t.icon) + '<span>' + esc(t.name) + '</span></a>';
      });
      html += '</div>';
    });
    html += '<div class="nav-group"><a class="nav-item" href="#/huong-dan" data-id="huong-dan">' +
      Icons.svg('file') + '<span>Hướng dẫn</span></a></div>';
    nav.innerHTML = html;
  }

  /* ---------- Trang chủ ---------- */
  function renderHome() {
    let html =
      '<section class="hero">' +
        '<h1 class="page-title">Công cụ PDF</h1>' +
        '<hr class="rule">' +
        '<p class="hero-sub">Gộp, tách, chuyển đổi và scan tài liệu ngay trên trình duyệt.</p>' +
        '<p class="privacy">' + Icons.svg('shield', 18) +
          '<span>File của bạn được xử lý ngay trên máy, <strong>không tải lên đâu cả</strong>, ' +
          'nên dùng được cho hồ sơ mật. Lần đầu dùng? Xem <a href="#/huong-dan">Hướng dẫn</a>.</span></p>' +
      '</section>';

    groups.forEach(function (g) {
      html += '<section class="home-group"><h2>' + esc(g.title) + '</h2><div class="cards">';
      g.tools.forEach(function (t) {
        html += '<a class="card" href="#/' + t.id + '">' +
          '<span class="card-icon">' + Icons.svg(t.icon, 22) + '</span>' +
          '<span class="card-body"><span class="card-name">' + esc(t.name) + '</span>' +
          '<span class="card-desc">' + esc(t.desc) + '</span></span>' +
          '<span class="card-arrow">' + Icons.svg('arrowRight', 18) + '</span></a>';
      });
      html += '</div></section>';
    });
    main.innerHTML = html;
    document.title = APP_NAME;
  }

  function groupOf(t) {
    return groups.find(function (g) { return g.tools.indexOf(t) !== -1; });
  }

  /* ---------- Trang công cụ ----------
     Công cụ đã làm xong tự đăng ký vào window.ToolPages[id] = { render(container), destroy() }.
     Công cụ chưa làm hiện trang "Đang xây dựng". */
  let current = null;

  function toolHead(t) {
    return '<section class="tool-head">' +
        '<div class="tool-kicker">' + Icons.svg(t.icon, 18) + '<span>' + esc(groupOf(t).title) + '</span></div>' +
        '<h1 class="page-title">' + esc(t.name) + '</h1>' +
        '<hr class="rule">' +
        '<p class="tool-desc">' + esc(t.desc) + '</p>' +
      '</section>';
  }

  function renderTool(t) {
    const page = (window.ToolPages || {})[t.id];
    if (page) {
      main.innerHTML = toolHead(t);
      const box = document.createElement('div');
      box.className = 'tool-body';
      main.appendChild(box);
      current = page;
      page.render(box);
      document.title = t.name + ' · ' + APP_NAME;
      return;
    }
    main.innerHTML = toolHead(t) +
      '<section class="building">' +
        '<div class="building-badge">' + Icons.svg('tools', 18) + '<span>Đang xây dựng · Giai đoạn ' + t.phase + '</span></div>' +
        '<p>Công cụ này sẽ có các chức năng:</p>' +
        '<ul>' + t.plan.map(function (p) { return '<li>' + esc(p) + '</li>'; }).join('') + '</ul>' +
      '</section>';
    document.title = t.name + ' · ' + APP_NAME;
  }

  function renderNotFound() {
    main.innerHTML =
      '<section class="building"><h1>Không tìm thấy trang</h1>' +
      '<p>Đường dẫn này không có công cụ nào. <a href="#/">Về trang chủ</a></p></section>';
    document.title = APP_NAME;
  }

  /* ---------- Chuyển trang ---------- */
  function route() {
    const id = location.hash.replace(/^#\/?/, '').split('?')[0];
    const tool = allTools.find(function (t) { return t.id === id; });

    if (current && current.destroy) current.destroy();
    current = null;

    if (!id) renderHome();
    else if (id === 'huong-dan') { window.HelpPage.render(main); document.title = 'Hướng dẫn · ' + APP_NAME; }
    else if (tool) renderTool(tool);
    else renderNotFound();

    nav.querySelectorAll('.nav-item').forEach(function (a) {
      const on = a.dataset.id === (tool ? tool.id : (id === 'huong-dan' ? id : (id ? null : '')));
      a.classList.toggle('active', on);
      if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });

    closeMenu();
    window.scrollTo(0, 0);
    if (id) main.focus({ preventScroll: true });
  }

  /* ---------- Menu trên điện thoại ---------- */
  function setMenuIcon(open) {
    menuBtn.innerHTML = Icons.svg(open ? 'close' : 'menu', 22);
    menuBtn.setAttribute('aria-expanded', String(open));
    menuBtn.setAttribute('aria-label', open ? 'Đóng menu' : 'Mở menu');
  }
  function openMenu() {
    document.body.classList.add('menu-open');
    backdrop.hidden = false;
    setMenuIcon(true);
  }
  function closeMenu() {
    document.body.classList.remove('menu-open');
    backdrop.hidden = true;
    setMenuIcon(false);
  }

  menuBtn.addEventListener('click', function () {
    if (document.body.classList.contains('menu-open')) closeMenu(); else openMenu();
  });
  backdrop.addEventListener('click', closeMenu);
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeMenu(); });
  mobile.addEventListener('change', closeMenu);

  /* Thả file ra ngoài vùng thả thì trình duyệt không tự mở file đó */
  ['dragover', 'drop'].forEach(function (t) {
    window.addEventListener(t, function (e) { e.preventDefault(); });
  });

  /* ---------- Cài app, dùng không cần mạng, báo bản mới ---------- */
  const installBtn = document.querySelector('.install-btn');
  let installEvent = null;
  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    installEvent = e;
    installBtn.innerHTML = Icons.svg('download', 18) + '<span>Cài app lên máy</span>';
    installBtn.hidden = false;
  });
  installBtn.addEventListener('click', function () {
    if (!installEvent) return;
    installEvent.prompt();
    installEvent.userChoice.then(function () { installEvent = null; installBtn.hidden = true; });
  });
  window.addEventListener('appinstalled', function () { installBtn.hidden = true; });

  function showUpdate(worker) {
    if (document.querySelector('.update-bar')) return;
    const bar = document.createElement('div');
    bar.className = 'update-bar';
    bar.setAttribute('role', 'status');
    bar.innerHTML = '<span>Đã có bản mới của app.</span>' +
      '<button type="button" class="btn btn-primary btn-sm">Cập nhật</button>' +
      '<button type="button" class="icon-btn" aria-label="Để sau">' + Icons.svg('close', 16) + '</button>';
    const btns = bar.querySelectorAll('button');
    btns[0].addEventListener('click', function () {
      if (current && document.querySelector('.tool-body .pg-page, .tool-body .file-block') &&
          !window.confirm('Trang sẽ tải lại, các file đang mở cần thả lại. Cập nhật ngay?')) return;
      updating = true;
      worker.postMessage('skipWaiting');
    });
    btns[1].addEventListener('click', function () { bar.remove(); });
    document.body.appendChild(bar);
  }

  let updating = false;
  // Trên máy thử (localhost) chỉ bật khi thêm ?sw=1, để sửa code xong thấy ngay
  const swOn = location.hostname !== 'localhost' || /[?&]sw=1/.test(location.search);
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol) && swOn) {
    navigator.serviceWorker.addEventListener('controllerchange', function () {
      if (updating) location.reload();
    });
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js').then(function (reg) {
        if (reg.waiting && navigator.serviceWorker.controller) showUpdate(reg.waiting);
        reg.addEventListener('updatefound', function () {
          const w = reg.installing;
          if (!w) return;
          w.addEventListener('statechange', function () {
            if (w.state === 'installed' && navigator.serviceWorker.controller) showUpdate(w);
          });
        });
        // Kiểm tra bản mới mỗi khi quay lại app và mỗi 30 phút
        document.addEventListener('visibilitychange', function () {
          if (!document.hidden) reg.update().catch(function () {});
        });
        setInterval(function () { reg.update().catch(function () {}); }, 30 * 60 * 1000);
      }).catch(function () { /* trình duyệt chặn: app vẫn chạy bình thường khi có mạng */ });
    });
  }

  buildNav();
  setMenuIcon(false);
  window.addEventListener('hashchange', route);
  route();
})();
