/* Trang Hướng dẫn: mỗi công cụ vài bước ngắn kèm mẹo. Nội dung là chữ cố định, không lấy từ ngoài. */
(function () {
  'use strict';

  const SECTIONS = [
    {
      id: 'chung', icon: 'shield', title: 'Trước khi bắt đầu',
      steps: [
        'Mọi file được xử lý ngay trên máy bạn, không gửi lên máy chủ nào. Có thể dùng cho hồ sơ mật.',
        'Kết quả tải về thư mục Tải xuống (Downloads) của trình duyệt. File gốc trên máy không bị thay đổi.',
        'Rời trang công cụ hoặc tải lại trang thì các file đang mở sẽ mất, cần thả lại.'
      ],
      tips: ['Dùng Chrome hoặc Edge trên máy tính là nhanh và ổn định nhất. Với file rất lớn (vài trăm trang), nên dùng máy tính thay vì điện thoại.']
    },
    {
      id: 'cai-app', icon: 'download', title: 'Cài app lên máy, dùng khi không có mạng',
      steps: [
        'Máy tính (Chrome, Edge): bấm nút "Cài app lên máy" ở cuối menu bên trái, hoặc biểu tượng cài đặt trên thanh địa chỉ.',
        'Android (Chrome): bấm ⋮ → "Thêm vào màn hình chính" hoặc "Cài đặt ứng dụng".',
        'iPhone, iPad (Safari): bấm nút Chia sẻ → "Thêm vào MH chính".',
        'Sau lần mở đầu tiên, app dùng được cả khi không có mạng. Bộ nhận dạng chữ (OCR) được lưu sau lần đầu bạn dùng OCR.'
      ],
      tips: ['Khi có bản mới, app hiện dòng "Đã có bản mới của app". Bấm "Cập nhật" để dùng bản mới.']
    },
    {
      id: 'xu-ly-pdf', icon: 'workspace', title: 'Xử lý PDF tổng hợp',
      steps: [
        'Thả một hoặc nhiều file PDF vào. Các trang hiện dạng ảnh nhỏ.',
        'Rê chuột vào trang: thùng rác để xóa, mũi tên vòng để xoay, hai tờ chồng nhau để nhân đôi. Trên điện thoại các nút luôn hiện.',
        'Kéo thả trang để đổi chỗ. Trên điện thoại dùng nút ← →.',
        'Nút + bên trái mỗi trang để chèn trang từ PDF khác, ảnh hoặc trang trắng vào trước trang đó.',
        'Bật đánh số trang hoặc chữ chìm nếu cần, rồi bấm "Lưu PDF và tải về".'
      ],
      tips: [
        'Lỡ tay thì bấm Hoàn tác (Ctrl+Z). "Bắt đầu lại" đưa về đúng file lúc mới mở.',
        '"Chọn nhiều" → "Trang lẻ" / "Trang chẵn" → "Tách ra file riêng" để lấy nhanh một phần tài liệu.'
      ]
    },
    {
      id: 'gop-pdf', icon: 'merge', title: 'Gộp PDF',
      steps: [
        'Thả các file PDF vào, theo thứ tự bất kỳ.',
        'Kéo biểu tượng ⋮⋮ hoặc dùng ↑ ↓ để sắp thứ tự file. "Sắp xếp theo tên A→Z" xếp theo tên file.',
        'Bấm "Xem trang" ở một file để bỏ bớt trang không cần (nút thùng rác).',
        'Đặt tên file kết quả rồi bấm "Gộp và tải về".'
      ],
      tips: ['Đặt tên file gốc có số thứ tự (01-hop-dong.pdf, 02-phu-luc.pdf) rồi bấm A→Z là xong thứ tự.']
    },
    {
      id: 'tach-pdf', icon: 'split', title: 'Tách PDF',
      steps: [
        'Thả một file PDF vào.',
        'Chọn cách tách: "Theo khoảng trang" (ví dụ 1-3, 4-10), "Cứ N trang một file", hoặc "Trích trang đã chọn".',
        'Xem danh sách file sẽ tạo ra, rồi bấm tải về. Nhiều file sẽ được gói trong một file .zip.'
      ],
      tips: ['Trang đã xóa bằng nút thùng rác sẽ không nằm trong file nào.']
    },
    {
      id: 'anh-pdf', icon: 'convert', title: 'Ảnh ↔ PDF',
      steps: [
        'Thẻ "Ảnh → PDF": thả ảnh JPG, PNG, WEBP; sắp thứ tự, xoay nếu cần; chọn khổ giấy, lề, chất lượng rồi tải về.',
        'Thẻ "PDF → Ảnh": thả PDF, chọn trang, chọn JPG hoặc PNG và độ nét (DPI), rồi bấm "Xuất ảnh và tải về".'
      ],
      tips: ['Chọn chất lượng "Nhẹ" khi cần gửi qua email hoặc Zalo.']
    },
    {
      id: 'ghep-anh', icon: 'collage', title: 'Ghép ảnh',
      steps: [
        'Thả 2–9 ảnh, chọn khung (A4 dọc, vuông, ngang…) và kiểu bố cục.',
        'Kéo ảnh trong ô để căn lại phần hiển thị; kéo ảnh sang ô khác để đổi chỗ.',
        'Chỉnh khoảng cách, bo góc, màu nền, thêm chú thích nếu cần, chọn JPG hoặc PDF rồi bấm "Ghép và tải về".'
      ],
      tips: ['Dùng để ghép mặt trước, mặt sau CCCD hoặc nhiều ảnh hiện trường lên một trang A4.']
    },
    {
      id: 'doi-kich-thuoc-anh', icon: 'resize', title: 'Đổi kích thước ảnh',
      steps: [
        'Thả một hoặc nhiều ảnh.',
        'Chọn cách: "Theo kích thước" (ví dụ 1600 px), "Theo phần trăm", hoặc "Theo dung lượng" (ví dụ dưới 500 KB).',
        'Bấm "Thu nhỏ", rồi tải từng ảnh hoặc tải tất cả trong một file .zip.'
      ],
      tips: ['Chọn "Theo dung lượng" khi cổng nộp hồ sơ trực tuyến giới hạn kích thước file.']
    },
    {
      id: 'anh-chup-pdf', icon: 'scan', title: 'Ảnh chụp → PDF (scan, nhận dạng chữ)',
      steps: [
        'Chụp giấy tờ bằng nút camera (điện thoại) hoặc thả ảnh đã chụp vào.',
        'App tự tìm mép tờ giấy. Bấm vào trang để xem; kéo 4 nút tròn nếu góc chưa đúng.',
        'Chọn bộ lọc: "Tài liệu màu" (giữ màu đỏ con dấu), "Xám" hoặc "Đen trắng".',
        'Giữ bật "Nhận dạng chữ" để PDF tìm được chữ bằng Ctrl+F, rồi bấm "Tạo PDF và tải về".'
      ],
      tips: [
        'Đặt giấy trên nền tối (bàn gỗ, bìa sẫm màu), chụp thẳng từ trên xuống, đủ sáng: app nhận mép và chữ chính xác hơn.',
        'iPhone: nếu ảnh có đuôi .HEIC, vào Cài đặt → Camera → Định dạng → chọn "Tương thích nhất" để chụp ảnh JPG.',
        'Chữ viết tay, chữ ký, con dấu không nhận thành chữ nhưng vẫn giữ nguyên hình trong PDF.'
      ]
    }
  ];

  function render(main) {
    const esc = Util.esc;
    let html = '<section class="tool-head">' +
      '<div class="tool-kicker">' + Icons.svg('file', 18) + '<span>Trợ giúp</span></div>' +
      '<h1 class="page-title">Hướng dẫn</h1><hr class="rule">' +
      '<p class="tool-desc">Các bước dùng từng công cụ và vài mẹo nhỏ.</p></section>' +
      '<div class="help"><ul class="help-toc">';
    SECTIONS.forEach(function (s) { html += '<li><a href="#/huong-dan" data-go="' + s.id + '">' + esc(s.title) + '</a></li>'; });
    html += '</ul>';
    SECTIONS.forEach(function (s) {
      const tool = window.TOOL_GROUPS.flatMap(function (g) { return g.tools; }).find(function (t) { return t.id === s.id; });
      html += '<section class="help-sec" id="hd-' + s.id + '"><h2>' + Icons.svg(s.icon, 22) + '<span>' + esc(s.title) + '</span></h2><ol>';
      s.steps.forEach(function (x) { html += '<li>' + esc(x) + '</li>'; });
      html += '</ol>';
      s.tips.forEach(function (x) { html += '<p class="help-tip"><strong>Mẹo: </strong>' + esc(x) + '</p>'; });
      if (tool) html += '<a class="help-open" href="#/' + tool.id + '">Mở công cụ ' + esc(tool.name) + Icons.svg('arrowRight', 16) + '</a>';
      html += '</section>';
    });
    html += '</div>';
    main.innerHTML = html;
    main.querySelectorAll('[data-go]').forEach(function (a) {
      a.addEventListener('click', function (e) {
        e.preventDefault();
        const t = document.getElementById('hd-' + a.dataset.go);
        if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    });
  }

  window.HelpPage = { render: render };
})();
